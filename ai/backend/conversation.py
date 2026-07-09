# backend/ai/conversation.py
import uuid
from typing import Dict, Any, List, Optional
from datetime import datetime

class ConversationStore:
    def __init__(self):
        # Maps conversation_id to conversation details
        self.db: Dict[str, Dict[str, Any]] = {}

    def create_conversation(self, user_id: str, title: str = "New Chat") -> Dict[str, Any]:
        conv_id = str(uuid.uuid4())
        record = {
            "id": conv_id,
            "user_id": user_id,
            "title": title,
            "created_at": datetime.utcnow().isoformat() + "Z",
            "updated_at": datetime.utcnow().isoformat() + "Z",
            "messages": []
        }
        self.db[conv_id] = record
        return record

    def get_conversation(self, conv_id: str) -> Optional[Dict[str, Any]]:
        return self.db.get(conv_id)

    def append_message(self, conv_id: str, sender: str, text: str) -> None:
        if conv_id in self.db:
            self.db[conv_id]["messages"].append({
                "sender": sender,
                "text": text,
                "timestamp": datetime.utcnow().isoformat() + "Z"
            })
            self.db[conv_id]["updated_at"] = datetime.utcnow().isoformat() + "Z"

    def list_user_conversations(self, user_id: str) -> List[Dict[str, Any]]:
        return [conv for conv in self.db.values() if conv["user_id"] == user_id]

# Singleton instance for persistent memory storage mock
conversation_store = ConversationStore()
