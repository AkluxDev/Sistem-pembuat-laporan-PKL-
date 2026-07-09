# backend/ai/rate_limit.py
import time
from typing import Dict, List
from ai.backend.config import AIConfig
from ai.backend.exceptions import RateLimitExceededError

class SimpleRateLimiter:
    def __init__(self):
        # Maps user IDs or IP addresses to list of request timestamps
        self.history: Dict[str, List[float]] = {}

    def is_allowed(self, client_id: str) -> bool:
        """Enforces a rolling window rate limit based on configured RPM."""
        now = time.time()
        if client_id not in self.history:
            self.history[client_id] = []

        # Keep only timestamps within the last 60 seconds
        self.history[client_id] = [t for t in self.history[client_id] if now - t < 60.0]

        if len(self.history[client_id]) >= AIConfig.RATE_LIMIT_RPM:
            raise RateLimitExceededError()

        self.history[client_id].append(now)
        return True

rate_limiter = SimpleRateLimiter()
