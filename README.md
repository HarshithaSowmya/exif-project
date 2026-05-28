# EXIF Privacy Auditor - Cybersecurity Tool

A full-stack web application that detects, analyzes, and strips hidden EXIF metadata from images to protect user privacy.

---

## Features

- Upload any image (JPG, PNG, TIFF, HEIC, WEBP)
- Extract all hidden EXIF metadata fields
- Detect GPS coordinates with map link
- Risk assessment engine (CRITICAL / HIGH / MEDIUM / LOW)
- Categorized report: Device Info, Date/Time, Camera Settings, Image Properties
- Strip all metadata and download a clean safe image
- Cybersecurity themed UI with scanline effects

---

## Project Structure

```
exif-project/
├── app.py                  # Flask backend (API routes)
├── requirements.txt        # Python dependencies
├── README.md               # This file
└── static/
    ├── index.html          # Main frontend (single page)
    ├── css/
    │   └── style.css       # All styles
    ├── js/
    │   └── main.js         # All frontend logic
    └── images/
        ├── img1.jpg        # ExifTool demo screenshot
        ├── img2.jpg        # Privacy Security Identity
        ├── img3.jpg        # OSINT investigator
        ├── img4.jpg        # Hacker coding
        ├── img5.jpg        # Cyber code screen
        └── img6.jpg        # Colorful data stream
```

---

## Setup Instructions

### Step 1: Install Python dependencies
```bash
pip install -r requirements.txt
```

### Step 2: Place your 6 background images
Put your 6 images inside `static/images/` and name them:
- img1.jpg
- img2.jpg
- img3.jpg
- img4.jpg
- img5.jpg
- img6.jpg

### Step 3: Run the Flask server
```bash
python app.py
```

### Step 4: Open in browser
```
http://localhost:5000
```

---

## API Endpoints

| Method | Endpoint       | Description                    |
|--------|----------------|--------------------------------|
| GET    | /              | Serve the frontend             |
| POST   | /api/analyze   | Extract and analyze EXIF data  |
| POST   | /api/strip     | Strip metadata, return clean image |

---

## Tech Stack

| Layer     | Technology        |
|-----------|-------------------|
| Backend   | Python + Flask    |
| Image     | Pillow, ExifRead  |
| Frontend  | HTML + CSS + JS   |
| Fonts     | Google Fonts (Orbitron, Rajdhani, Share Tech Mono) |
| Maps      | Google Maps link  |

---

## How It Works

1. User uploads an image via drag-and-drop or file picker
2. Flask backend opens the image with Pillow
3. EXIF data is extracted using `_getexif()` and TAGS mapping
4. GPS data is parsed and converted to decimal degrees
5. Risk engine classifies threats as CRITICAL / HIGH / MEDIUM / LOW
6. Frontend renders categorized report with risk banners
7. Strip endpoint removes all EXIF by rebuilding the image pixel-by-pixel
8. Clean image is returned as base64 and downloaded by the browser

---

## Security Note

- All processing is done locally on the server
- No images or metadata are stored permanently
- Uploads are processed in memory only
