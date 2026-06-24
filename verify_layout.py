import sys
import os
from docx import Document

# Add current directory to path so we can import core
sys.path.append(os.getcwd())

from core.doc_generator import generate_laporan_pkl

def verify_layout(order_name, penandatangan):
    data = {
        "nama_lengkap": "Siswa Test",
        "nis_nim": "12345",
        "kelas_jurusan": "XII RPL",
        "nama_sekolah": "SMK Test",
        "nama_instansi": "PT Test",
        "buat_cover": False,
        "buat_daftar_isi": False,
        "buat_tanda_tangan": True,
        "pengesahan": [
            {
                "judul": "LEMBAR PENGESAHAN TEST",
                "penandatangan": penandatangan
            }
        ]
    }
    
    print(f"Generating for order: {order_name}")
    docx_bytes = generate_laporan_pkl(data)
    
    # Save for manual inspection if needed
    filename = f"test_output_{order_name}.docx"
    with open(filename, "wb") as f:
        f.write(docx_bytes)
    
    doc = Document(filename)
    # The signature table should be the first table in the document (since we only have pengesahan)
    # Actually, SignatureEngine.build_signature_layout adds an invisible table
    table = doc.tables[0]
    
    # top_left is cell(0,0), top_right is cell(0,1), bottom_center is merged cell(5,0)-(5,1)
    # Let's check the labels and names
    
    def get_cell_text(cell):
        return " ".join([p.text for p in cell.paragraphs]).strip()

    tl_text = get_cell_text(table.cell(0, 0))
    tr_text = get_cell_text(table.cell(0, 1))
    bc_text = get_cell_text(table.cell(5, 0)) # bottom center starts at 5,0
    
    print(f"  Top Left: {tl_text}")
    print(f"  Top Right: {tr_text}")
    print(f"  Bottom Center: {bc_text}")
    
    # Validation
    assert "Kepala Program" in tl_text
    assert "Pembimbing" in tr_text
    # "Kepala Sekolah" is transformed to "Mengetahui, Kepala <Nama Sekolah>"
    assert "Kepala SMK Test" in bc_text or "Kepala Sekolah" in bc_text
    print("  Verification PASSED!")

# Order 1: Correct order
p1 = [
    {"jabatan": "Kepala Program Keahlian", "nama": "Nama Kaprog"},
    {"jabatan": "Pembimbing", "nama": "Nama Pembimbing"},
    {"jabatan": "Kepala Sekolah", "nama": "Nama Kepsek"}
]

# Order 2: Reversed
p2 = [
    {"jabatan": "Kepala Sekolah", "nama": "Nama Kepsek"},
    {"jabatan": "Pembimbing", "nama": "Nama Pembimbing"},
    {"jabatan": "Kepala Program Keahlian", "nama": "Nama Kaprog"}
]

# Order 3: Scrambled
p3 = [
    {"jabatan": "Pembimbing", "nama": "Nama Pembimbing"},
    {"jabatan": "Kepala Sekolah", "nama": "Nama Kepsek"},
    {"jabatan": "Kepala Program Keahlian", "nama": "Nama Kaprog"}
]

try:
    verify_layout("Normal", p1)
    verify_layout("Reversed", p2)
    verify_layout("Scrambled", p3)
    print("\nALL VERIFICATIONS PASSED!")
except Exception as e:
    print(f"\nVERIFICATION FAILED: {e}")
    sys.exit(1)
finally:
    # Cleanup
    for f in ["test_output_Normal.docx", "test_output_Reversed.docx", "test_output_Scrambled.docx"]:
        if os.path.exists(f):
            # os.remove(f) # Keep them for now to be sure
            pass
