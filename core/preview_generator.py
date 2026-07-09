"""
Preview Generator — Renders report as HTML for live preview
Shows how the final document will look with proper formatting
"""

import html as html_mod
from .doc_generator import _normalize_data, _list_label, _split_bab_title
from .docx_utils import sanitize_inline_text, sanitize_paragraph_lines


def generate_preview_html(data: dict) -> str:
    normalized = _normalize_data(data)
    parts = []

    parts.append('''
    <style>
        .preview-report {
            font-family: 'Times New Roman', Times, serif;
            font-size: 12pt;
            line-height: 1.5;
            color: #000;
            max-width: 800px;
            margin: 0 auto;
            padding: 2.5cm 2cm 2cm 2cm;
            background: #fff;
        }
        .preview-report .cover-title {
            text-align: center;
            font-weight: bold;
            font-size: 18pt;
            margin-bottom: 12pt;
        }
        .preview-report .cover-sub {
            text-align: center;
            font-weight: bold;
            font-size: 14pt;
            margin-bottom: 8pt;
        }
        .preview-report .cover-body {
            text-align: center;
            font-size: 12pt;
            margin-bottom: 4pt;
        }
        .preview-report .bab-title {
            text-align: center;
            font-weight: bold;
            font-size: 14pt;
            margin-top: 24pt;
            margin-bottom: 12pt;
        }
        .preview-report .sub-title {
            font-weight: bold;
            font-size: 12pt;
            margin-top: 12pt;
            margin-bottom: 6pt;
        }
        .preview-report .body-text {
            text-align: justify;
            text-indent: 1.27cm;
            margin-bottom: 6pt;
        }
        .preview-report .body-text-no-indent {
            text-align: justify;
            margin-bottom: 6pt;
        }
        .preview-report .list-item {
            text-align: justify;
            margin-bottom: 4pt;
            padding-left: 1.27cm;
        }
        .preview-report .caption {
            text-align: center;
            font-style: italic;
            font-size: 11pt;
            margin-top: 3pt;
            margin-bottom: 10pt;
        }
        .preview-report .ref-text {
            text-align: justify;
            margin-bottom: 6pt;
            padding-left: 1.27cm;
            text-indent: -1.27cm;
        }
        .preview-report .page-break {
            border-top: 1px dashed #ccc;
            margin: 2rem 0;
            text-align: center;
            color: #999;
            font-size: 9pt;
        }
        .preview-report .image-placeholder {
            text-align: center;
            padding: 1rem;
            background: #f5f5f5;
            border: 1px dashed #ddd;
            border-radius: 4px;
            margin: 8pt 0;
        }
        .preview-report h4 {
            text-align: center;
            font-weight: bold;
            font-size: 14pt;
            margin: 24pt 0 12pt;
        }
    </style>
    <div class="preview-report">
    ''')

    # Cover
    if normalized.get("buat_cover", True):
        parts.append(f'<div class="cover-title">LAPORAN</div>')
        parts.append(f'<div class="cover-title">PRAKTIK KERJA LAPANGAN (PKL)</div>')
        if normalized.get("nama_instansi"):
            parts.append(f'<div class="cover-sub">DI {html_mod.escape(normalized["nama_instansi"].upper())}</div>')
        parts.append(f'<div style="text-align:center;margin:24pt 0;">[Logo]</div>')
        parts.append(f'<div class="cover-body">Disusun Oleh:</div>')
        if normalized.get("nama_lengkap"):
            parts.append(f'<div class="cover-sub">{html_mod.escape(normalized["nama_lengkap"])}</div>')
        if normalized.get("nis_nim"):
            parts.append(f'<div class="cover-body">{html_mod.escape(normalized["nis_nim"])}</div>')
        if normalized.get("kelas_jurusan"):
            parts.append(f'<div class="cover-body">{html_mod.escape(normalized["kelas_jurusan"])}</div>')
        parts.append(f'<div style="height:36pt"></div>')
        if normalized.get("nama_sekolah"):
            parts.append(f'<div class="cover-sub">{html_mod.escape(normalized["nama_sekolah"].upper())}</div>')
        if normalized.get("tahun_ajaran"):
            parts.append(f'<div class="cover-body">TAHUN PELAJARAN {html_mod.escape(normalized["tahun_ajaran"])}</div>')
        parts.append('<div class="page-break">— Halaman Cover —</div>')

    # Kata Pengantar
    kata = normalized.get("kata_pengantar", {})
    if kata.get("judul"):
        parts.append(f'<h4>{html_mod.escape(kata["judul"].upper())}</h4>')
        for block in sanitize_paragraph_lines(kata.get("kata_pembuka", "")):
            parts.append(f'<div class="body-text">{html_mod.escape(block)}</div>')
        for item in kata.get("ucapan_terima", []):
            nama = html_mod.escape(item.get("nama", ""))
            jabatan = html_mod.escape(item.get("jabatan", ""))
            if nama or jabatan:
                teks = f"{nama}, selaku {jabatan}." if jabatan else f"{nama}."
                parts.append(f'<div class="list-item">\u2022 {teks}</div>')
        for block in sanitize_paragraph_lines(kata.get("kata_penutup", "")):
            parts.append(f'<div class="body-text">{html_mod.escape(block)}</div>')
        if kata.get("kota_tanggal"):
            parts.append(f'<div style="text-align:right;margin-top:16pt;">{html_mod.escape(kata["kota_tanggal"])}</div>')
        if kata.get("nama_penulis"):
            parts.append(f'<div style="text-align:right;margin-top:48pt;font-weight:bold;">{html_mod.escape(kata["nama_penulis"])}</div>')
        parts.append('<div class="page-break">— Kata Pengantar —</div>')

    # Isi Laporan
    for bab in normalized.get("isi_laporan", []):
        label, title = _split_bab_title(bab.get("judul_bab", ""), 1)
        display = f"{label}\n{title}" if title else label
        parts.append(f'<div class="bab-title">{html_mod.escape(display)}</div>')

        for sub in bab.get("subs", []):
            if sub.get("judul_sub"):
                parts.append(f'<div class="sub-title">{html_mod.escape(sub["judul_sub"])}</div>')

            for content in sub.get("contents", []):
                ctype = content.get("type", "")
                if ctype == "paragraf":
                    for block in sanitize_paragraph_lines(content.get("teks", "")):
                        parts.append(f'<div class="body-text">{html_mod.escape(block)}</div>')

                elif ctype == "gambar":
                    caption = content.get("caption", "")
                    parts.append('<div class="image-placeholder"><em>[Gambar]</em></div>')
                    if caption:
                        parts.append(f'<div class="caption">{html_mod.escape(caption)}</div>')

                elif ctype == "list":
                    for level, label_text, title_text, text, images in _walk_list_preview(
                        content.get("items", []), content.get("style", "1.")
                    ):
                        indent = 1.27 + level * 0.9
                        line = f'<span style="font-weight:bold;">{html_mod.escape(label_text)}</span>'
                        if title_text:
                            line += f' <span style="font-weight:bold;">{html_mod.escape(title_text)}</span>'
                        if text:
                            line += f' {html_mod.escape(text)}'
                        parts.append(f'<div class="list-item" style="padding-left:{indent}cm;">{line}</div>')
                        for img in images:
                            cap = img.get("caption", "")
                            parts.append('<div class="image-placeholder"><em>[Gambar]</em></div>')
                            if cap:
                                parts.append(f'<div class="caption">{html_mod.escape(cap)}</div>')

        parts.append('<div class="page-break">— Ganti Halaman —</div>')

    # Rujukan
    rujukan = normalized.get("rujukan", [])
    if rujukan:
        parts.append('<h4>DAFTAR RUJUKAN</h4>')
        for item in rujukan:
            for block in sanitize_paragraph_lines(item.get("teks", "")):
                parts.append(f'<div class="ref-text">{html_mod.escape(block)}</div>')

    parts.append('</div>')
    return ''.join(parts)


def _walk_list_preview(items, style="1.", level=0):
    rows = []
    for index, item in enumerate(items or [], start=1):
        label = _list_label(style, index)
        title = sanitize_inline_text(item.get("judul") or item.get("title") or "")
        text = sanitize_inline_text(item.get("teks") or item.get("text") or "")
        images = item.get("gambar_items") or []
        rows.append((level, label, title, text, images))
        for nested in item.get("anak", []) or item.get("children", []):
            if isinstance(nested, dict):
                rows.extend(_walk_list_preview(
                    nested.get("items", []), nested.get("style", "a."), level + 1
                ))
    return rows
