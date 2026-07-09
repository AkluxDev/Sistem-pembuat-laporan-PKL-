"""
Flask App â€” Sistem Laporan PKL  v2.1 (fixed)

FIX:
- File cover sementara di UPLOAD_DIR sekarang dihapus setelah
  generate selesai (sebelumnya file leak tak terbatas).
- MAX_CONTENT_LENGTH disesuaikan: 20 MB sudah cukup karena
  gambar tanda tangan dan cover dikirim sebagai base64 di JSON
  (base64 ~33% lebih besar dari binary), dan validasi di JS
  membatasi 5 MB per file.
- generate(): cleanup dilakukan di blok finally agar file
  selalu dihapus meski terjadi exception.
- Tambah endpoint /cleanup-uploads untuk maintenance manual.
- Error response selalu JSON dengan key 'error' yang konsisten.
"""

from datetime import datetime, timedelta
from secrets import token_urlsafe

from flask import Flask, request, jsonify, send_file, render_template, redirect, url_for, session
from flask_login import LoginManager, current_user, login_required, login_user, logout_user
from authlib.integrations.flask_client import OAuth
import os
import io
import json
import time
import tempfile
from werkzeug.utils import secure_filename
from core.doc_generator import generate_laporan_pkl
from core.pdf_generator import generate_pdf_from_docx
from models import db, Document, User, Image
import hashlib
from dotenv import load_dotenv
# Import Blueprint Asisten AI
from ai.backend.routes import ai_blueprint

load_dotenv()

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")
FLASK_SECRET_KEY = os.getenv("FLASK_SECRET_KEY")

app = Flask(__name__, static_folder='static', static_url_path='/static')

app.register_blueprint(ai_blueprint)

BASE_DIR   = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(BASE_DIR, 'uploads')
PERSISTENT_IMG_DIR = os.path.join(UPLOAD_DIR, 'images')
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(PERSISTENT_IMG_DIR, exist_ok=True)

app.config['SECRET_KEY'] = os.environ.get('FLASK_SECRET_KEY', 'dev-change-this-secret-key')
app.config['SQLALCHEMY_DATABASE_URI'] = f"sqlite:///{os.path.join(BASE_DIR, 'database.db')}"
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['SESSION_COOKIE_SECURE'] = os.environ.get('FLASK_COOKIE_SECURE', '0') == '1'
app.config['REMEMBER_COOKIE_HTTPONLY'] = True
app.config['REMEMBER_COOKIE_SAMESITE'] = 'Lax'
app.config['REMEMBER_COOKIE_SECURE'] = os.environ.get('FLASK_COOKIE_SECURE', '0') == '1'
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=30)
app.config['GOOGLE_CLIENT_ID'] = os.environ.get('GOOGLE_CLIENT_ID')
app.config['GOOGLE_CLIENT_SECRET'] = os.environ.get('GOOGLE_CLIENT_SECRET')

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'}

# FIX: 20 MB cukup. Base64 dari 5 MB file â‰ˆ 6.7 MB di JSON.
# Beberapa file TTD + cover = ~20 MB aman.
# FIX: 2GB Limit. Sangat besar, dibantu dengan kompresi gambar di client-side.
app.config['MAX_CONTENT_LENGTH'] = 2000 * 1024 * 1024

db.init_app(app)

login_manager = LoginManager(app)
login_manager.login_view = 'index'
login_manager.login_message = None

oauth = OAuth(app)
google = oauth.register(
    name='google',
    client_id=app.config['GOOGLE_CLIENT_ID'],
    client_secret=app.config['GOOGLE_CLIENT_SECRET'],
    server_metadata_url='https://accounts.google.com/.well-known/openid-configuration',
    client_kwargs={'scope': 'openid email profile'},
)


@login_manager.user_loader
def load_user(user_id):
    try:
        return db.session.get(User, int(user_id))
    except (TypeError, ValueError):
        return None


@login_manager.unauthorized_handler
def unauthorized():
    if request.path.startswith('/api/'):
        return jsonify({'error': 'Login diperlukan'}), 401
    return redirect(url_for('index'))


def _csrf_token():
    token = session.get('_csrf_token')
    if not token:
        token = token_urlsafe(32)
        session['_csrf_token'] = token
    return token


@app.context_processor
def inject_template_globals():
    user_payload = {'authenticated': False}
    if current_user.is_authenticated:
        user_payload = {
            'authenticated': True,
            'id': current_user.id,
            'email': current_user.email,
            'name': current_user.name,
            'picture': current_user.picture,
        }
    return {
        'csrf_token': _csrf_token,
        'current_user_payload': user_payload,
        'google_login_configured': bool(app.config.get('GOOGLE_CLIENT_ID') and app.config.get('GOOGLE_CLIENT_SECRET')),
        'logged_out': request.args.get('logged_out') == '1',
    }


def _is_csrf_exempt_endpoint(endpoint):
    if not endpoint:
        return False
    return (
        endpoint in {'google_callback', 'index', 'health', 'not_found', 'internal_error'} or
        'ai_agent_backend' in endpoint
    )


@app.before_request
def csrf_protect():
    if request.method not in {'POST', 'PUT', 'PATCH', 'DELETE'}:
        return
    if _is_csrf_exempt_endpoint(request.endpoint):
        return
    expected = session.get('_csrf_token')
    received = request.headers.get('X-CSRFToken') or request.form.get('_csrf_token')
    if not expected or received != expected:
        return jsonify({'error': 'CSRF token tidak valid. Muat ulang halaman lalu coba lagi.'}), 400


@app.after_request
def set_security_headers(response):
    response.headers.setdefault('X-Content-Type-Options', 'nosniff')
    response.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')
    response.headers.setdefault('X-Frame-Options', 'SAMEORIGIN')
    return response


with app.app_context():
    db.create_all()


def allowed_file(filename: str) -> bool:
    return (
        '.' in filename and
        filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS
    )


def sanitize_title(value: str) -> str:
    title = str(value or '').strip()
    title = ' '.join(title.split())
    return (title or 'Laporan PKL')[:255]


def _cleanup_file(path: str):
    """Hapus file sementara dengan aman (tidak raise jika gagal)."""
    if path and os.path.isfile(path):
        try:
            os.remove(path)
        except OSError:
            pass


@app.route('/')
def index():
    """Serve halaman utama."""
    return render_template('index.html')


@app.route('/login/google')
def google_login():
    if current_user.is_authenticated:
        return redirect(url_for('index'))
    if not app.config['GOOGLE_CLIENT_ID'] or not app.config['GOOGLE_CLIENT_SECRET']:
        return (
            "Google Login belum dikonfigurasi. Set GOOGLE_CLIENT_ID dan "
            "GOOGLE_CLIENT_SECRET, lalu restart server.",
            503,
        )
    session.permanent = True
    redirect_uri = url_for('google_callback', _external=True)
    return google.authorize_redirect(redirect_uri)


@app.route('/auth/google/callback')
def google_callback():
    token = google.authorize_access_token()
    user_info = token.get('userinfo') or google.parse_id_token(token)
    google_id = user_info.get('sub')
    email = user_info.get('email')
    name = user_info.get('name') or email or 'Pengguna Google'
    picture = user_info.get('picture')

    if not google_id or not email:
        return redirect(url_for('index'))

    user = User.query.filter_by(google_id=google_id).first()
    now = datetime.utcnow()
    if user is None:
        user = User(
            google_id=google_id,
            email=email,
            name=name,
            picture=picture,
            created_at=now,
            last_login=now,
        )
        db.session.add(user)
    else:
        user.email = email
        user.name = name
        user.picture = picture
        user.last_login = now

    db.session.commit()
    login_user(user, remember=True, duration=timedelta(days=30))
    session.permanent = True
    _csrf_token()
    return redirect(url_for('index'))


@app.route('/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    session.pop('_csrf_token', None)
    return redirect(url_for('index', logged_out='1'))


@app.route('/documents')
@login_required
def documents_page():
    return render_template('index.html', open_documents_on_load=True)


def _json_loads_safe(value):
    if not value:
        return {}
    try:
        return json.loads(value)
    except (TypeError, json.JSONDecodeError):
        return {}


def _iso(dt):
    return dt.isoformat() + 'Z' if dt else None


def _document_payload(document, include_content=False):
    payload = {
        'id': document.id,
        'title': document.title,
        'created_at': _iso(document.created_at),
        'updated_at': _iso(document.updated_at),
        'last_autosave': _iso(document.last_autosave),
        'status': 'Autosaved' if document.last_autosave else 'Draft',
    }
    if include_content:
        payload['content_json'] = _json_loads_safe(document.content_json)
    return payload


def _current_user_document_or_404(document_id):
    return Document.query.filter_by(id=document_id, user_id=current_user.id).first_or_404()


def _document_title_from_content(content, fallback='Laporan PKL'):
    if not isinstance(content, dict):
        return fallback
    identitas = content.get('identitas') or {}
    instansi = (identitas.get('namaInstansi') or '').strip()
    nama = (identitas.get('namaLengkap') or '').strip()
    if instansi:
        return f"Laporan PKL {instansi}"[:255]
    if nama:
        return f"Laporan PKL {nama}"[:255]
    return fallback


@app.route('/api/me')
def api_me():
    if not current_user.is_authenticated:
        return jsonify({'authenticated': False})
    return jsonify({
        'authenticated': True,
        'user': {
            'id': current_user.id,
            'email': current_user.email,
            'name': current_user.name,
            'picture': current_user.picture,
        },
    })


@app.route('/api/documents', methods=['GET'])
@login_required
def api_documents_list():
    documents = (
        Document.query
        .filter_by(user_id=current_user.id)
        .order_by(Document.updated_at.desc())
        .all()
    )
    return jsonify({'documents': [_document_payload(doc) for doc in documents]})


@app.route('/api/documents', methods=['POST'])
@login_required
def api_documents_create():
    data = request.get_json(silent=True) or {}
    content = data.get('content_json') if isinstance(data.get('content_json'), dict) else {}
    title = sanitize_title(data.get('title') or _document_title_from_content(content))
    now = datetime.utcnow()
    document = Document(
        user_id=current_user.id,
        title=title,
        content_json=json.dumps(content, ensure_ascii=False),
        created_at=now,
        updated_at=now,
        last_autosave=now,
    )
    db.session.add(document)
    db.session.commit()
    return jsonify({'document': _document_payload(document, include_content=True)}), 201


@app.route('/api/documents/latest')
@login_required
def api_documents_latest():
    document = (
        Document.query
        .filter_by(user_id=current_user.id)
        .order_by(Document.updated_at.desc())
        .first()
    )
    if document is None:
        return jsonify({'document': None})
    return jsonify({'document': _document_payload(document, include_content=True)})


@app.route('/api/documents/autosave', methods=['POST'])
@login_required
def api_documents_autosave():
    data = request.get_json(silent=True) or {}
    content = data.get('content_json')
    if not isinstance(content, dict):
        return jsonify({'error': 'content_json wajib berupa object JSON'}), 400

    document_id = data.get('document_id')
    now = datetime.utcnow()

    if document_id:
        document = Document.query.filter_by(id=document_id, user_id=current_user.id).first()
        if document is None:
            return jsonify({'error': 'Dokumen tidak ditemukan'}), 404
    else:
        document = Document(user_id=current_user.id, created_at=now)
        db.session.add(document)

    title = sanitize_title(data.get('title') or document.title or _document_title_from_content(content))
    document.title = title
    document.content_json = json.dumps(content, ensure_ascii=False)
    document.updated_at = now
    document.last_autosave = now
    db.session.commit()

    return jsonify({'document': _document_payload(document)})


@app.route('/api/documents/<int:document_id>', methods=['GET'])
@login_required
def api_documents_get(document_id):
    document = _current_user_document_or_404(document_id)
    return jsonify({'document': _document_payload(document, include_content=True)})


@app.route('/api/documents/<int:document_id>', methods=['PUT'])
@login_required
def api_documents_update(document_id):
    document = _current_user_document_or_404(document_id)
    data = request.get_json(silent=True) or {}
    if 'title' in data:
        document.title = sanitize_title(data.get('title'))
    if isinstance(data.get('content_json'), dict):
        document.content_json = json.dumps(data['content_json'], ensure_ascii=False)
        document.last_autosave = datetime.utcnow()
    document.updated_at = datetime.utcnow()
    db.session.commit()
    return jsonify({'document': _document_payload(document, include_content=True)})


@app.route('/api/documents/<int:document_id>', methods=['DELETE'])
@login_required
def api_documents_delete(document_id):
    document = _current_user_document_or_404(document_id)
    content = _json_loads_safe(document.content_json)

    # Collect hashes from this document before deletion
    hashes_in_doc = _collect_image_hashes(content)
    app.logger.info(f"[IMAGE] Deleting document {document_id}, found {len(hashes_in_doc)} image hashes")

    db.session.delete(document)
    db.session.commit()

    # Clean up orphaned images (not referenced by any other document)
    if hashes_in_doc:
        _cleanup_orphaned_images(hashes_in_doc, skip_document_id=document_id)

    return jsonify({'success': True})


@app.route('/api/documents/<int:document_id>/duplicate', methods=['POST'])
@login_required
def api_documents_duplicate(document_id):
    document = _current_user_document_or_404(document_id)
    now = datetime.utcnow()
    duplicate = Document(
        user_id=current_user.id,
        title=sanitize_title(f"{document.title} - Salinan"),
        content_json=document.content_json,
        created_at=now,
        updated_at=now,
        last_autosave=now,
    )
    db.session.add(duplicate)
    db.session.commit()
    return jsonify({'document': _document_payload(duplicate, include_content=True)}), 201


@app.route('/api/documents/<int:document_id>/export')
@login_required
def api_documents_export(document_id):
    document = _current_user_document_or_404(document_id)
    payload = {
        'title': document.title,
        'exported_at': _iso(datetime.utcnow()),
        'content_json': _json_loads_safe(document.content_json),
    }
    return jsonify(payload)


@app.route('/api/documents/import', methods=['POST'])
@login_required
def api_documents_import():
    data = request.get_json(silent=True) or {}
    content = data.get('content_json')
    if not isinstance(content, dict):
        return jsonify({'error': 'Backup tidak valid'}), 400
    title = sanitize_title(data.get('title') or _document_title_from_content(content, 'Import Backup'))
    now = datetime.utcnow()
    document = Document(
        user_id=current_user.id,
        title=title,
        content_json=json.dumps(content, ensure_ascii=False),
        created_at=now,
        updated_at=now,
        last_autosave=now,
    )
    db.session.add(document)
    db.session.commit()
    return jsonify({'document': _document_payload(document, include_content=True)}), 201


@app.route('/preview', methods=['POST'])
def preview():
    """Generate preview HTML of the report."""
    try:
        data = request.get_json(force=True) if request.is_json else {}
        if not data:
            return jsonify({"error": "Body JSON tidak valid"}), 400

        from core.preview_generator import generate_preview_html
        html = generate_preview_html(data)
        return jsonify({"html": html})

    except Exception as e:
        if isinstance(e, __import__('werkzeug.exceptions').exceptions.HTTPException):
            raise
        app.logger.exception("Error saat generate preview")
        return jsonify({"html": f"<p class='text-danger'>Error: {str(e)}</p>"})


@app.route('/generate', methods=['POST'])
@app.route('/generate/<file_format>', methods=['POST'])
def generate(file_format='docx'):
    """
    Generate dokumen .docx dari data form.

    Mode 1: application/json  â†’ data form (gambar dalam base64 di JSON)
    Mode 2: multipart/form-data â†’ data form + file gambar cover fisik
    """
    cover_path = None   # path file sementara untuk di-cleanup

    try:
        content_type = request.content_type or ''

        if 'multipart/form-data' in content_type:
            raw_data = request.form.get('data')
            if not raw_data:
                return jsonify({"error": "Field 'data' tidak ditemukan di form"}), 400

            try:
                data = json.loads(raw_data)
            except json.JSONDecodeError as e:
                return jsonify({"error": f"JSON tidak valid: {e}"}), 400

            # Simpan file cover ke disk sementara
            if 'cover_image' in request.files:
                file = request.files['cover_image']
                if file and file.filename and allowed_file(file.filename):
                    ext       = file.filename.rsplit('.', 1)[1].lower()
                    # FIX: gunakan tempfile agar nama unik dan tidak kolisi
                    fd, cover_path = tempfile.mkstemp(suffix=f'.{ext}', dir=UPLOAD_DIR)
                    os.close(fd)
                    file.save(cover_path)
                    data['cover_image_path'] = cover_path
        else:
            try:
                data = request.get_json(force=True)
            except Exception:
                data = None

            if not data:
                return jsonify({"error": "Body JSON tidak valid atau kosong"}), 400

        # Validasi field wajib
        for field in ('nama_lengkap', 'nama_instansi'):
            val = data.get(field, '')
            if not (isinstance(val, str) and val.strip()):
                return jsonify({"error": f"Field '{field}' wajib diisi"}), 400

        file_format = (file_format or request.args.get('format') or 'docx').lower()
        if file_format not in {'docx', 'pdf'}:
            return jsonify({"error": "Format unduhan tidak didukung. Gunakan docx atau pdf."}), 400

        nama_safe = data['nama_lengkap'].strip().replace(' ', '_')[:40]
        if file_format == 'pdf':
            doc_bytes = generate_pdf_from_docx(data)
            filename = f"Laporan_PKL_{nama_safe}.pdf"
            mimetype = 'application/pdf'
        else:
            doc_bytes = generate_laporan_pkl(data)
            filename = f"Laporan_PKL_{nama_safe}.docx"
            mimetype = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

        return send_file(
            io.BytesIO(doc_bytes),
            mimetype=mimetype,
            as_attachment=True,
            download_name=filename,
        )

    except Exception as e:
        # Jika e adalah HTTPException (seperti 413), biarkan ia lewat agar ditangani errorhandler global
        if isinstance(e, __import__('werkzeug.exceptions').exceptions.HTTPException):
            raise
        app.logger.exception("Error saat generate laporan")
        return jsonify({"error": f"Terjadi kesalahan: {str(e)}"}), 500

    finally:
        # FIX: selalu hapus file cover sementara setelah selesai
        _cleanup_file(cover_path)


@app.route('/upload-cover', methods=['POST'])
def upload_cover():
    """
    Endpoint opsional untuk upload cover terpisah.
    Mengembalikan path sementara untuk digunakan generate.
    """
    if 'cover_image' not in request.files:
        return jsonify({"error": "File gambar tidak ditemukan"}), 400

    file = request.files['cover_image']
    if not file.filename:
        return jsonify({"error": "Tidak ada file yang dipilih"}), 400

    if not allowed_file(file.filename):
        return jsonify({"error": "Format tidak didukung. Gunakan PNG, JPG, JPEG, GIF, atau WEBP"}), 400

    ext       = file.filename.rsplit('.', 1)[1].lower()
    fd, path  = tempfile.mkstemp(suffix=f'.{ext}', dir=UPLOAD_DIR)
    os.close(fd)
    file.save(path)

    return jsonify({"success": True, "path": path, "filename": os.path.basename(path)})


@app.route('/cleanup-uploads', methods=['POST'])
def cleanup_uploads():
    """
    Hapus file sementara yang lebih dari 1 jam (maintenance manual).
    Endpoint ini sebaiknya dilindungi auth di production.
    """
    cutoff  = time.time() - 3600  # 1 jam
    removed = 0

    for fname in os.listdir(UPLOAD_DIR):
        fpath = os.path.join(UPLOAD_DIR, fname)
        try:
            if os.path.isfile(fpath) and os.path.getmtime(fpath) < cutoff:
                os.remove(fpath)
                removed += 1
        except OSError:
            pass

    return jsonify({"removed": removed, "message": f"{removed} file dihapus"})


# ═══════════════════════════════════════════════════════════════
#  IMAGE UTILITIES
# ═══════════════════════════════════════════════════════════════

def _collect_image_hashes(content_json: dict) -> set:
    """Recursively collect all imgHash values from a document's content_json."""
    hashes = set()

    def _walk(obj):
        if isinstance(obj, dict):
            h = obj.get('imgHash')
            if h and isinstance(h, str) and len(h) == 64:
                hashes.add(h)
            for v in obj.values():
                _walk(v)
        elif isinstance(obj, list):
            for item in obj:
                _walk(item)

    _walk(content_json)
    return hashes


def _cleanup_orphaned_images(hashes: set, skip_document_id: int = None):
    """
    Delete physical files and DB records for image hashes that are no longer
    referenced by any document (excluding skip_document_id which was just deleted).
    """
    for img_hash in hashes:
        # Check if any remaining document references this hash
        all_docs = Document.query.all()
        still_used = False
        for doc in all_docs:
            if doc.id == skip_document_id:
                continue
            if img_hash in (doc.content_json or ''):
                still_used = True
                break

        if not still_used:
            img = Image.query.filter_by(hash=img_hash).first()
            if img:
                filepath = os.path.join(PERSISTENT_IMG_DIR, img.stored_filename)
                _cleanup_file(filepath)
                db.session.delete(img)
                app.logger.info(f"[IMAGE] Deleted orphaned image: {img_hash[:16]}... ({img.stored_filename})")
            else:
                # Try to remove file if DB record is missing
                for fn in os.listdir(PERSISTENT_IMG_DIR):
                    if fn.startswith(img_hash):
                        _cleanup_file(os.path.join(PERSISTENT_IMG_DIR, fn))
                        app.logger.info(f"[IMAGE] Deleted orphaned file (no DB record): {fn}")

    try:
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        app.logger.error(f"[IMAGE] Error during orphan cleanup commit: {e}")


def _get_image_dimensions(img_bytes: bytes):
    """Get (width, height) using Pillow, or (None, None) if unavailable."""
    try:
        from PIL import Image as PILImage
        import io
        img = PILImage.open(io.BytesIO(img_bytes))
        return img.width, img.height
    except Exception:
        return None, None


# ═══════════════════════════════════════════════════════════════
#  DEDUPLICATED IMAGE STORAGE SYSTEM
# ═══════════════════════════════════════════════════════════════

@app.route('/api/images/upload', methods=['POST'])
@login_required
def api_images_upload():
    """
    Upload image, compute SHA-256, deduplicate, and store once.
    Returns hash + metadata for use as a lightweight reference.
    """
    if 'image' not in request.files:
        return jsonify({"error": "Field 'image' tidak ditemukan"}), 400

    file = request.files['image']
    if not file.filename:
        return jsonify({"error": "Tidak ada file yang dipilih"}), 400

    if not allowed_file(file.filename):
        return jsonify({"error": "Format tidak didukung"}), 400

    img_bytes = file.read()
    if len(img_bytes) > 10 * 1024 * 1024:
        return jsonify({"error": "Ukuran gambar maksimal 10MB"}), 400

    img_hash = hashlib.sha256(img_bytes).hexdigest()
    app.logger.info(f"[IMAGE] Upload request: {file.filename} ({len(img_bytes)} bytes), hash={img_hash[:16]}...")

    # Deduplication: check existing record
    existing = Image.query.filter_by(hash=img_hash).first()
    if existing:
        app.logger.info(f"[IMAGE] Deduplicated — already stored as {existing.stored_filename}")
        # Update ownership if not set
        if existing.user_id is None:
            existing.user_id = current_user.id
        existing.last_used_at = datetime.utcnow()
        db.session.commit()
        return jsonify({
            "success": True,
            "hash": img_hash,
            "width": existing.width,
            "height": existing.height,
            "size": existing.size,
            "url": url_for('api_images_get', img_hash=img_hash, _external=True)
        })

    # New image — save physical file
    ext = (file.filename.rsplit('.', 1)[1].lower()) if '.' in file.filename else 'jpg'
    stored_filename = f"{img_hash}.{ext}"
    filepath = os.path.join(PERSISTENT_IMG_DIR, stored_filename)

    with open(filepath, 'wb') as f:
        f.write(img_bytes)
    app.logger.info(f"[IMAGE] Stored new image: {stored_filename}")

    # Get dimensions
    width, height = _get_image_dimensions(img_bytes)

    # Save metadata to DB
    new_img = Image(
        hash=img_hash,
        stored_filename=stored_filename,
        original_filename=file.filename,
        user_id=current_user.id,
        mimetype=file.mimetype,
        size=len(img_bytes),
        width=width,
        height=height,
        created_at=datetime.utcnow(),
        last_used_at=datetime.utcnow(),
    )
    db.session.add(new_img)
    db.session.commit()
    app.logger.info(f"[IMAGE] DB record created for {img_hash[:16]}... ({width}x{height})")

    return jsonify({
        "success": True,
        "hash": img_hash,
        "width": width,
        "height": height,
        "size": len(img_bytes),
        "url": url_for('api_images_get', img_hash=img_hash, _external=True)
    })


@app.route('/api/images/<img_hash>')
@login_required
def api_images_get(img_hash):
    """
    Serve image by hash. Requires authentication.
    Any logged-in user can view images they reference in their documents.
    """
    app.logger.debug(f"[IMAGE] Serve request for hash={img_hash[:16]}...")

    img = Image.query.filter_by(hash=img_hash).first()
    if not img:
        # Fallback: scan folder if DB record is missing
        app.logger.warning(f"[IMAGE] No DB record for hash={img_hash[:16]}..., scanning folder")
        for ext in ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp']:
            path = os.path.join(PERSISTENT_IMG_DIR, f"{img_hash}.{ext}")
            if os.path.isfile(path):
                app.logger.info(f"[IMAGE] Found file without DB record: {img_hash}.{ext}")
                return send_file(path)
        app.logger.error(f"[IMAGE] Image not found: {img_hash[:16]}...")
        return jsonify({"error": "Gambar tidak ditemukan"}), 404

    # Serve from stored_filename
    filepath = os.path.join(PERSISTENT_IMG_DIR, img.stored_filename)
    if not os.path.isfile(filepath):
        # Try to find file with any extension starting with hash
        found = next((f for f in os.listdir(PERSISTENT_IMG_DIR) if f.startswith(img_hash)), None)
        if not found:
            app.logger.error(f"[IMAGE] Physical file missing: {img.stored_filename}")
            return jsonify({"error": "File fisik hilang"}), 404
        filepath = os.path.join(PERSISTENT_IMG_DIR, found)

    # Update last_used_at
    try:
        img.last_used_at = datetime.utcnow()
        db.session.commit()
    except Exception:
        db.session.rollback()

    return send_file(filepath, mimetype=img.mimetype or 'image/jpeg')


@app.route('/api/images/migrate-base64', methods=['POST'])
@login_required
def api_images_migrate_base64():
    """
    Migrate a legacy base64 image to server-side hash storage.
    Accepts: { "data": "data:image/...;base64,...", "filename": "...", "mimetype": "..." }
    Returns same response as /api/images/upload.
    """
    import base64 as b64lib
    data = request.get_json(silent=True) or {}
    raw = data.get('data', '')

    if not raw or not raw.startswith('data:'):
        return jsonify({"error": "Field 'data' harus berupa data URI base64 (data:image/...;base64,...)"}), 400

    try:
        header, payload = raw.split(',', 1)
        img_bytes = b64lib.b64decode(payload + '==')
    except Exception as e:
        return jsonify({"error": f"Gagal decode base64: {e}"}), 400

    if len(img_bytes) > 10 * 1024 * 1024:
        return jsonify({"error": "Ukuran gambar maksimal 10MB"}), 400

    img_hash = hashlib.sha256(img_bytes).hexdigest()
    filename = data.get('filename', 'migrated.jpg')
    ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else 'jpg'
    mimetype = data.get('mimetype') or f'image/{ext}'
    app.logger.info(f"[IMAGE] migrate-base64: {filename} -> hash={img_hash[:16]}...")

    # Deduplication
    existing = Image.query.filter_by(hash=img_hash).first()
    if existing:
        existing.last_used_at = datetime.utcnow()
        db.session.commit()
        return jsonify({
            "success": True, "hash": img_hash,
            "width": existing.width, "height": existing.height, "size": existing.size,
            "url": url_for('api_images_get', img_hash=img_hash, _external=True)
        })

    stored_filename = f"{img_hash}.{ext}"
    filepath = os.path.join(PERSISTENT_IMG_DIR, stored_filename)
    with open(filepath, 'wb') as f:
        f.write(img_bytes)

    width, height = _get_image_dimensions(img_bytes)

    new_img = Image(
        hash=img_hash, stored_filename=stored_filename,
        original_filename=filename, user_id=current_user.id,
        mimetype=mimetype, size=len(img_bytes),
        width=width, height=height,
        created_at=datetime.utcnow(), last_used_at=datetime.utcnow(),
    )
    db.session.add(new_img)
    db.session.commit()
    app.logger.info(f"[IMAGE] migrate-base64: stored {stored_filename} ({width}x{height})")

    return jsonify({
        "success": True, "hash": img_hash,
        "width": width, "height": height, "size": len(img_bytes),
        "url": url_for('api_images_get', img_hash=img_hash, _external=True)
    })


@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint."""
    return jsonify({"status": "ok", "message": "Sistem Laporan PKL berjalan"})


# ═══════════════════════════════════════════════════════════════
#  KNOWLEDGE BASE — DOCX/PDF text extraction for AI
# ═══════════════════════════════════════════════════════════════

KNOWLEDGE_DIR = os.path.join(BASE_DIR, 'knowledge')
os.makedirs(KNOWLEDGE_DIR, exist_ok=True)
KNOWLEDGE_ALLOWED_EXTENSIONS = {'pdf', 'docx'}
KNOWLEDGE_MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB


def _extract_text_from_pdf(filepath):
    """Extract text from a PDF file using PyPDF2."""
    from PyPDF2 import PdfReader
    reader = PdfReader(filepath)
    text_parts = []
    for page in reader.pages:
        page_text = page.extract_text()
        if page_text:
            text_parts.append(page_text)
    return '\n\n'.join(text_parts)


def _extract_text_from_docx(filepath):
    """Extract text from a DOCX file using python-docx."""
    from docx import Document
    doc = Document(filepath)
    text_parts = []
    for para in doc.paragraphs:
        if para.text.strip():
            text_parts.append(para.text.strip())
    return '\n\n'.join(text_parts)


def _extract_text(filepath):
    """Extract text from a supported file (pdf or docx)."""
    ext = filepath.rsplit('.', 1)[-1].lower() if '.' in filepath else ''
    if ext == 'pdf':
        return _extract_text_from_pdf(filepath)
    elif ext == 'docx':
        return _extract_text_from_docx(filepath)
    return ''


def _get_knowledge_file_info(fname):
    """Get metadata for a knowledge file."""
    fpath = os.path.join(KNOWLEDGE_DIR, fname)
    try:
        stat = os.stat(fpath)
        ext = fname.rsplit('.', 1)[-1].lower() if '.' in fname else ''
        return {
            'filename': fname,
            'size': stat.st_size,
            'type': ext,
            'updated_at': datetime.utcfromtimestamp(stat.st_mtime).isoformat() + 'Z',
        }
    except OSError:
        return None


@app.route('/api/knowledge', methods=['GET'])
def api_knowledge_list():
    """List all knowledge files."""
    files = []
    for fname in os.listdir(KNOWLEDGE_DIR):
        if fname.startswith('.'):
            continue
        info = _get_knowledge_file_info(fname)
        if info:
            files.append(info)
    return jsonify({'files': files})


@app.route('/api/knowledge/upload', methods=['POST'])
def api_knowledge_upload():
    """Upload a knowledge file (PDF or DOCX) and extract its text."""
    if 'file' not in request.files:
        return jsonify({'error': 'File tidak ditemukan'}), 400
    file = request.files['file']
    if not file.filename:
        return jsonify({'error': 'Tidak ada file yang dipilih'}), 400
    
    ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
    if ext not in KNOWLEDGE_ALLOWED_EXTENSIONS:
        return jsonify({'error': 'Format file harus PDF atau DOCX'}), 400

    # Read file content to check size
    file.seek(0, os.SEEK_END)
    file_size = file.tell()
    file.seek(0)
    if file_size > KNOWLEDGE_MAX_FILE_SIZE:
        return jsonify({'error': f'Ukuran file maksimal 10MB. File ini {file_size // 1024}KB.'}), 400

    # Save file
    safe_name = secure_filename(file.filename)
    fpath = os.path.join(KNOWLEDGE_DIR, safe_name)
    file.save(fpath)

    # Extract text
    try:
        text = _extract_text(fpath)
        # Save extracted text alongside the file
        text_path = fpath + '.txt'
        with open(text_path, 'w', encoding='utf-8') as f:
            f.write(text)
    except Exception as e:
        # If text extraction fails, remove the file and return error
        _cleanup_file(fpath)
        app.logger.exception(f'Gagal ekstrak teks dari {safe_name}')
        return jsonify({'error': f'Gagal mengekstrak teks: {str(e)}'}), 500

    return jsonify({
        'message': f'{safe_name} berhasil diupload',
        'file': _get_knowledge_file_info(safe_name),
        'text_length': len(text),
    })


@app.route('/api/knowledge/<filename>/text', methods=['GET'])
def api_knowledge_text(filename):
    """Get the extracted text content of a knowledge file."""
    safe_name = secure_filename(filename)
    text_path = os.path.join(KNOWLEDGE_DIR, safe_name + '.txt')

    if not os.path.isfile(text_path):
        # Try to extract on-the-fly if text file doesn't exist
        fpath = os.path.join(KNOWLEDGE_DIR, safe_name)
        if not os.path.isfile(fpath):
            return jsonify({'error': 'File tidak ditemukan'}), 404
        try:
            text = _extract_text(fpath)
        except Exception as e:
            return jsonify({'error': f'Gagal membaca file: {str(e)}'}), 500
    else:
        try:
            with open(text_path, 'r', encoding='utf-8') as f:
                text = f.read()
        except Exception as e:
            return jsonify({'error': f'Gagal membaca teks: {str(e)}'}), 500

    return jsonify({
        'filename': safe_name,
        'text': text,
        'length': len(text),
    })


@app.route('/api/knowledge/<filename>', methods=['DELETE'])
def api_knowledge_delete(filename):
    """Delete a knowledge file and its extracted text."""
    safe_name = secure_filename(filename)
    removed = 0

    fpath = os.path.join(KNOWLEDGE_DIR, safe_name)
    if os.path.isfile(fpath):
        _cleanup_file(fpath)
        removed += 1

    text_path = fpath + '.txt'
    if os.path.isfile(text_path):
        _cleanup_file(text_path)
        removed += 1

    if removed == 0:
        return jsonify({'error': 'File tidak ditemukan'}), 404

    return jsonify({'message': f'{safe_name} berhasil dihapus', 'removed': removed})


@app.errorhandler(413)
def request_too_large(_):
    limit_mb = app.config['MAX_CONTENT_LENGTH'] // (1024 * 1024)
    return jsonify({
        "error": f"Ukuran data yang dikirim terlalu besar. Maksimal total data adalah {limit_mb} MB (termasuk gambar base64). Tips: Kurangi jumlah atau ukuran gambar."
    }), 413


@app.errorhandler(404)
def not_found(_):
    return jsonify({"error": "Endpoint tidak ditemukan"}), 404


@app.errorhandler(500)
def internal_error(_):
    return jsonify({"error": "Terjadi kesalahan internal server"}), 500


if __name__ == '__main__':
    print("=" * 50)
    print("  Sistem Laporan PKL â€” Barrr Creative  v2.1")
    print("  Akses : http://localhost:5000")
    print("=" * 50)
    app.run(debug=True, host='0.0.0.0', port=5000)

