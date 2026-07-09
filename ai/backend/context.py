# backend/ai/context.py
from typing import Dict, Any, List, Optional

class ContextManager:
    @staticmethod
    def compile_page_context(
        active_chapter: str, 
        editor_text: str, 
        wizard_step: Optional[str] = None, 
        metadata: Optional[Dict[str, Any]] = None,
        attachments: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        """Unifies front-end states into a standardized key-value representation."""
        return {
            "active_chapter": active_chapter,
            "editor_text": editor_text,
            "wizard_step": wizard_step or "general_editor",
            "metadata": metadata or {},
            "attachments": attachments or []
        }
