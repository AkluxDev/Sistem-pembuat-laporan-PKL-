# backend/ai/planner.py
from typing import Dict, Any, List

class TaskPlanner:
    @staticmethod
    def generate_execution_plan(user_prompt: str) -> List[Dict[str, Any]]:
        """Deconstructs user's complex instructions into distinct actionable execution blocks."""
        prompt_lower = user_prompt.lower()
        plan = []
        
        # Scenario 1: Formatting / Layout structural template setups
        if "kerangka" in prompt_lower or "bab 1" in prompt_lower or "bab i" in prompt_lower:
            plan.append({
                "step": 1,
                "action": "load_template_outline",
                "params": {"template_id": "rekayasa_perangkat_lunak"}
            })
            plan.append({
                "step": 2,
                "action": "generate_academic_prose",
                "params": {"section": "BAB I PENDAHULUAN", "style": "formal"}
            })
            plan.append({
                "step": 3,
                "action": "update_form_fields",
                "params": {"target_editor_element": "bab1"}
            })
            
        # Scenario 2: Grammar refactor / spelling audits
        elif "bahasa" in prompt_lower or "rapikan" in prompt_lower or "typo" in prompt_lower:
            plan.append({
                "step": 1,
                "action": "extract_editor_paragraph",
                "params": {}
            })
            plan.append({
                "step": 2,
                "action": "apply_puebi_rules",
                "params": {"auto_correction": True}
            })
            plan.append({
                "step": 3,
                "action": "show_diff_panel",
                "params": {}
            })
            
        # Default single message general assist
        else:
            plan.append({
                "step": 1,
                "action": "general_conversational_assist",
                "params": {"prompt": user_prompt}
            })
            
        return plan
