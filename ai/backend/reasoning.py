# backend/ai/reasoning.py

class ReasoningEngine:
    @staticmethod
    def generate_thinking_steps(user_prompt: str) -> str:
        """Heuristically outlines standard cognitive milestones for drafting PKL reports."""
        prompt_lower = user_prompt.lower()
        steps = []
        
        if "bab" in prompt_lower or "laporan" in prompt_lower:
            steps.append("Mengevaluasi pedoman PKL standar nasional...")
            steps.append("Mengidentifikasi korelasi antara kurikulum keahlian dengan profil industri tempat magang...")
            steps.append("Menyelaraskan kaidah kebahasaan formal Bahasa Indonesia akademis (PUEBI)...")
        elif "bahasa" in prompt_lower or "rapikan" in prompt_lower or "typo" in prompt_lower:
            steps.append("Menganalisis gaya penulisan dan struktur kalimat informal...")
            steps.append("Mengubah penyebutan persona pertama ('saya/kita') menjadi bentuk pasif ilmiah ('penulis')...")
            steps.append("Menyesuaikan tata tulis ejaan kata depan, imbuhan, serta konjungsi intrakalimat...")
        else:
            steps.append("Menganalisis intensi pengeditan umum...")
            steps.append("Menyeimbangkan detail log harian logbook PKL ke dalam struktur paragraf formal...")
            
        return "\n".join([f"- {s}" for s in steps])
