# backend/ai/cache.py
import time
from typing import Dict, Tuple, Any
from ai.backend.config import AIConfig

class SimplePromptCache:
    def __init__(self):
        # Maps query hash or prompt to (timestamp, value)
        self.store: Dict[str, Tuple[float, Any]] = {}

    def get(self, key: str) -> Any:
        now = time.time()
        if key in self.store:
            timestamp, value = self.store[key]
            # Verify expiry
            if now - timestamp < AIConfig.CACHE_EXPIRY_SECONDS:
                return value
            else:
                del self.store[key]
        return None

    def set(self, key: str, value: Any) -> None:
        self.store[key] = (time.time(), value)

    def clear(self) -> None:
        self.store.clear()

prompt_cache = SimplePromptCache()
