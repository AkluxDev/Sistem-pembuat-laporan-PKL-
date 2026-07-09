# backend/ai/upload_handler.py
import os
from ai.backend.config import AIConfig
from ai.backend.exceptions import SecurityValidationError
from ai.backend.sanitizer import InputSanitizer

class SecureUploadHandler:
    @staticmethod
    def allowed_file(filename: str) -> bool:
        return '.' in filename and \
               filename.rsplit('.', 1)[1].lower() in AIConfig.ALLOWED_EXTENSIONS

    @classmethod
    def save_file_safely(cls, filename: str, file_bytes: bytes) -> str:
        """Validates, cleans path, checks size limits, performs virus checks, and saves."""
        if len(file_bytes) > AIConfig.MAX_CONTENT_LENGTH:
            raise SecurityValidationError("File size exceeds maximum allowed limit.")

        if not cls.allowed_file(filename):
            raise SecurityValidationError("File extension not allowed.")

        # Clean filename against path traversals
        safe_name = InputSanitizer.prevent_path_traversal(filename)
        if not os.path.exists(AIConfig.UPLOAD_FOLDER):
            os.makedirs(AIConfig.UPLOAD_FOLDER)

        # Execute a mock virus scan for secure corporate environments
        cls.scan_for_malware(safe_name, file_bytes)

        full_path = os.path.join(AIConfig.UPLOAD_FOLDER, safe_name)
        with open(full_path, "wb") as f:
            f.write(file_bytes)

        return full_path

    @staticmethod
    def scan_for_malware(filename: str, file_bytes: bytes) -> None:
        """Virus scan signature validation stub."""
        # Simple validation mock for demonstration
        if b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE" in file_bytes:
            raise SecurityValidationError(f"Malware signatures identified in file {filename}.")

upload_handler = SecureUploadHandler()
