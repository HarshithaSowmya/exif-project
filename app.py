from flask import Flask, request, jsonify, send_from_directory, render_template_string
import os
import io
import json
import base64
from PIL import Image
from PIL.ExifTags import TAGS, GPSTAGS
import struct

app = Flask(__name__, static_folder='static', static_url_path='/static')
UPLOAD_FOLDER = 'uploads'
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

def get_exif_data(image):
    exif_data = {}
    try:
        raw_exif = image._getexif()
        if raw_exif:
            for tag_id, value in raw_exif.items():
                tag = TAGS.get(tag_id, tag_id)
                if isinstance(value, bytes):
                    try:
                        value = value.decode('utf-8', errors='replace')
                    except:
                        value = str(value)
                exif_data[str(tag)] = str(value)
    except Exception as e:
        pass
    return exif_data

def get_gps_info(image):
    gps_info = {}
    try:
        raw_exif = image._getexif()
        if raw_exif:
            for tag_id, value in raw_exif.items():
                tag = TAGS.get(tag_id, tag_id)
                if tag == 'GPSInfo':
                    for gps_tag_id, gps_value in value.items():
                        gps_tag = GPSTAGS.get(gps_tag_id, gps_tag_id)
                        gps_info[str(gps_tag)] = str(gps_value)
    except Exception as e:
        pass
    return gps_info

def convert_to_degrees(value):
    try:
        parts = str(value).replace('(','').replace(')','').split(',')
        d = float(parts[0].strip())
        m = float(parts[1].strip())
        s_part = parts[2].strip()
        if '/' in s_part:
            num, den = s_part.split('/')
            s = float(num) / float(den)
        else:
            s = float(s_part)
        return d + (m / 60.0) + (s / 3600.0)
    except:
        return None

def strip_exif(image):
    data = list(image.getdata())
    clean = Image.new(image.mode, image.size)
    clean.putdata(data)
    return clean

def categorize_exif(exif_data):
    device_tags = ['Make', 'Model', 'Software', 'LensMake', 'LensModel']
    datetime_tags = ['DateTime', 'DateTimeOriginal', 'DateTimeDigitized']
    camera_tags = ['ExposureTime', 'FNumber', 'ISOSpeedRatings', 'FocalLength',
                   'Flash', 'WhiteBalance', 'ExposureMode', 'MeteringMode']
    image_tags = ['ImageWidth', 'ImageLength', 'XResolution', 'YResolution',
                  'ColorSpace', 'BitsPerSample', 'Compression']

    categorized = {
        'Device Info': {},
        'Date & Time': {},
        'Camera Settings': {},
        'Image Properties': {},
        'Other': {}
    }

    for key, val in exif_data.items():
        if key in device_tags:
            categorized['Device Info'][key] = val
        elif key in datetime_tags:
            categorized['Date & Time'][key] = val
        elif key in camera_tags:
            categorized['Camera Settings'][key] = val
        elif key in image_tags:
            categorized['Image Properties'][key] = val
        elif key not in ['GPSInfo', 'MakerNote', 'UserComment']:
            categorized['Other'][key] = val

    return {k: v for k, v in categorized.items() if v}

@app.route('/')
def index():
    return send_from_directory('static', 'index.html')

@app.route('/api/analyze', methods=['POST'])
def analyze():
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400

    try:
        img_bytes = file.read()
        image = Image.open(io.BytesIO(img_bytes))

        exif_data = get_exif_data(image)
        gps_info = get_gps_info(image)
        categorized = categorize_exif(exif_data)

        # Risk assessment
        risks = []
        risk_level = 'LOW'

        if gps_info:
            risks.append({'type': 'CRITICAL', 'message': 'GPS coordinates found - exact location exposed'})
            risk_level = 'CRITICAL'

        if any(k in exif_data for k in ['Make', 'Model']):
            risks.append({'type': 'HIGH', 'message': 'Device make/model identified - fingerprinting possible'})
            if risk_level == 'LOW':
                risk_level = 'HIGH'

        if any(k in exif_data for k in ['DateTime', 'DateTimeOriginal']):
            risks.append({'type': 'MEDIUM', 'message': 'Timestamp embedded - activity timeline exposed'})
            if risk_level == 'LOW':
                risk_level = 'MEDIUM'

        if 'Software' in exif_data:
            risks.append({'type': 'MEDIUM', 'message': 'Software version exposed - vulnerability mapping possible'})

        # GPS coordinates
        lat = lon = None
        if 'GPSLatitude' in gps_info and 'GPSLongitude' in gps_info:
            lat = convert_to_degrees(gps_info['GPSLatitude'])
            lon = convert_to_degrees(gps_info['GPSLongitude'])
            if gps_info.get('GPSLatitudeRef') == 'S':
                lat = -lat
            if gps_info.get('GPSLongitudeRef') == 'W':
                lon = -lon

        # File size & format
        file_size = len(img_bytes)
        format_name = image.format or 'Unknown'
        dimensions = f"{image.width} x {image.height}"

        result = {
            'filename': file.filename,
            'file_size': f"{file_size / 1024:.1f} KB",
            'format': format_name,
            'dimensions': dimensions,
            'total_fields': len(exif_data),
            'has_gps': bool(gps_info),
            'gps': gps_info,
            'gps_coords': {'lat': lat, 'lon': lon} if lat and lon else None,
            'exif_categorized': categorized,
            'risks': risks,
            'risk_level': risk_level
        }

        return jsonify(result)

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/strip', methods=['POST'])
def strip():
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400

    file = request.files['file']
    try:
        img_bytes = file.read()
        image = Image.open(io.BytesIO(img_bytes))
        clean_image = strip_exif(image)

        buf = io.BytesIO()
        fmt = image.format or 'JPEG'
        if fmt == 'JPEG':
            clean_image.save(buf, format='JPEG', quality=95)
        else:
            clean_image.save(buf, format=fmt)
        buf.seek(0)

        encoded = base64.b64encode(buf.read()).decode('utf-8')
        mime = 'image/jpeg' if fmt == 'JPEG' else f'image/{fmt.lower()}'

        return jsonify({
            'success': True,
            'filename': 'clean_' + file.filename,
            'data': encoded,
            'mime': mime,
            'message': 'All EXIF metadata successfully stripped'
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
