# backend/ai/validator.py
from typing import Dict, Any, List, Optional
from ai.backend.exceptions import SecurityValidationError

class InputValidator:
    @staticmethod
    def validate_chat_request(payload: Dict[str, Any]) -> None:
        if not payload:
            raise SecurityValidationError("Payload is empty.")
        if "prompt" not in payload or not isinstance(payload["prompt"], str):
            raise SecurityValidationError("Field 'prompt' is required and must be a string.")
        if len(payload["prompt"].strip()) == 0:
            raise SecurityValidationError("Field 'prompt' cannot be blank.")
        if len(payload["prompt"]) > 4000:
            raise SecurityValidationError("Field 'prompt' exceeds maximum allowed length of 4000 characters.")

    @staticmethod
    def validate_tool_execution(tool_name: str, args: Dict[str, Any]) -> None:
        if not tool_name or not isinstance(tool_name, str):
            raise SecurityValidationError("Invalid tool_name.")
        if not isinstance(args, dict):
            raise SecurityValidationError("Tool arguments must be a dictionary.")

    @staticmethod
    def validate_template_metadata(meta: Dict[str, Any]) -> None:
        required_fields = ["school_name", "student_name", "company_name"]
        for field in required_fields:
            if field not in meta or not isinstance(meta[field], str) or not meta[field].strip():
                raise SecurityValidationError(f"Metadata field '{field}' is required and cannot be empty.")
