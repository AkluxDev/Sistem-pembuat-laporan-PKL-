# backend/ai/tokenizer.py
class TokenEstimator:
    @staticmethod
    def estimate_tokens(text: str) -> int:
        """Approximates token length based on standard linguistic character/word density ratios."""
        if not text:
            return 0
        char_count = len(text)
        word_count = len(text.split())
        
        # Standard ratio approximation: 1 token is roughly 4 characters or 0.75 words.
        token_approx_by_chars = char_count // 4
        token_approx_by_words = int(word_count * 1.3)
        
        return max(token_approx_by_chars, token_approx_by_words, 1)

    @staticmethod
    def fits_context_window(text: str, max_tokens: int = 32000) -> bool:
        return TokenEstimator.estimate_tokens(text) <= max_tokens
