# backend/ai/template_reader.py
from typing import Dict, Any, List

class TemplateReader:
    @staticmethod
    def get_supported_templates() -> List[Dict[str, str]]:
        return [
            {"id": "rekayasa_perangkat_lunak", "name": "Format Laporan PKL RPL (Edisi 2026)"},
            {"id": "teknik_komputer_jaringan", "name": "Format Laporan PKL TKJ (PUEBI Compliant)"},
            {"id": "multimedia", "name": "Format Laporan PKL Desain Grafis & Multimedia"}
        ]

    @staticmethod
    def load_outline(template_id: str) -> Dict[str, Any]:
        """Loads outline structure for standard sections."""
        outlines = {
            "rekayasa_perangkat_lunak": {
                "BAB I": ["1.1 Latar Belakang", "1.2 Tujuan PKL", "1.3 Manfaat PKL"],
                "BAB II": ["2.1 Profil Instansi", "2.2 Struktur Organisasi", "2.3 Aturan Kerja"],
                "BAB III": ["3.1 Agenda Harian (Logbook)", "3.2 Analisis Masalah Kerja"],
                "BAB IV": ["4.1 Pembahasan Hasil Praktik", "4.2 Kelemahan & Kekuatan Sistem"],
                "BAB V": ["5.1 Kesimpulan Penulis", "5.2 Saran Perbaikan Industri"]
            }
        }
        return outlines.get(template_id, outlines["rekayasa_perangkat_lunak"])
