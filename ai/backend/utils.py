# backend/ai/utils.py
import re
from datetime import datetime
from typing import Dict, Any, List

def clean_markdown(text: str) -> str:
    """Removes backticks or formatting blocks if we need plain text output."""
    return re.sub(r'```[a-zA-Z]*\n|```', '', text)

def format_timestamp(dt: datetime = None) -> str:
    if dt is None:
        dt = datetime.utcnow()
    return dt.strftime("%Y-%m-%d %H:%M:%S UTC")

def list_to_sentence(items: List[str]) -> str:
    if not items:
        return ""
    if len(items) == 1:
        return items[0]
    return ", ".join(items[:-1]) + " dan " + items[-1]

def safe_get(d: Dict[str, Any], path: str, default: Any = None) -> Any:
    """Safely retrieves values from nested structures using dot notation."""
    parts = path.split(".")
    curr = d
    for p in parts:
        if isinstance(curr, dict) and p in curr:
            curr = curr[p]
        else:
            return default
    return curr
