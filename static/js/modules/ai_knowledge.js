'use strict';

let _knowledgeText = '';
let _knowledgeEnabled = true;
let _knowledgeFiles = [];

const CSRF_TOKEN = document.querySelector('meta[name="csrf-token"]')?.content || '';

export function isKnowledgeEnabled() {
    return _knowledgeEnabled && !!_knowledgeText;
}

export function getKnowledgeText() {
    return _knowledgeText;
}

export function initKnowledgeManager() {
    const settingsModal = document.getElementById('modalAiSettings');
    if (!settingsModal) return;

    const modalBody = settingsModal.querySelector('.modal-body');
    if (!modalBody) return;

    // Add knowledge section at the bottom of AI settings modal
    const section = document.createElement('div');
    section.id = 'knowledgeSection';
    section.innerHTML = `
        <hr>
        <div class="mb-3">
            <label class="form-label fw-semibold"><i class="bi bi-journal-text me-1"></i>Knowledge Base</label>
            <p class="small text-muted mb-2">Upload file PDF/DOCX referensi sebagai konteks tambahan untuk AI.</p>

            <div class="input-group mb-2">
                <input type="file" id="knowledgeFileInput" accept=".pdf,.docx" class="form-control form-control-sm">
                <button class="btn btn-sm btn-primary" id="btnKnowledgeUpload" type="button">
                    <i class="bi bi-upload me-1"></i>Upload
                </button>
            </div>

            <div class="form-check form-switch mb-2">
                <input class="form-check-input" type="checkbox" id="knowledgeToggle" checked>
                <label class="form-check-label small" for="knowledgeToggle">Gunakan knowledge sebagai konteks AI</label>
            </div>

            <div id="knowledgeFileList" class="small border rounded p-2 bg-light" style="max-height:150px;overflow-y:auto;">
                <div class="text-muted small">Tidak ada file knowledge.</div>
            </div>

            <div id="knowledgeStatus" class="small mt-1"></div>
        </div>
    `;

    modalBody.appendChild(section);

    document.getElementById('btnKnowledgeUpload')?.addEventListener('click', uploadKnowledgeFile);
    document.getElementById('knowledgeToggle')?.addEventListener('change', (e) => {
        _knowledgeEnabled = e.target.checked;
        if (_knowledgeEnabled) loadKnowledgeText();
    });

    refreshKnowledgeList();
    loadKnowledgeText();
}

async function uploadKnowledgeFile() {
    const input = document.getElementById('knowledgeFileInput');
    const file = input?.files?.[0];
    if (!file) {
        _showStatus('Pilih file PDF atau DOCX terlebih dahulu.', 'warning');
        return;
    }

    const btn = document.getElementById('btnKnowledgeUpload');
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Uploading...'; }

    try {
        const formData = new FormData();
        formData.append('file', file);

        const res = await fetch('/api/knowledge/upload', {
            method: 'POST',
            headers: { 'X-CSRFToken': CSRF_TOKEN },
            body: formData,
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload gagal');

        _showStatus(`"${file.name}" berhasil diupload (${data.text_length} karakter).`, 'success');
        input.value = '';
        await refreshKnowledgeList();
        await loadKnowledgeText();
    } catch (err) {
        _showStatus(`Gagal upload: ${err.message}`, 'danger');
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-upload me-1"></i>Upload'; }
    }
}

async function refreshKnowledgeList() {
    const container = document.getElementById('knowledgeFileList');
    if (!container) return;

    try {
        const res = await fetch('/api/knowledge');
        const data = await res.json();
        _knowledgeFiles = data.files || [];

        if (!_knowledgeFiles.length) {
            container.innerHTML = '<div class="text-muted small">Tidak ada file knowledge.</div>';
            return;
        }

        container.innerHTML = '';
        for (const f of _knowledgeFiles) {
            const sizeLabel = f.size > 1024 * 1024
                ? `${(f.size / 1024 / 1024).toFixed(1)} MB`
                : `${Math.round(f.size / 1024)} KB`;

            const item = document.createElement('div');
            item.className = 'd-flex align-items-center justify-content-between py-1 border-bottom';
            item.innerHTML = `
                <div class="text-truncate me-2 small">
                    <i class="bi ${f.type === 'pdf' ? 'bi-filetype-pdf' : 'bi-filetype-docx'} me-1"></i>
                    ${f.filename}
                    <span class="text-muted">(${sizeLabel})</span>
                </div>
                <button class="btn btn-sm btn-outline-danger py-0 px-1" data-filename="${f.filename}"
                        onclick="window._deleteKnowledgeFile(this.dataset.filename)">
                    <i class="bi bi-trash3"></i>
                </button>
            `;
            container.appendChild(item);
        }
    } catch (err) {
        container.innerHTML = `<div class="text-danger small">Gagal muat daftar file: ${err.message}</div>`;
    }
}

window._deleteKnowledgeFile = async (filename) => {
    if (!confirm(`Hapus "${filename}"?`)) return;
    try {
        const res = await fetch(`/api/knowledge/${encodeURIComponent(filename)}`, {
            method: 'DELETE',
            headers: { 'X-CSRFToken': CSRF_TOKEN },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal hapus');

        await refreshKnowledgeList();
        await loadKnowledgeText();
        _showStatus(`"${filename}" berhasil dihapus.`, 'success');
    } catch (err) {
        _showStatus(`Gagal hapus: ${err.message}`, 'danger');
    }
};

async function loadKnowledgeText() {
    if (!_knowledgeEnabled || !_knowledgeFiles.length) {
        _knowledgeText = '';
        return;
    }

    const texts = [];
    for (const f of _knowledgeFiles) {
        try {
            const res = await fetch(`/api/knowledge/${encodeURIComponent(f.filename)}/text`);
            const data = await res.json();
            if (res.ok && data.text) {
                texts.push(`=== ${f.filename} ===\n${data.text}`);
            }
        } catch (_) {}
    }

    _knowledgeText = texts.join('\n\n');
}

function _showStatus(msg, type = 'info') {
    const el = document.getElementById('knowledgeStatus');
    if (!el) return;
    el.innerHTML = `<span class="text-${type} small">${msg}</span>`;
    setTimeout(() => { el.innerHTML = ''; }, 5000);
}
