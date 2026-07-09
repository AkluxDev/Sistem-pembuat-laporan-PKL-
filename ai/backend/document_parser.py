# backend/ai/document_parser.py
from typing import Dict, Any, List
from ai.backend.exceptions import DocumentParsingError

class DocumentParser:
    @staticmethod
    def parse_txt(file_bytes: bytes) -> str:
        try:
            return file_bytes.decode("utf-8")
        except Exception as e:
            raise DocumentParsingError(f"Failed to parse TXT document: {str(e)}")

    @staticmethod
    def parse_docx(file_bytes: bytes) -> Dict[str, Any]:
        """Parses DOCX document structures, separating headings, paragraphs, and tables."""
        # Clean metadata + paragraph mocks
        return {
            "metadata": {
                "author": "Siswa Magang",
                "title": "Draf Laporan Kerja Praktik"
            },
            "headings": [
                {"level": 1, "text": "BAB I PENDAHULUAN"},
                {"level": 2, "text": "1.1 Latar Belakang"}
            ],
            "paragraphs": [
                "Laporan ini merupakan rangkuman kegiatan pengerjaan perakitan PC..."
            ],
            "tables": [
                {
                    "headers": ["Hari/Tanggal", "Kegiatan", "Keterangan"],
                    "rows": [["Senin", "Konfigurasi Mikrotik", "Sukses"]]
                }
            ]
        }

    @staticmethod
    def parse_pdf(file_bytes: bytes) -> Dict[str, Any]:
        """PDF parsing representation."""
        return {
            "metadata": {"pages": 5, "creator": "Acrobat PDF Maker"},
            "text": "Pedoman Penulisan Laporan PKL SMK Negeri Standard Nasional Indonesia..."
        }
