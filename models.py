from datetime import datetime

from flask_login import UserMixin
from flask_sqlalchemy import SQLAlchemy


db = SQLAlchemy()


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    google_id = db.Column(db.String(255), unique=True, nullable=False, index=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    name = db.Column(db.String(255), nullable=False)
    picture = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    last_login = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    documents = db.relationship(
        "Document",
        backref="user",
        lazy=True,
        cascade="all, delete-orphan",
        order_by="Document.updated_at.desc()",
    )


class Document(db.Model):
    __tablename__ = "documents"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    title = db.Column(db.String(255), nullable=False, default="Laporan PKL")
    content_json = db.Column(db.Text, nullable=False, default="{}")
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    updated_at = db.Column(
        db.DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
        index=True,
    )
    last_autosave = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)


class Image(db.Model):
    """
    Persistent, deduplicated image storage.

    - Every image is identified by its SHA-256 hash (unique across all users).
    - Deduplication: uploading the same file multiple times stores it only once on disk.
    - Ownership: user_id tracks who originally uploaded the image.
    - Cleanup: last_used_at allows finding truly orphaned images.
    """
    __tablename__ = "images"

    id = db.Column(db.Integer, primary_key=True)

    # ── Identity ──────────────────────────────────────────────────────────────
    hash = db.Column(db.String(64), unique=True, nullable=False, index=True)
    stored_filename = db.Column(db.String(255), nullable=False)   # hash.ext on disk
    original_filename = db.Column(db.String(255), nullable=True)  # original upload name

    # ── Ownership ─────────────────────────────────────────────────────────────
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True, index=True)

    # ── Metadata ──────────────────────────────────────────────────────────────
    mimetype = db.Column(db.String(100), nullable=True)
    size = db.Column(db.Integer, nullable=True)   # bytes on disk (compressed)
    width = db.Column(db.Integer, nullable=True)  # pixels
    height = db.Column(db.Integer, nullable=True) # pixels

    # ── Timestamps ────────────────────────────────────────────────────────────
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    last_used_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=True)
