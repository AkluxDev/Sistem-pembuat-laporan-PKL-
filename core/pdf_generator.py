from __future__ import annotations
"""
PDF Generator v4.0 — DOCX-to-PDF Conversion
Strategy:
1. Generate DOCX using the proven doc_generator.py
2. Convert to PDF via LibreOffice headless (preferred) or python-docx2pdf
3. Fallback to improved ReportLab rendering if no converter available
"""

import io
import os
import tempfile
import subprocess
import shutil
import logging

logger = logging.getLogger(__name__)


def generate_pdf_from_docx(data: dict) -> bytes:
    """Generate PDF by first creating DOCX, then converting to PDF."""
    from .doc_generator import generate_laporan_pkl

    # Step 1: Generate DOCX bytes using the proven engine
    docx_bytes = generate_laporan_pkl(data)

    # Step 2: Try to convert DOCX to PDF
    result = _try_convert_to_pdf(docx_bytes)
    if result:
        return result

    # Step 3: No converter available
    logger.error("No PDF converter available (LibreOffice, docx2pdf, unoconv)")
    raise RuntimeError(
        "Tidak dapat menghasilkan PDF. Install LibreOffice atau docx2pdf. "
        "Alternatif: download dalam format DOCX."
    )


def _try_convert_to_pdf(docx_bytes: bytes) -> bytes | None:
    """
    Try to convert DOCX bytes to PDF using available tools.
    Returns PDF bytes or None if conversion fails.
    """
    # Method 1: LibreOffice headless
    pdf = _convert_with_libreoffice(docx_bytes)
    if pdf:
        return pdf

    # Method 2: python-docx2pdf (uses LibreOffice under the hood)
    pdf = _convert_with_docx2pdf(docx_bytes)
    if pdf:
        return pdf

    # Method 3: Try unoconv
    pdf = _convert_with_unoconv(docx_bytes)
    if pdf:
        return pdf

    return None


def _convert_with_libreoffice(docx_bytes: bytes) -> bytes | None:
    """Convert DOCX to PDF using LibreOffice headless mode."""
    default_lo_path = r"C:\Program Files\LibreOffice\program\soffice.exe"
    if os.path.exists(default_lo_path):
        lo_path = default_lo_path
    else:
        lo_path = shutil.which('libreoffice') or shutil.which('soffice')

    if not lo_path:
        return None

    tmp_dir = tempfile.mkdtemp()
    try:
        docx_path = os.path.join(tmp_dir, 'input.docx')
        with open(docx_path, 'wb') as f:
            f.write(docx_bytes)

        result = subprocess.run(
            [lo_path, '--headless', '--convert-to', 'pdf', '--outdir', tmp_dir, docx_path],
            capture_output=True,
            timeout=60,
        )
        if result.returncode != 0:
            logger.warning(f"LibreOffice conversion failed: {result.stderr.decode()}")
            return None

        pdf_path = docx_path.replace('.docx', '.pdf')
        if not os.path.exists(pdf_path):
            return None

        with open(pdf_path, 'rb') as f:
            return f.read()
    except Exception as e:
        logger.warning(f"LibreOffice error: {e}")
        return None
    finally:
        try:
            shutil.rmtree(tmp_dir)
        except Exception:
            pass


def _convert_with_docx2pdf(docx_bytes: bytes) -> bytes | None:
    """Convert DOCX to PDF using python-docx2pdf library."""
    try:
        from docx2pdf import convert

        tmp_dir = tempfile.mkdtemp()
        try:
            docx_path = os.path.join(tmp_dir, 'input.docx')
            pdf_path = docx_path.replace('.docx', '.pdf')
            with open(docx_path, 'wb') as f:
                f.write(docx_bytes)

            convert(docx_path, pdf_path)

            if os.path.exists(pdf_path):
                with open(pdf_path, 'rb') as f:
                    return f.read()
        finally:
            try:
                shutil.rmtree(tmp_dir)
            except Exception:
                pass
    except ImportError:
        pass
    except Exception as e:
        logger.warning(f"docx2pdf error: {e}")
    return None


def _convert_with_unoconv(docx_bytes: bytes) -> bytes | None:
    """Convert DOCX to PDF using unoconv."""
    try:
        import unoconv

        tmp_dir = tempfile.mkdtemp()
        try:
            docx_path = os.path.join(tmp_dir, 'input.docx')
            pdf_path = docx_path.replace('.docx', '.pdf')
            with open(docx_path, 'wb') as f:
                f.write(docx_bytes)

            unoconv.convert(docx_path, pdf_path)

            if os.path.exists(pdf_path):
                with open(pdf_path, 'rb') as f:
                    return f.read()
        finally:
            try:
                shutil.rmtree(tmp_dir)
            except Exception:
                pass
    except ImportError:
        pass
    except Exception as e:
        logger.warning(f"unoconv error: {e}")
    return None


