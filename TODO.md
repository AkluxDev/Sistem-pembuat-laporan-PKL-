- [x] Tambahkan kembali HTML overlay generate-loading-panel pada `templates/index.html` (posisi paling bawah sebelum tag penutup body, setelah toast/modals).
- [ ] Pastikan HTML nesting benar (state success/error harus tertutup).
- [ ] Terapkan CSS overlay dengan scope `#generateLoadingPanel` (hanya edit `static/css/style.css`).
- [ ] Pastikan JS `generate.js` tidak ada syntax error, dan global handler `closeGenerateOverlay`/`retryGenerateDocument`/`_generateLaporanInternal` sesuai markup.
- [ ] Jalankan quick sanity check: buka console untuk memastikan tidak ada syntax error dan tombol generate memanggil generate.

