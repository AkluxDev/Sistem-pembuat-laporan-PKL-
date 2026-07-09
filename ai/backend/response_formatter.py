# backend/ai/response_formatter.py
import re

class ResponseFormatter:
    @staticmethod
    def format_academic_output(text: str) -> str:
        """Standardizes casing, capitalizations, double spaces, and paragraph transitions."""
        if not text:
            return ""
            
        # 1. Normalize spacing
        formatted = re.sub(r' +', ' ', text)
        formatted = formatted.replace("\r\n", "\n")
        
        # 2. Capitalize starts of Indonesian sentences
        # A simple pattern to match sentence boundaries and capitalize the next letter
        def capitalize_match(match):
            return match.group(1) + match.group(2).upper()
            
        formatted = re.sub(r'([.!?]\s+)([a-z])', capitalize_match, formatted)
        
        # 3. Ensure appropriate spacing around punctuation
        formatted = re.sub(r'\s+([.,!?])', r'\1', formatted)
        
        return formatted.strip()

    @staticmethod
    def add_academic_citations(text: str, citations: list) -> str:
        """Appends bibliographic mappings to the footer of responses."""
        if not citations:
            return text
            
        footer = "\n\n**Acuan Referensi Akademis:**\n"
        for idx, cit in enumerate(citations, 1):
            footer += f"[{idx}] {cit}\n"
            
        return text + footer
