# backend/ai/provider.py
import time
from abc import ABC, abstractmethod
from typing import Iterator
from ai.backend.config import AIConfig
from ai.backend.exceptions import ProviderError


class BaseLLMProvider(ABC):
    @abstractmethod
    def generate(self, prompt: str, system_instruction: str = "") -> str:
        pass

    @abstractmethod
    def generate_stream(self, prompt: str, system_instruction: str = "") -> Iterator[str]:
        pass


class GeminiProvider(BaseLLMProvider):
    def __init__(self, api_key: str):
        self.api_key = api_key

    def _parse_gemini_error(self, response):
        """Extracts error code and message from a non-OK Gemini response."""
        status = response.status_code
        try:
            err = response.json().get("error", {})
            msg = err.get("message", response.text[:300])
            # Extract retryDelay if present
            retry_delay = None
            for detail in err.get("details", []):
                if detail.get("@type", "").endswith("RetryInfo"):
                    delay_str = detail.get("retryDelay", "")
                    try:
                        retry_delay = float(delay_str.rstrip("s"))
                    except ValueError:
                        pass
        except Exception:
            msg = response.text[:300]
            retry_delay = None
        return status, msg, retry_delay

    def _raise_for_gemini_error(self, response):
        """Maps Gemini HTTP error codes to user-friendly ProviderErrors with correct status codes."""
        status, msg, _ = self._parse_gemini_error(response)

        if status == 400:
            raise ProviderError(f"Request tidak valid ke Gemini API: {msg}", status_code=400)
        elif status in (401, 403):
            raise ProviderError(
                "Gemini API Key tidak valid atau tidak punya akses. Periksa konfigurasi GEMINI_API_KEY.",
                status_code=401,
            )
        elif status == 404:
            raise ProviderError(
                f"Model Gemini tidak ditemukan: '{AIConfig.GEMINI_MODEL}'. Periksa nilai GEMINI_MODEL di .env.",
                status_code=404,
            )
        elif status == 429:
            raise ProviderError(
                "Terlalu banyak request ke Gemini. Nara sedang mencoba ulang — mohon tunggu sebentar.",
                status_code=429,
            )
        elif status >= 500:
            raise ProviderError(f"Gemini API error server ({status}): {msg}", status_code=502)
        else:
            raise ProviderError(f"Gemini API error {status}: {msg}", status_code=502)

    def _post_with_retry(self, url: str, payload: dict, headers: dict, stream: bool = False):
        """
        POST ke Gemini API dengan otomatis retry saat dapat 429.
        Maksimal GEMINI_MAX_RETRIES kali retry dengan delay GEMINI_RETRY_DELAY_SEC detik.
        """
        import requests as req

        max_retries = AIConfig.GEMINI_MAX_RETRIES
        base_delay = AIConfig.GEMINI_RETRY_DELAY_SEC

        for attempt in range(max_retries + 1):
            try:
                response = req.post(url, json=payload, headers=headers, stream=stream, timeout=30)
            except req.exceptions.Timeout:
                raise ProviderError("Request ke Gemini API timeout (30s). Coba lagi.", status_code=504)
            except req.exceptions.ConnectionError as e:
                raise ProviderError(f"Tidak dapat terhubung ke Gemini API: {str(e)}", status_code=503)

            if response.ok:
                return response

            status, msg, retry_delay = self._parse_gemini_error(response)

            # Retry hanya untuk 429 (rate limit) dan 5xx (server error sementara)
            if status == 429 and attempt < max_retries:
                # Gunakan retryDelay dari Google jika tersedia, fallback ke base_delay
                wait_sec = retry_delay if retry_delay else base_delay * (attempt + 1)
                
                # FAIL FAST: Jika butuh tunggu lebih dari 5 detik, jangan ditunggu!
                # Ini mencegah UI terlihat "nge-hang" lama sekali bagi user.
                if wait_sec > 5:
                    self._raise_for_gemini_error(response)
                    
                time.sleep(wait_sec)
                continue
            elif status >= 500 and attempt < max_retries:
                time.sleep(base_delay)
                continue

            # Tidak retry, langsung raise error
            self._raise_for_gemini_error(response)

        # Setelah semua retry habis masih 429
        raise ProviderError(
            "Gemini API sedang kelebihan beban. Silakan coba lagi dalam 1 menit.",
            status_code=429,
        )

    def generate(self, prompt: str, system_instruction: str = "") -> str:
        """Invokes the standard REST request to the Gemini API with auto-retry."""
        if not self.api_key:
            raise ProviderError(
                "Gemini API Key tidak dikonfigurasi. Set GEMINI_API_KEY di file .env.",
                status_code=503,
            )

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{AIConfig.GEMINI_MODEL}:generateContent?key={self.api_key}"
        )
        headers = {"Content-Type": "application/json"}
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "systemInstruction": {"parts": [{"text": system_instruction}]} if system_instruction else None,
        }

        response = self._post_with_retry(url, payload, headers, stream=False)

        try:
            data = response.json()
            return data["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError, ValueError) as e:
            raise ProviderError(f"Format respons Gemini tidak terduga: {str(e)}")

    def generate_stream(self, prompt: str, system_instruction: str = "") -> Iterator[str]:
        """Streams the chunks back from the Gemini API with auto-retry on 429."""
        import json

        if not self.api_key:
            raise ProviderError(
                "Gemini API Key tidak dikonfigurasi. Set GEMINI_API_KEY di file .env.",
                status_code=503,
            )

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{AIConfig.GEMINI_MODEL}:streamGenerateContent?key={self.api_key}"
        )
        headers = {"Content-Type": "application/json"}
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "systemInstruction": {"parts": [{"text": system_instruction}]} if system_instruction else None,
        }

        response = self._post_with_retry(url, payload, headers, stream=True)

        for line in response.iter_lines():
            if line:
                decoded = line.decode("utf-8").strip()
                if decoded.startswith("data:"):
                    decoded = decoded[5:].strip()
                try:
                    chunk_data = json.loads(decoded)
                    chunk_text = chunk_data["candidates"][0]["content"]["parts"][0]["text"]
                    yield chunk_text
                except Exception:
                    pass


class ProviderFactory:
    @staticmethod
    def get_provider() -> BaseLLMProvider:
        if AIConfig.PROVIDER == "gemini":
            return GeminiProvider(AIConfig.GEMINI_API_KEY)
        return GeminiProvider(AIConfig.GEMINI_API_KEY)
