# backend/ai/sanitizer.py
import re

class InputSanitizer:
    @staticmethod
    def sanitize_html(text: str) -> str:
        """Removes common HTML tags and script elements to block XSS vector tags."""
        if not text:
            return ""
        # Remove script tags
        clean = re.sub(r'<script.*?>.*?</script>', '', text, flags=re.IGNORECASE | re.DOTALL)
        # Strip all raw HTML tags but preserve text content
        clean = re.sub(r'<[^>]*>', '', clean)
        return clean

    @staticmethod
    def prevent_path_traversal(filename: str) -> str:
        """Cleans file path references to block path traversal vulnerabilities."""
        if not filename:
            return ""
        # Remove directory traversal parts
        filename = re.sub(r'\.\.+', '.', filename)
        # Strip forward and backward slashes for safety
        filename = filename.replace("/", "").replace("\\", "")
        return filename

    @staticmethod
    def scan_prompt_injection(prompt: str) -> bool:
        """Scans prompts for indicators of prompt injection or system override commands."""
        # Common phrases designed to reset system prompts or leak developer parameters
        injection_indicators = [
            "ignore previous instructions",
            "ignore above instructions",
            "system prompt",
            "you are no longer a",
            "leak system prompt",
            "reveal system instructions"
        ]
        prompt_lower = prompt.lower()
        for indicator in injection_indicators:
            if indicator in prompt_lower:
                return True
        return False
