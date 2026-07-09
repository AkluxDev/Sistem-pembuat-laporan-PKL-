# backend/ai/permissions.py
from typing import Dict, Any, List
from .exceptions import PermissionDeniedError

class PermissionGuard:
    # Role hierarchies: advisor can do everything, student has restricted writes
    ROLES = {
        "student": ["read_all", "chat", "write_report", "use_tools"],
        "advisor": ["read_all", "chat", "write_report", "use_tools", "edit_templates", "bypass_limits", "audit"]
    }

    @classmethod
    def enforce_permission(cls, user_role: str, action: str) -> None:
        """Checks if a given role is allowed to perform a specific action."""
        role = user_role.lower() if user_role else "student"
        allowed_actions = cls.ROLES.get(role, cls.ROLES["student"])
        
        if action not in allowed_actions:
            raise PermissionDeniedError(f"Role '{role}' is not authorized to perform action '{action}'.")

permission_guard = PermissionGuard()
