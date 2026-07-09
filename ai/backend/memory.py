# backend/ai/memory.py
from typing import Dict, List, Any

class ConversationMemory:
    def __init__(self, max_history: int = 10):
        # Stores list of messages: {"role": "user"|"assistant", "content": "..."}
        self.history: List[Dict[str, str]] = []
        self.max_history = max_history
        self.summarized_context: str = ""

    def add_message(self, role: str, content: str) -> None:
        self.history.append({"role": role, "content": content})
        # If history exceeds limit, compress or summarize
        if len(self.history) > self.max_history:
            self.trim_history()

    def trim_history(self) -> None:
        """Prunes old messages, preserving critical context of recent exchange turns."""
        # Always retain last 4 messages, compress earlier ones
        preserved = self.history[-4:]
        to_summarize = self.history[:-4]
        
        # Simulate local summarization update
        summary_points = [f"{msg['role'].upper()}: {msg['content'][:50]}..." for msg in to_summarize]
        self.summarized_context += "; " + ", ".join(summary_points)
        
        self.history = preserved

    def get_memories(self) -> List[str]:
        memories = []
        if self.summarized_context:
            memories.append(f"Summary of previous discussion: {self.summarized_context}")
        return memories

# Map user sessions to active conversational memory blocks
session_memories: Dict[str, ConversationMemory] = {}
