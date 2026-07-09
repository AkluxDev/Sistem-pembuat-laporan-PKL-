# backend/ai/prompt_builder.py
from typing import Dict, Any, List
from ai.backend.system_prompt import SYSTEM_PROMPT

class PromptBuilder:
    @staticmethod
    def build_chat_prompt(user_prompt: str, context: Dict[str, Any], memories: List[str]) -> str:
        """Structures user query, local page state variables, and historical memories into a prompt."""
        compiled_prompt = []
        
        # 1. System Prompt Header
        compiled_prompt.append("=== SYSTEM INSTRUCTIONS ===")
        compiled_prompt.append(SYSTEM_PROMPT)
        
        # 2. Historical Facts/User Memory
        if memories:
            compiled_prompt.append("\n=== RECALLED CONTEXT FROM USER MEMORY ===")
            for mem in memories:
                compiled_prompt.append(f"- {mem}")
                
        # 3. Dynamic Page State & Document Context
        if context:
            compiled_prompt.append("\n=== ACTIVE EDITOR CONTEXT & STATE ===")
            if "active_chapter" in context:
                compiled_prompt.append(f"- Active Chapter: {context['active_chapter']}")
            if "editor_text" in context:
                # Truncate text context slightly to conserve token budgets
                truncated_text = context["editor_text"][:2000]
                compiled_prompt.append(f"- Editor Text Context:\n{truncated_text}")
            if "attachments" in context and context["attachments"]:
                compiled_prompt.append("\n=== ATTACHMENTS PARSED ===")
                for att in context["attachments"]:
                    compiled_prompt.append(f"- File: {att.get('name')}, Extracted Info: {att.get('content')}")
                    
        # 4. Active User Query
        compiled_prompt.append("\n=== USER INPUT PROMPT ===")
        compiled_prompt.append(user_prompt)
        
        return "\n".join(compiled_prompt)

    @staticmethod
    def build_command_prompt(command: str, params: Dict[str, Any]) -> str:
        """Builds a structured prompt for direct utility tasks (like grammar checks)."""
        return f"""
System Directive: You are NARA's core grammar and academic writing module.
Task: Execute command '{command}' with parameters: {params}

Ensure the output is beautifully written in formal Indonesian and directly ready to be copied into the report.
"""
