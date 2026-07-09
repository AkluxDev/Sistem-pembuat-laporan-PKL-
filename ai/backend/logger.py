# backend/ai/logger.py
import logging
import sys
import json
from datetime import datetime

class StructuredLogger:
    def __init__(self, name: str = "AI_Agent"):
        self.logger = logging.getLogger(name)
        self.logger.setLevel(logging.INFO)
        if not self.logger.handlers:
            handler = logging.StreamHandler(sys.stdout)
            formatter = logging.Formatter('%(message)s')
            handler.setFormatter(formatter)
            self.logger.addHandler(handler)

    def _log_json(self, level: str, message: str, **kwargs):
        payload = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "level": level,
            "message": message,
            **kwargs
        }
        self.logger.info(json.dumps(payload))

    def info(self, message: str, **kwargs):
        self._log_json("INFO", message, **kwargs)

    def error(self, message: str, **kwargs):
        self._log_json("ERROR", message, **kwargs)

    def warning(self, message: str, **kwargs):
        self._log_json("WARNING", message, **kwargs)

    def security(self, message: str, **kwargs):
        self._log_json("SECURITY_ALERT", message, **kwargs)

    def audit(self, action: str, user_id: str, success: bool, **kwargs):
        self._log_json("AUDIT", f"User {user_id} performed {action}", action=action, user_id=user_id, success=success, **kwargs)

ai_logger = StructuredLogger()
