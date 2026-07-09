# backend/ai/exceptions.py

class AIError(Exception):
    """Base exception class for all AI subsystem errors."""
    def __init__(self, message: str, status_code: int = 500):
        super().__init__(message)
        self.message = message
        self.status_code = status_code

class ProviderError(AIError):
    """Raised when an external LLM provider API fails."""
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message, status_code=status_code)

class SecurityValidationError(AIError):
    """Raised when prompt injection or malicious input is detected."""
    def __init__(self, message: str = "Input rejected due to safety policies."):
        super().__init__(message, status_code=400)

class RateLimitExceededError(AIError):
    """Raised when a user exceeds the allowed request rate."""
    def __init__(self, message: str = "Too many requests. Please slow down."):
        super().__init__(message, status_code=429)

class QuotaExceededError(AIError):
    """Raised when the user's allocated token budget is exhausted."""
    def __init__(self, message: str = "Token quota exhausted."):
        super().__init__(message, status_code=403)

class PermissionDeniedError(AIError):
    """Raised when an agent attempts an unauthorized command execution."""
    def __init__(self, message: str = "Unauthorized command action."):
        super().__init__(message, status_code=403)

class DocumentParsingError(AIError):
    """Raised when a PDF or Word document fails to parse."""
    def __init__(self, message: str):
        super().__init__(message, status_code=422)
