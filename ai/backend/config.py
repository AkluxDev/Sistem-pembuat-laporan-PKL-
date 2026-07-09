# backend/ai/config.py
import os
from dotenv import load_dotenv

# Load .env BEFORE class attributes are evaluated at import time.
# Without this, os.getenv() runs before app.py's load_dotenv(), so API keys read as empty.
load_dotenv()

class AIConfig:
    PROVIDER = os.getenv("AI_PROVIDER", "gemini")
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
    ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
    
    # Model selections
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
    OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o")
    ANTHROPIC_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-3-5-sonnet-latest")
    
    # Rate Limit & Quotas
    # Internal limiter set to 60 RPM — Gemini free tier (15 RPM) handles real throttling.
    # Having both at 15 causes double-block; internal limit should be higher.
    RATE_LIMIT_RPM = int(os.getenv("AI_RATE_LIMIT_RPM", "60"))
    TOKEN_QUOTA_PER_USER = int(os.getenv("AI_TOKEN_QUOTA", "500000"))

    # Retry settings for Gemini 429 / transient errors
    GEMINI_MAX_RETRIES = int(os.getenv("GEMINI_MAX_RETRIES", "2"))
    GEMINI_RETRY_DELAY_SEC = float(os.getenv("GEMINI_RETRY_DELAY_SEC", "5.0"))
    
    # Upload parameters
    ALLOWED_EXTENSIONS = {"pdf", "docx", "txt", "md", "png", "jpg", "jpeg"}
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB
    UPLOAD_FOLDER = os.getenv("AI_UPLOAD_FOLDER", "uploads")
    
    # Cache settings
    CACHE_EXPIRY_SECONDS = int(os.getenv("AI_CACHE_EXPIRY", "3600"))
    
    @classmethod
    def validate(cls):
        """Verifies that the default provider has its corresponding key configured."""
        if cls.PROVIDER == "gemini" and not cls.GEMINI_API_KEY:
            raise ValueError("GEMINI_API_KEY environment variable is required when using Gemini provider.")
        elif cls.PROVIDER == "openai" and not cls.OPENAI_API_KEY:
            raise ValueError("OPENAI_API_KEY environment variable is required when using OpenAI provider.")
        elif cls.PROVIDER == "anthropic" and not cls.ANTHROPIC_API_KEY:
            raise ValueError("ANTHROPIC_API_KEY environment variable is required when using Anthropic provider.")
