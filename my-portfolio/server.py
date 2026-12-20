import os
import re
import time
import uuid
import json
import hmac
from flask import Flask, request, jsonify, send_from_directory, abort

app = Flask(__name__, static_folder='.', static_url_path='')


def load_env(path='.env'):
    path = os.path.join(os.path.dirname(__file__), path)
    if not os.path.exists(path):
        return
    with open(path) as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            key, value = line.split('=', 1)
            os.environ.setdefault(key.strip(), value.strip())


load_env()

GALLERY_PIN = os.environ.get('GALLERY_PIN', '')

IMAGES_DIR  = os.path.join(os.path.dirname(__file__), 'src', 'assets', 'images')
GALLERY_DIR = os.path.join(IMAGES_DIR, 'gallery')
EVENTS_FILE = os.path.join(GALLERY_DIR, 'events.json')
ALLOWED = {'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif'}
os.makedirs(GALLERY_DIR, exist_ok=True)

# Simple in-memory brute-force guard for the PIN. Fine for a single-process
# personal site; resets on restart.
MAX_ATTEMPTS = 6
LOCKOUT_SECONDS = 300
_failed_attempts = {}  # ip -> (count, first_failure_ts)


def allowed(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED


def client_ip():
    return request.headers.get('X-Forwarded-For', request.remote_addr) or 'unknown'


def pin_locked_out(ip):
    entry = _failed_attempts.get(ip)
    if not entry:
        return False
    count, first_ts = entry
    if time.time() - first_ts > LOCKOUT_SECONDS:
        _failed_attempts.pop(ip, None)
        return False
    return count >= MAX_ATTEMPTS


def register_failed_attempt(ip):
    count, first_ts = _failed_attempts.get(ip, (0, time.time()))
    _failed_attempts[ip] = (count + 1, first_ts)


def register_success(ip):
    _failed_attempts.pop(ip, None)


def check_pin():
    """Returns an error response tuple to short-circuit the route, or None if OK."""
    if not GALLERY_PIN:
        return jsonify({'error': 'Server has no GALLERY_PIN configured'}), 500

    ip = client_ip()
    if pin_locked_out(ip):
        return jsonify({'error': 'Too many incorrect PIN attempts. Try again later.'}), 429

    supplied = request.form.get('pin') or request.headers.get('X-Gallery-Pin', '')
    if not supplied or not hmac.compare_digest(supplied, GALLERY_PIN):
        register_failed_attempt(ip)
        return jsonify({'error': 'Incorrect PIN'}), 403

    register_success(ip)
    return None


MONTHS = {
    'jan': 1, 'january': 1, 'feb': 2, 'february': 2, 'mar': 3, 'march': 3,
    'apr': 4, 'april': 4, 'may': 5, 'jun': 6, 'june': 6, 'jul': 7, 'july': 7,
    'aug': 8, 'august': 8, 'sep': 9, 'sept': 9, 'september': 9, 'oct': 10,
    'october': 10, 'nov': 11, 'november': 11, 'dec': 12, 'december': 12,
}


def parse_event_date(date_str):
    """Best-effort parse of free-text dates like 'May 2026' for sorting.
    Returns a (year, month, day) tuple; blank/unparseable dates sort last."""
    if not date_str:
        return (0, 0, 0)
    s = date_str.strip().lower()

    year_match = re.search(r'\b(\d{4})\b', s)
    if not year_match:
        return (0, 0, 0)
    year = int(year_match.group(1))

    month = 0
    for name, num in MONTHS.items():
        if re.search(r'\b' + name + r'\b', s):
            month = num
            break

    day = 1
    day_match = re.search(r'\b(\d{1,2})(?:st|nd|rd|th)?\b', s.replace(year_match.group(1), ''))
    if day_match:
        day = min(int(day_match.group(1)), 31)

    return (year, month, day)


def read_events():
    if not os.path.exists(EVENTS_FILE):
        return []
    try:
        with open(EVENTS_FILE) as fh:
            data = json.load(fh)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def write_events(events):
    with open(EVENTS_FILE, 'w') as fh:
        json.dump(events, fh, indent=2)


@app.route('/')
def index():
    return send_from_directory('.', 'index.html')


@app.route('/images/<path:filename>')
def serve_image(filename):
    return send_from_directory(IMAGES_DIR, filename)


@app.route('/api/images', methods=['GET'])
def list_images():
    files = []
    for f in sorted(os.listdir(GALLERY_DIR)):
        if allowed(f):
            files.append({'name': f, 'url': f'/images/gallery/{f}'})
    return jsonify(files)


@app.route('/api/events', methods=['GET'])
def list_events():
    files = [f for f in sorted(os.listdir(GALLERY_DIR)) if allowed(f)]
    metadata = {e['file']: e for e in read_events() if isinstance(e, dict) and 'file' in e}
    # Extra photos belong to an event; they shouldn't show up as events of their own.
    extras = {p for e in metadata.values() for p in e.get('photos', [])}

    result = []
    for filename in files:
        if filename in extras:
            continue
        meta = metadata.get(filename, {})
        photos = [p for p in meta.get('photos', []) if os.path.isfile(os.path.join(GALLERY_DIR, p))]
        title = meta.get('title') or filename.rsplit('.', 1)[0].replace('-', ' ').replace('_', ' ').title()
        result.append({
            'file': filename,
            'url': f'/images/gallery/{filename}',
            'title': title,
            'date': meta.get('date', ''),
            'location': meta.get('location', ''),
            'tag': meta.get('tag', ''),
            'description': meta.get('description', ''),
            'photos': [f'/images/gallery/{p}' for p in photos],
        })
    result.sort(key=lambda r: parse_event_date(r['date']), reverse=True)
    return jsonify(result)


@app.route('/api/upload', methods=['POST'])
def upload():
    pin_error = check_pin()
    if pin_error:
        return pin_error

    if 'files' not in request.files:
        return jsonify({'error': 'No files provided'}), 400

    title = request.form.get('title', '').strip()
    date = request.form.get('date', '').strip()
    location = request.form.get('location', '').strip()
    tag = request.form.get('tag', '').strip()
    description = request.form.get('description', '').strip()

    saved = []
    events = read_events()
    for file in request.files.getlist('files'):
        if file and file.filename and allowed(file.filename):
            ext = file.filename.rsplit('.', 1)[1].lower()
            name = f"{uuid.uuid4().hex}.{ext}"
            file.save(os.path.join(GALLERY_DIR, name))
            saved.append({'name': name, 'url': f'/images/gallery/{name}'})
            events.append({
                'file': name,
                'title': title,
                'date': date,
                'location': location,
                'tag': tag,
                'description': description,
            })

    if not saved:
        return jsonify({'error': 'No valid image files'}), 400

    write_events(events)
    return jsonify(saved), 201


@app.route('/api/events/<filename>', methods=['PUT'])
def update_event(filename):
    pin_error = check_pin()
    if pin_error:
        return pin_error

    if not os.path.isfile(os.path.join(GALLERY_DIR, filename)):
        abort(404)

    events = read_events()
    entry = next((e for e in events if e.get('file') == filename), None)
    if entry is None:
        entry = {'file': filename}
        events.append(entry)

    for field in ('title', 'date', 'location', 'tag', 'description'):
        if field in request.form:
            entry[field] = request.form.get(field, '').strip()

    new_file = request.files.get('files')
    if new_file and new_file.filename and allowed(new_file.filename):
        old_path = os.path.join(GALLERY_DIR, filename)
        ext = new_file.filename.rsplit('.', 1)[1].lower()
        new_name = f"{uuid.uuid4().hex}.{ext}"
        new_file.save(os.path.join(GALLERY_DIR, new_name))
        os.remove(old_path)
        entry['file'] = new_name

    write_events(events)
    return jsonify(entry)


@app.route('/api/images/<filename>', methods=['DELETE'])
def delete_image(filename):
    pin_error = check_pin()
    if pin_error:
        return pin_error

    path = os.path.join(GALLERY_DIR, filename)
    if not os.path.isfile(path):
        abort(404)
    os.remove(path)

    events = read_events()
    entry = next((e for e in events if e.get('file') == filename), None)
    for extra in (entry or {}).get('photos', []):
        extra_path = os.path.join(GALLERY_DIR, os.path.basename(extra))
        if os.path.isfile(extra_path):
            os.remove(extra_path)
    events = [e for e in events if e.get('file') != filename]
    write_events(events)

    return jsonify({'deleted': filename})


if __name__ == '__main__':
    if not GALLERY_PIN:
        print("WARNING: GALLERY_PIN is not set in .env — uploads/deletes will be disabled.")
    print("Portfolio running at http://localhost:3000")
    app.run(port=3000, debug=False)
