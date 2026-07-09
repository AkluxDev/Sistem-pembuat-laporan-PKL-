# backend/ai/websocket.py
import json
from typing import Dict, Any, Callable, List

class AIWebSocketServer:
    def __init__(self):
        # Keeps track of connected active client sessions
        self.active_connections: List[str] = []

    def on_connect(self, client_id: str):
        self.active_connections.append(client_id)
        return {"status": "connected", "client_id": client_id}

    def on_disconnect(self, client_id: str):
        if client_id in self.active_connections:
            self.active_connections.remove(client_id)
        return {"status": "disconnected", "client_id": client_id}

    def process_message(self, client_id: str, message_str: str) -> str:
        """Processes real-time inbound payloads, returning serialized text/PCM JSON."""
        try:
            payload = json.loads(message_str)
            action = payload.get("action", "ping")
            
            if action == "audio_stream":
                # Mock PCM return for Live audio setups
                return json.dumps({
                    "event": "audio_chunk",
                    "status": "processing",
                    "client_id": client_id
                })
            else:
                return json.dumps({
                    "event": "pong",
                    "client_id": client_id
                })
        except Exception as e:
            return json.dumps({"event": "error", "message": str(e)})

websocket_manager = AIWebSocketServer()
