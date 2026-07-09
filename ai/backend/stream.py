# backend/ai/stream.py
import json
from typing import Iterator

class SSEFormatter:
    @staticmethod
    def format_chunk(event: str, data: dict) -> str:
        """Formats standard Server-Sent Events (SSE) payloads."""
        serialized = json.dumps(data)
        return f"event: {event}\ndata: {serialized}\n\n"

    @classmethod
    def heartbeat(cls) -> str:
        return cls.format_chunk("heartbeat", {"timestamp": "ping"})

    @classmethod
    def text_chunk(cls, text: str, thinking_steps: str = "") -> str:
        return cls.format_chunk("message", {
            "text": text,
            "thinking_steps": thinking_steps,
            "done": False
        })

    @classmethod
    def done_chunk(cls) -> str:
        return cls.format_chunk("message", {
            "text": "",
            "done": True
        })
