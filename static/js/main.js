/* =============================================================
   EXIF PRIVACY AUDITOR - main.js
   All frontend logic: upload, API calls, render, download
   ============================================================= */

// ---- STATE ----
let currentFile   = null;
let currentResult = null;

// ---- DOM REFS ----
const uploadArea   = document.getElementById('upload-area');
const fileInput    = document.getElementById('file-input');
const loaderWrap   = document.getElementById('loader');
const resultsSection = document.getElementById('results-section');

// ============================================================
// DRAG AND DROP
// ============================================================
uploadArea.addEventListener('dragover', e => {
  e.preventDefault();
  uploadArea.classList.add('drag-over');
});

uploadArea.addEventListener('dragleave', () => {
  uploadArea.classList.remove('drag-over');
});

uploadArea.addEventListener('drop', e => {
  e.preventDefault();
  uploadArea.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) {
    handleFile(file);
  } else {
    notify('INVALID FILE TYPE. IMAGES ONLY.', 'red');
  }
});

fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) handleFile(fileInput.files[0]);
});

// ============================================================
// FILE HANDLING
// ============================================================
function handleFile(file) {
  currentFile = file;
  setStatus(`FILE LOADED: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
  document.getElementById('clear-btn').style.display = 'inline-flex';
  analyzeFile(file);
}

function clearAll() {
  currentFile   = null;
  currentResult = null;
  fileInput.value = '';
  setStatus('AWAITING INPUT...');
  document.getElementById('clear-btn').style.display = 'none';
  resultsSection.classList.remove('active');
  loaderWrap.classList.remove('active');

  // Clear result containers
  document.getElementById('risk-banner-container').innerHTML = '';
  document.getElementById('overview-grid').innerHTML         = '';
  document.getElementById('gps-container').innerHTML         = '';
  document.getElementById('tab-exif').innerHTML              = '';
  document.getElementById('tab-risks').innerHTML             = '';
  document.getElementById('action-row').innerHTML            = '';
}

function setStatus(msg) {
  document.getElementById('file-status').textContent = msg;
}

// ============================================================
// ANALYZE - POST to /api/analyze
// ============================================================
async function analyzeFile(file) {
  loaderWrap.classList.add('active');
  resultsSection.classList.remove('active');

  const formData = new FormData();
  formData.append('file', file);

  try {
    const resp = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await resp.json();

    loaderWrap.classList.remove('active');

    if (data.error) {
      notify('ERROR: ' + data.error, 'red');
      return;
    }

    currentResult = data;
    renderResults(data);
    scrollToSection('results-section');

  } catch (err) {
    loaderWrap.classList.remove('active');
    notify('CONNECTION ERROR. ENSURE FLASK SERVER IS RUNNING ON PORT 5000.', 'red');
  }
}

// ============================================================
// RENDER RESULTS
// ============================================================
function renderResults(data) {

  // --- Risk Banner ---
  const riskIcons = {
    CRITICAL : '&#9888;',
    HIGH     : '&#9940;',
    MEDIUM   : '&#9888;',
    LOW      : '&#9989;'
  };
  const riskMessages = {
    CRITICAL : 'CRITICAL THREAT DETECTED - IMMEDIATE ACTION REQUIRED',
    HIGH     : 'HIGH RISK - SENSITIVE DEVICE DATA EXPOSED',
    MEDIUM   : 'MODERATE RISK - PERSONAL DATA PRESENT',
    LOW      : 'LOW RISK - MINIMAL METADATA FOUND'
  };

  document.getElementById('risk-banner-container').innerHTML = `
    <div class="risk-banner ${data.risk_level}">
      <span class="risk-icon">${riskIcons[data.risk_level]}</span>
      <div>
        <div class="risk-label">THREAT LEVEL: ${data.risk_level}</div>
        <div class="risk-title">${riskMessages[data.risk_level]}</div>
      </div>
    </div>
  `;

  // --- Overview Grid ---
  document.getElementById('overview-grid').innerHTML = `
    <div class="info-card">
      <div class="card-title">FILE INFORMATION</div>
      <ul class="meta-list">
        <li><span class="meta-key">Filename</span>
            <span class="meta-val highlight">${escHtml(data.filename)}</span></li>
        <li><span class="meta-key">File Size</span>
            <span class="meta-val">${data.file_size}</span></li>
        <li><span class="meta-key">Format</span>
            <span class="meta-val">${data.format}</span></li>
        <li><span class="meta-key">Dimensions</span>
            <span class="meta-val">${data.dimensions}</span></li>
        <li><span class="meta-key">EXIF Fields Found</span>
            <span class="meta-val highlight">${data.total_fields}</span></li>
        <li><span class="meta-key">GPS Location</span>
            <span class="meta-val ${data.has_gps ? 'danger' : ''}">
              ${data.has_gps ? 'DETECTED' : 'NOT FOUND'}
            </span></li>
      </ul>
    </div>
    <div class="info-card">
      <div class="card-title">RISK SUMMARY</div>
      <div class="risks-list">
        ${data.risks.length > 0
          ? data.risks.map(r => `
              <div class="risk-item ${r.type}">
                <span class="risk-type-badge">${r.type}</span>
                <span>${escHtml(r.message)}</span>
              </div>`).join('')
          : '<div class="no-gps">NO SIGNIFICANT RISKS DETECTED</div>'
        }
      </div>
    </div>
  `;

  // --- GPS Block ---
  if (data.has_gps && data.gps_coords) {
    document.getElementById('gps-container').innerHTML = `
      <div class="gps-card">
        <div class="card-title" style="color: var(--accent-red);">GPS LOCATION DATA DETECTED</div>
        <div class="gps-alert">
          WARNING: This image contains precise GPS coordinates that reveal the exact capture location.
        </div>
        <div class="gps-coords">
          LAT: <span>${data.gps_coords.lat.toFixed(6)}</span>
          &nbsp;&nbsp;
          LON: <span>${data.gps_coords.lon.toFixed(6)}</span>
        </div>
        <a href="https://www.google.com/maps?q=${data.gps_coords.lat},${data.gps_coords.lon}"
           target="_blank"
           class="btn btn-danger"
           style="margin-top:12px; text-decoration:none;">
          VIEW ON MAP
        </a>
      </div>
    `;
  } else {
    document.getElementById('gps-container').innerHTML = '';
  }

  // --- EXIF Table Tab ---
  let exifHtml = '';
  if (data.exif_categorized && Object.keys(data.exif_categorized).length > 0) {
    for (const [cat, fields] of Object.entries(data.exif_categorized)) {
      exifHtml += `
        <div class="exif-category">
          <div class="exif-cat-title">${escHtml(cat.toUpperCase())}</div>
          <table class="exif-table">
            <tbody>
              ${Object.entries(fields).map(([k, v]) => `
                <tr>
                  <td>${escHtml(k)}</td>
                  <td>${escHtml(v)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
  } else {
    exifHtml = '<div class="no-gps">NO EXIF METADATA FOUND IN THIS IMAGE</div>';
  }
  document.getElementById('tab-exif').innerHTML = exifHtml;

  // --- Risks Tab ---
  let risksHtml = '';
  if (data.risks.length > 0) {
    risksHtml = `
      <div class="risks-list" style="margin-top:8px;">
        ${data.risks.map(r => `
          <div class="risk-item ${r.type}" style="padding:16px 20px;">
            <span class="risk-type-badge">${r.type}</span>
            <div>
              <div style="margin-bottom:6px; font-weight:bold;">${r.type} SEVERITY RISK</div>
              <div>${escHtml(r.message)}</div>
            </div>
          </div>`).join('')}
      </div>
    `;
  } else {
    risksHtml = '<div class="no-gps" style="margin-top:16px;">NO PRIVACY RISKS DETECTED IN THIS IMAGE</div>';
  }
  document.getElementById('tab-risks').innerHTML = risksHtml;

  // --- Action Buttons ---
  document.getElementById('action-row').innerHTML = `
    <button class="btn btn-danger"  onclick="stripAndDownload()">STRIP METADATA + DOWNLOAD</button>
    <button class="btn btn-outline" onclick="copyReport()">COPY REPORT</button>
    <button class="btn btn-success" onclick="clearAll()">SCAN NEW FILE</button>
  `;

  resultsSection.classList.add('active');
}

// ============================================================
// STRIP METADATA - POST to /api/strip
// ============================================================
async function stripAndDownload() {
  if (!currentFile) return;
  notify('STRIPPING METADATA...', 'cyan');

  const formData = new FormData();
  formData.append('file', currentFile);

  try {
    const resp = await fetch('/api/strip', { method: 'POST', body: formData });
    const data = await resp.json();

    if (data.error) {
      notify('ERROR: ' + data.error, 'red');
      return;
    }

    // Decode base64 and trigger download
    const byteString = atob(data.data);
    const ab  = new ArrayBuffer(byteString.length);
    const ia  = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
    const blob = new Blob([ab], { type: data.mime });

    const a    = document.createElement('a');
    a.href     = URL.createObjectURL(blob);
    a.download = data.filename;
    a.click();
    URL.revokeObjectURL(a.href);

    notify('CLEAN IMAGE DOWNLOADED SUCCESSFULLY', 'green');

  } catch (err) {
    notify('STRIP OPERATION FAILED', 'red');
  }
}

// ============================================================
// COPY REPORT
// ============================================================
function copyReport() {
  if (!currentResult) return;
  navigator.clipboard.writeText(JSON.stringify(currentResult, null, 2)).then(() => {
    notify('REPORT COPIED TO CLIPBOARD', 'green');
  }).catch(() => {
    notify('CLIPBOARD ACCESS DENIED', 'red');
  });
}

// ============================================================
// TAB SWITCHER
// ============================================================
function switchTab(tabId, btn) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(tabId).classList.add('active');
  btn.classList.add('active');
}

// ============================================================
// SCROLL TO SECTION
// ============================================================
function scrollToSection(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ============================================================
// NOTIFICATION TOAST
// ============================================================
function notify(msg, type = 'cyan') {
  const el = document.getElementById('notification');
  const colors = {
    cyan  : 'var(--accent-cyan)',
    green : 'var(--accent-green)',
    red   : 'var(--accent-red)'
  };
  el.style.color       = colors[type] || colors.cyan;
  el.style.borderColor = colors[type] || colors.cyan;
  el.textContent       = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3500);
}

// ============================================================
// ESCAPE HTML (XSS prevention)
// ============================================================
function escHtml(str) {
  if (typeof str !== 'string') str = String(str);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
