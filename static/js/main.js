// Cache-buster: 270526-fixed
/* ============================================================
   main.js  â€”  v3.1 (Fixed)
   Entry point aplikasi Sistem Laporan PKL
   ============================================================ */

'use strict';

import { initNavbarScroll }                         from './modules/navbar.js';
import { initWizard, nextStep, prevStep, goToStep } from './modules/wizard.js';
import { initLiveValidationClear }                  from './modules/validation.js';

import {
    renderPengesahanInitial, tambahPengesahan, hapusPengesahan,
    tambahTTD, handleCustomJabatan,
} from './modules/pengesahan.js';

import {
    initKataPengantar, tambahUcapan, hapusUcapan,
    handleUcapanJabatanSelect,
    tambahParagrafPembuka, hapusParagrafPembuka,
    tambahParagrafPenutup, hapusParagrafPenutup,
} from './modules/kata-pengantar.js';

import {
    initIsiBuilder,
    initIsiBuilderBindings,
    collectIsiLaporanAsync,
    selectNode,
    quickAdd,
} from './modules/isi_laporan_builder.js';

import { generateLaporan, openDownloadModal, downloadGenerated }  from './modules/generate.js';
import { getImage, clearAllImages } from './modules/image_db.js';

import {
    renderRujukanInitial, tambahRujukan, hapusRujukan,
} from './modules/halaman_rujukan.js';

import { setupRecoveryTools } from './modules/recovery.js';

import {
    initCoverDropZone, handleCoverImageSelect,
    removeCoverImage, getCoverFile, restoreCoverImage, toggleOptionCard,
} from './modules/cover.js';


import { showToast } from './modules/toast.js';

import { initAiAssistant } from './modules/ai_assistant.js';
import { initKnowledgeManager } from './modules/ai_knowledge.js';


import { initLoginUI } from './modules/login.js';

import { initAiAgentSidebar } from './modules/ai_agent_sidebar.js';


// â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• 
//  AUTOSAVE â€” Comprehensive Draft System
// â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• â• 

const DRAFT_KEY = 'draft_laporan_full';
const ACTIVE_DOC_KEY = 'pkl_active_document_id';
const LEGACY_IMPORT_KEY = 'pkl_legacy_import_prompted';
const LOCAL_OWNER_KEY = 'pkl_draft_owner_user_id';
const CLOUD_AUTOSAVE_DELAY = 2000;
let _saveTimer = null;
let isRestoring = false;

const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';
const currentUser = window.__PKL_USER || { authenticated: false };

if (!currentUser.authenticated && (window.__PKL_LOGGED_OUT || localStorage.getItem(LOCAL_OWNER_KEY))) {
    clearLocalWorkspaceSync();
}

let activeDocumentId = Number(localStorage.getItem(ACTIVE_DOC_KEY) || '') || null;
let latestCloudDocument = null;

function isCloudEnabled() {
    return !!currentUser.authenticated;
}

function clearLocalWorkspaceSync() {
    try {
        localStorage.removeItem(DRAFT_KEY);
        localStorage.removeItem(ACTIVE_DOC_KEY);
        localStorage.removeItem(LEGACY_IMPORT_KEY);
        localStorage.removeItem(LOCAL_OWNER_KEY);
        Object.keys(localStorage)
            .filter(key => key.startsWith('pkl_img_v2_'))
            .forEach(key => localStorage.removeItem(key));
    } catch (err) {
        console.warn('[logout] gagal membersihkan localStorage:', err);
    }
}

async function clearLocalWorkspace() {
    clearLocalWorkspaceSync();
    activeDocumentId = null;
    try {
        await clearAllImages();
    } catch (err) {
        console.warn('[logout] gagal membersihkan IndexedDB gambar:', err);
    }
}

function markLocalDraftOwner() {
    if (currentUser.authenticated && currentUser.id) {
        localStorage.setItem(LOCAL_OWNER_KEY, String(currentUser.id));
    }
}

function autoResizeTextarea(textarea) {
    if (!(textarea instanceof HTMLTextAreaElement)) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
}

function initAutoResize(scope = document) {
    scope.querySelectorAll?.('textarea').forEach(autoResizeTextarea);
}

function updateWorkspaceIndicators() {
    const step = window.currentStep || 1;
    const sidebar = document.getElementById('sidebarCurrentStep');
    const mobile = document.getElementById('mobileStepIndicator');
    if (sidebar) sidebar.textContent = `${step}/6`;
    if (mobile) mobile.textContent = `${step} dari 6`;
}

function _imageBackups() {
    const images = {};
    try {
        Object.keys(localStorage)
            .filter(key => key.startsWith('pkl_img_v2_'))
            .forEach(key => {
                images[key.slice('pkl_img_v2_'.length)] = localStorage.getItem(key);
            });
    } catch (err) {
        console.warn('[cloud] gagal membaca backup gambar:', err);
    }
    return images;
}

function _restoreImageBackups(draft) {
    // v1: draft.images = {imgId: base64, ...}
    if (draft?.images && typeof draft.images === 'object') {
        for (const [imgId, dataUrl] of Object.entries(draft.images)) {
            if (imgId && dataUrl) {
                localStorage.setItem(`pkl_img_v2_${imgId}`, dataUrl);
            }
        }
    }
    // v2: draft.imageIds = [imgId, ...] — images already in localStorage separately
}

function _draftTitle(draft) {
    const identitas = draft?.identitas || {};
    const instansi = (identitas.namaInstansi || '').trim();
    const nama = (identitas.namaLengkap || '').trim();
    if (instansi) return `Laporan PKL ${instansi}`;
    if (nama) return `Laporan PKL ${nama}`;
    return 'Laporan PKL';
}

function _formatDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(date);
}

function _escapeHtml(value) {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

async function _cloudFetch(url, options = {}) {
    const headers = {
        ...(options.headers || {}),
        'X-CSRFToken': csrfToken,
    };
    const res = await fetch(url, { credentials: 'same-origin', ...options, headers });
    if (!res.ok) {
        let message = `HTTP ${res.status}`;
        try {
            const json = await res.json();
            message = json.error || message;
        } catch {}
        throw new Error(message);
    }
    return res.json();
}

async function _applyDraftObject(draft) {
    if (!draft || typeof draft !== 'object') return;
    _restoreImageBackups(draft);
    // Strip images from draft before saving locally (they're in pkl_img_v2_* keys now)
    const localDraft = { ...draft };
    delete localDraft.images;
    if (!localDraft.imageIds) {
        localDraft.imageIds = Object.keys(localStorage)
            .filter(k => k.startsWith('pkl_img_v2_'))
            .map(k => k.slice('pkl_img_v2_'.length));
    }
    localDraft.version = 2;
    try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(localDraft));
    } catch (err) {
        console.warn('[applyDraftObject] Gagal simpan draft lokal:', err);
        showToast('Gagal menyimpan draft. Penyimpanan lokal mungkin penuh.', 'warning');
    }
    await loadDraft();
    initAutoResize();
    updateWorkspaceIndicators();
}

function _debouncedSave() {
    if (isRestoring) return;
    clearTimeout(_saveTimer);
    _saveTimer = setTimeout(() => saveDraft(), CLOUD_AUTOSAVE_DELAY);
}

const MAX_DRAFT_SIZE = 3.5 * 1024 * 1024; // 3.5MB max draft size (safety margin under 5MB limit)

function _estimateDraftSize(obj) {
    try {
        return new Blob([JSON.stringify(obj)]).size;
    } catch (_) {
        return 0;
    }
}

function _cleanupOrphanImages() {
    const docState = window.__getDocState?.();
    if (!docState?.tree) return;
    
    const activeImgIds = new Set();
    const collectIds = (nodes) => {
        for (const n of (nodes || [])) {
            if (n.imgId) activeImgIds.add(n.imgId);
            if (n.children) collectIds(n.children);
            if (n.items) collectIds(n.items);
        }
    };
    collectIds(docState.tree);

    const allKeys = Object.keys(localStorage).filter(k => k.startsWith('pkl_img_v2_'));
    for (const key of allKeys) {
        const id = key.slice('pkl_img_v2_'.length);
        if (!activeImgIds.has(id)) {
            localStorage.removeItem(key);
        }
    }
}

async function saveDraft() {
    if (isRestoring) return;
    try {
        const draft = {};

        // 1. Identitas
        const identitasIds = [
            'namaLengkap', 'nisNim', 'kelasJurusan', 'namaSekolah',
            'namaInstansi', 'namaPembimbingLapangan', 'namaPembimbingSekolah',
            'tanggalMulai', 'tanggalSelesai',
        ];
        draft.identitas = {};
        for (const id of identitasIds) {
            draft.identitas[id] = document.getElementById(id)?.value ?? '';
        }

        // 2. Pengesahan
        draft.pengesahan = [...document.querySelectorAll('.pengesahan-item')].map(item => {
            const getVal = sel => item.querySelector(sel)?.value?.trim() ?? '';
            const ttds = [...item.querySelectorAll('.ttd-item')].map(ttd => ({
                nama: ttd.querySelector('.input-nama-ttd')?.value?.trim() ?? '',
                jabatan_select: ttd.querySelector('.input-jabatan-select')?.value ?? '',
                jabatan_manual: ttd.querySelector('.input-jabatan-ttd')?.value?.trim() ?? '',
            }));
            return {
                judul: getVal('.input-judul'), pt: getVal('.input-pt'), tujuan: getVal('.input-tujuan'),
                tahun: getVal('.input-tahun'), nama: getVal('.input-nama'), nis: getVal('.input-nis'),
                kelas: getVal('.input-kelas'), tanggal: getVal('.input-tanggal'),
                ttds
            };
        });

        // 3. Kata Pengantar
        draft.kataPengantar = {
            judul: document.getElementById('kpJudul')?.value ?? '',
            pembuka: [...document.querySelectorAll('#containerKataPembuka .input-paragraf-pembuka')].map(el => el.value ?? ''),
            penutup: [...document.querySelectorAll('#containerKataPenutup .input-paragraf-penutup')].map(el => el.value ?? ''),
            ucapan: [...document.querySelectorAll('#containerUcapanTerimaKasih .ucapan-item')].map(item => ({
                nama: item.querySelector('.input-ucapan-nama')?.value ?? '',
                jabatan_select: item.querySelector('.input-ucapan-jabatan-select')?.value ?? '',
                jabatan: item.querySelector('.input-ucapan-jabatan')?.value ?? '',
            })),
            kota_tanggal: document.getElementById('kpKotaTanggal')?.value ?? '',
            nama_penulis: document.getElementById('kpNamaPenulis')?.value ?? '',
        };

        // 4. Isi Laporan (tanpa base64 — gambar disimpan di keys terpisah)
        let docTree = window.__getDocState?.().tree || [];
        const stripImgData = (nodes) => (nodes || []).map(n => {
            const copy = { ...n };
            if (copy.imgData) delete copy.imgData;
            if (copy.children) copy.children = stripImgData(copy.children);
            if (copy.items)    copy.items    = stripImgData(copy.items);
            return copy;
        });
        draft.isiLaporan = stripImgData(docTree);

        // 5. Rujukan
        draft.rujukan = [...document.querySelectorAll('.rujukan-item .input-rujukan')].map(el => el.value ?? '');

        // 6. Opsi
        draft.opsi = {
            cover: document.getElementById('switchCover')?.checked ?? false,
            daftarIsi: document.getElementById('switchDaftarIsi')?.checked ?? false,
            tandaTangan: document.getElementById('switchTandaTangan')?.checked ?? false,
            kotaTtd: document.getElementById('kotaTtd')?.value ?? '',
        };

        // 7. Hanya simpan REFERENSI gambar (ID saja), BUKAN base64 data
        const allImgIds = Object.keys(localStorage).filter(k => k.startsWith('pkl_img_v2_')).map(k => k.slice('pkl_img_v2_'.length));
        draft.imageIds = allImgIds;

        draft.settings = {
            activeStep: window.currentStep || 1,
            updatedAt: new Date().toISOString(),
        };

        draft.version = 2;

        // Check size BEFORE saving
        const estimatedSize = _estimateDraftSize(draft);
        if (estimatedSize > MAX_DRAFT_SIZE) {
            // Too big — cleanup orphans and try again
            _cleanupOrphanImages();
            draft.imageIds = Object.keys(localStorage).filter(k => k.startsWith('pkl_img_v2_')).map(k => k.slice('pkl_img_v2_'.length));
            const newSize = _estimateDraftSize(draft);
            if (newSize > MAX_DRAFT_SIZE) {
                showToast('Penyimpanan lokal penuh. Hapus beberapa gambar yang tidak dipakai.', 'danger');
                return;
            }
        }

        // Save to localStorage
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));

        // Cloud autosave (include images only for cloud)
        await cloudAutosave(draft);

        const indicator = document.getElementById('saveIndicator');
        if (indicator) {
            indicator.innerHTML = isCloudEnabled()
                ? '<i class="bi bi-cloud-check text-success"></i> Cloud saved'
                : '<i class="bi bi-device-ssd text-success"></i> Local saved';
            indicator.classList.add('visible');
            setTimeout(() => indicator.classList.remove('visible'), 2000);
        }
    } catch (err) {
        console.warn('[saveDraft] Fail:', err);
        if (err.name === 'QuotaExceededError' || err.code === 22) {
            _cleanupOrphanImages();
            showToast('Penyimpanan penuh. Sistem membersihkan gambar yang tidak terpakai. Coba simpan lagi.', 'warning');
        } else {
            showToast('Gagal menyimpan draft. Periksa penyimpanan browser.', 'danger');
        }
    }
}

async function loadDraft() {
    isRestoring = true;
    try {
        let raw = localStorage.getItem(DRAFT_KEY);
        if (!raw) { isRestoring = false; return; }

        let draft;
        try { draft = JSON.parse(raw); } catch (e) { isRestoring = false; return; }
        if (!draft) { isRestoring = false; return; }

        // Handle version migration: v1 → v2
        if (!draft.version || draft.version < 2) {
            // Restore images from v1 format, then upgrade
            _restoreImageBackups(draft);
            draft.imageIds = Object.keys(localStorage).filter(k => k.startsWith('pkl_img_v2_')).map(k => k.slice('pkl_img_v2_'.length));
            delete draft.images;
            draft.version = 2;
            // Re-save in v2 format (non-blocking)
            try {
                const raw = JSON.stringify(draft);
                if (new Blob([raw]).size <= 3.5 * 1024 * 1024) {
                    localStorage.setItem(DRAFT_KEY, raw);
                }
            } catch (_) {}
        } else {
            _restoreImageBackups(draft);
        }

        // 1. Identitas
        try {
            if (draft.identitas) {
                for (const [id, val] of Object.entries(draft.identitas)) {
                    const el = document.getElementById(id); if (el) el.value = val;
                }
            }
        } catch (e) {}

        // 2. Pengesahan
        try {
            if (draft.pengesahan?.length) {
                const container = document.getElementById('containerlembarpengesahan');
                if (container) {
                    container.innerHTML = '';
                    for (const p of draft.pengesahan) {
                        tambahPengesahan();
                        const item = [...container.querySelectorAll('.pengesahan-item')].pop();
                        const sV = (sel, v) => { const el = item.querySelector(sel); if (el) el.value = v; };
                        sV('.input-judul', p.judul); sV('.input-pt', p.pt); sV('.input-tujuan', p.tujuan);
                        sV('.input-tahun', p.tahun); sV('.input-nama', p.nama); sV('.input-nis', p.nis);
                        sV('.input-kelas', p.kelas); sV('.input-tanggal', p.tanggal);
                        if (p.ttds?.length) {
                            for (const ttd of p.ttds) {
                                const ttdBtn = item.querySelector('button[onclick="tambahTTD(this)"]');
                                if (ttdBtn) ttdBtn.click();
                                const lastTtd = [...item.querySelectorAll('.ttd-item')].pop();
                                if (lastTtd) {
                                    const nI = lastTtd.querySelector('.input-nama-ttd'); if (nI) nI.value = ttd.nama;
                                    const jS = lastTtd.querySelector('.input-jabatan-select');
                                    if (jS) {
                                        jS.value = ttd.jabatan_select;
                                        if (ttd.jabatan_select === 'custom') {
                                            handleCustomJabatan(jS);
                                            const mI = lastTtd.querySelector('.input-jabatan-ttd'); if (mI) mI.value = ttd.jabatan_manual;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } catch (e) {}

        // 3. Kata Pengantar
        try {
            if (draft.kataPengantar) {
                const kp = draft.kataPengantar;
                const jE = document.getElementById('kpJudul'); if (jE) jE.value = kp.judul || '';
                const cPb = document.getElementById('containerKataPembuka');
                if (cPb && kp.pembuka?.length) {
                    cPb.innerHTML = ''; kp.pembuka.forEach(t => { tambahParagrafPembuka(); [...cPb.querySelectorAll('.input-paragraf-pembuka')].pop().value = t; });
                }
                const cPt = document.getElementById('containerKataPenutup');
                if (cPt && kp.penutup?.length) {
                    cPt.innerHTML = ''; kp.penutup.forEach(t => { tambahParagrafPenutup(); [...cPt.querySelectorAll('.input-paragraf-penutup')].pop().value = t; });
                }
                const cU = document.getElementById('containerUcapanTerimaKasih');
                if (cU && kp.ucapan?.length) {
                    cU.innerHTML = ''; kp.ucapan.forEach(u => {
                        tambahUcapan(); const lU = [...cU.querySelectorAll('.ucapan-item')].pop();
                        if (lU) {
                            const nE = lU.querySelector('.input-ucapan-nama'); if (nE) nE.value = u.nama;
                            const jS = lU.querySelector('.input-ucapan-jabatan-select'); if (jS) jS.value = u.jabatan_select;
                            const jI = lU.querySelector('.input-ucapan-jabatan'); if (jI) jI.value = u.jabatan;
                        }
                    });
                }
                const ktE = document.getElementById('kpKotaTanggal'); if (ktE) ktE.value = kp.kota_tanggal || '';
                const pnE = document.getElementById('kpNamaPenulis'); if (pnE) pnE.value = kp.nama_penulis || '';
            }
        } catch (e) {}

        // 4. Isi Laporan
        try {
            if (draft.isiLaporan?.length && window.__restoreIsiBuilderFromDraft) {
                await window.__restoreIsiBuilderFromDraft(draft.isiLaporan);
            }
        } catch (e) {}

        // 5. Rujukan
        try {
            if (draft.rujukan?.length) {
                const cR = document.getElementById('containerRujukan');
                if (cR) {
                    cR.innerHTML = ''; draft.rujukan.forEach(t => { tambahRujukan(); [...cR.querySelectorAll('.input-rujukan')].pop().value = t; });
                }
            }
        } catch (e) {}

        // 6. Opsi
        try {
            if (draft.opsi) {
                const o = draft.opsi;
                _restoreCheckbox('switchCover', 'cardCover', o.cover);
                _restoreCheckbox('switchDaftarIsi', 'cardDaftarIsi', o.daftarIsi);
                _restoreCheckbox('switchTandaTangan', 'cardTandaTangan', o.tandaTangan);
                if (o.cover) {
                    const w = document.getElementById('coverImageWrapper'); if (w) w.style.display = 'block';
                    restoreCoverImage().catch(() => {});
                }
                if (o.tandaTangan) {
                    const w = document.getElementById('kotaWrapper'); if (w) w.style.display = 'block';
                    const k = document.getElementById('kotaTtd'); if (k) k.value = o.kotaTtd || '';
                }
            }
        } catch (e) {}

    } catch (err) { console.error('[loadDraft] Fail:', err); }
    finally {
        setTimeout(() => { isRestoring = false; console.log('[loadDraft] Unlocked.'); }, 800);
    }
}

async function cloudAutosave(draft) {
    if (!isCloudEnabled() || isRestoring) return;
    try {
        // Cloud payload includes base64 images (server needs them for restore)
        const cloudDraft = { ...draft };
        cloudDraft.images = _imageBackups();
        delete cloudDraft.imageIds;

        const payload = {
            document_id: activeDocumentId,
            title: _draftTitle(draft),
            content_json: cloudDraft,
        };
        const json = await _cloudFetch('/api/documents/autosave', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        if (json.document?.id) {
            activeDocumentId = json.document.id;
            localStorage.setItem(ACTIVE_DOC_KEY, String(activeDocumentId));
        }
    } catch (err) {
        console.warn('[cloudAutosave] gagal:', err);
        const indicator = document.getElementById('saveIndicator');
        if (indicator) {
            indicator.innerHTML = '<i class="bi bi-cloud-slash text-warning"></i> Cloud pending';
            indicator.classList.add('visible');
        }
    }
}

async function initCloudWorkspace() {
    if (!isCloudEnabled()) return;
    try {
        const latest = await _cloudFetch('/api/documents/latest');
        latestCloudDocument = latest.document || null;

        const hasLocalDraft = !!localStorage.getItem(DRAFT_KEY);
        if (!hasLocalDraft && activeDocumentId) {
            try {
                const active = await _cloudFetch(`/api/documents/${activeDocumentId}`);
                if (active.document) {
                    await _applyDraftObject(active.document.content_json || {});
                    return;
                }
            } catch {
                localStorage.removeItem(ACTIVE_DOC_KEY);
                activeDocumentId = null;
            }
        }

        if (latestCloudDocument && !(hasLocalDraft && activeDocumentId === latestCloudDocument.id)) {
            document.getElementById('cloudRestoreTitle').textContent = latestCloudDocument.title || 'Laporan PKL';
            document.getElementById('cloudRestoreUpdated').textContent = _formatDate(latestCloudDocument.updated_at);
            window.bootstrap?.Modal.getOrCreateInstance(document.getElementById('modalCloudRestore')).show();
        } else if (hasLocalDraft && !localStorage.getItem(LEGACY_IMPORT_KEY)) {
            window.bootstrap?.Modal.getOrCreateInstance(document.getElementById('modalLegacyImport')).show();
            localStorage.setItem(LEGACY_IMPORT_KEY, '1');
        }

        if (window.__PKL_OPEN_DOCUMENTS) {
            openDocumentsDashboard();
        }
    } catch (err) {
        console.warn('[cloud] gagal init workspace:', err);
    }
}

async function restoreLatestCloudDocument() {
    if (!latestCloudDocument) return;
    activeDocumentId = latestCloudDocument.id;
    localStorage.setItem(ACTIVE_DOC_KEY, String(activeDocumentId));
    await _applyDraftObject(latestCloudDocument.content_json || {});
    window.bootstrap?.Modal.getInstance(document.getElementById('modalCloudRestore'))?.hide();
}

async function startNewCloudDocument() {
    activeDocumentId = null;
    localStorage.removeItem(ACTIVE_DOC_KEY);
    localStorage.removeItem(DRAFT_KEY);
    await clearAllImages();
    window.bootstrap?.Modal.getInstance(document.getElementById('modalCloudRestore'))?.hide();
    window.location.reload();
}

async function importLegacyDraftToAccount() {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    try {
        const draft = JSON.parse(raw);
        draft.images = draft.images || _imageBackups();
        const json = await _cloudFetch('/api/documents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: _draftTitle(draft), content_json: draft }),
        });
        activeDocumentId = json.document.id;
        localStorage.setItem(ACTIVE_DOC_KEY, String(activeDocumentId));
        window.bootstrap?.Modal.getInstance(document.getElementById('modalLegacyImport'))?.hide();
        showToast('Draft lokal berhasil diimport ke akun Google.', 'success');
    } catch (err) {
        showToast(`Gagal import draft: ${err.message}`, 'danger');
    }
}

async function openDocumentsDashboard() {
    if (!isCloudEnabled()) {
        window.location.href = '/login/google';
        return;
    }
    window.bootstrap?.Modal.getOrCreateInstance(document.getElementById('modalDocuments')).show();
    await refreshDocumentsDashboard();
}

async function refreshDocumentsDashboard() {
    const tbody = document.getElementById('documentsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="5" class="text-muted text-center py-4">Memuat dokumen...</td></tr>';
    try {
        const json = await _cloudFetch('/api/documents');
        const docs = json.documents || [];
        if (!docs.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-muted text-center py-4">Belum ada dokumen tersimpan.</td></tr>';
            return;
        }
        tbody.innerHTML = docs.map(doc => {
            const encodedTitle = encodeURIComponent(doc.title || 'Laporan PKL');
            return `
            <tr>
                <td>
                    <div class="fw-bold">${_escapeHtml(doc.title)}</div>
                    ${doc.id === activeDocumentId ? '<div class="small text-success">Sedang dibuka</div>' : ''}
                </td>
                <td>${_escapeHtml(_formatDate(doc.created_at))}</td>
                <td>${_escapeHtml(_formatDate(doc.updated_at))}</td>
                <td><span class="badge text-bg-success">${_escapeHtml(doc.status || 'Autosaved')}</span></td>
                <td class="text-end">
                    <div class="document-action-group">
                        <button class="btn btn-sm btn-primary" type="button" onclick="window.openCloudDocument(${doc.id})">Buka</button>
                        <button class="btn btn-sm btn-outline-secondary" type="button" onclick="window.renameCloudDocument(${doc.id}, decodeURIComponent('${encodedTitle}'))">Rename</button>
                        <button class="btn btn-sm btn-outline-secondary" type="button" onclick="window.duplicateCloudDocument(${doc.id})">Duplikat</button>
                        
                        <button class="btn-delete-uiverse" type="button" onclick="window.deleteCloudDocument(${doc.id})">
                            <svg viewBox="0 0 448 512" class="svgIcon">
                                <path d="M135.2 17.7L128 32H32C14.3 32 0 46.3 0 64S14.3 96 32 96H416c17.7 0 32-14.3 32-32s-14.3-32-32-32H320l-7.2-14.3C307.4 6.8 296.3 0 284.2 0H163.8c-12.1 0-23.2 6.8-28.6 17.7zM416 128H32L53.2 467c1.6 25.3 22.6 45 47.9 45H346.9c25.3 0 46.3-19.7 47.9-45L416 128z"></path>
                            </svg>
                        </button>
                    </div>
                </td>
            </tr>
        `;
        }).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-danger text-center py-4">${_escapeHtml(err.message)}</td></tr>`;
    }
}

async function openCloudDocument(documentId) {
    try {
        const json = await _cloudFetch(`/api/documents/${documentId}`);
        const doc = json.document;
        activeDocumentId = doc.id;
        localStorage.setItem(ACTIVE_DOC_KEY, String(activeDocumentId));
        await _applyDraftObject(doc.content_json || {});
        window.bootstrap?.Modal.getInstance(document.getElementById('modalDocuments'))?.hide();
        showToast('Dokumen berhasil dibuka.', 'success');
    } catch (err) {
        showToast(`Gagal membuka dokumen: ${err.message}`, 'danger');
    }
}

async function createCloudDocument() {
    try {
        const json = await _cloudFetch('/api/documents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'Laporan PKL Baru', content_json: {} }),
        });
        activeDocumentId = json.document.id;
        localStorage.setItem(ACTIVE_DOC_KEY, String(activeDocumentId));
        localStorage.removeItem(DRAFT_KEY);
        await clearAllImages();
        window.location.reload();
    } catch (err) {
        showToast(`Gagal membuat dokumen: ${err.message}`, 'danger');
    }
}

async function renameCloudDocument(documentId, currentTitle = '') {
    const title = prompt('Nama dokumen:', currentTitle || 'Laporan PKL');
    if (!title) return;
    try {
        await _cloudFetch(`/api/documents/${documentId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title }),
        });
        await refreshDocumentsDashboard();
    } catch (err) {
        showToast(`Gagal rename dokumen: ${err.message}`, 'danger');
    }
}

async function duplicateCloudDocument(documentId) {
    try {
        await _cloudFetch(`/api/documents/${documentId}/duplicate`, { method: 'POST' });
        await refreshDocumentsDashboard();
        showToast('Dokumen berhasil diduplikat.', 'success');
    } catch (err) {
        showToast(`Gagal duplikat dokumen: ${err.message}`, 'danger');
    }
}

async function deleteCloudDocument(documentId) {
    if (!confirm('Hapus dokumen ini?')) return;
    try {
        await _cloudFetch(`/api/documents/${documentId}`, { method: 'DELETE' });
        if (activeDocumentId === documentId) {
            activeDocumentId = null;
            localStorage.removeItem(ACTIVE_DOC_KEY);
        }
        await refreshDocumentsDashboard();
    } catch (err) {
        showToast(`Gagal hapus dokumen: ${err.message}`, 'danger');
    }
}

async function exportCurrentBackup() {
    try {
        await saveDraft();
        const raw = localStorage.getItem(DRAFT_KEY);
        const draft = raw ? JSON.parse(raw) : {};
        // Include all base64 images in the export (so backup is complete)
        draft.images = _imageBackups();
        delete draft.imageIds;
        const payload = {
            title: _draftTitle(draft),
            exported_at: new Date().toISOString(),
            content_json: draft,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const safe = payload.title.replace(/[^\w\-]+/g, '_').slice(0, 60) || 'backup_laporan_pkl';
        const a = Object.assign(document.createElement('a'), {
            href: url,
            download: `${safe}.json`,
        });
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (err) {
        showToast(`Gagal export backup: ${err.message}`, 'danger');
    }
}

async function importBackupFile(file) {
    if (!file) return;
    try {
        const payload = JSON.parse(await file.text());
        const content = payload.content_json || payload;
        if (!content || typeof content !== 'object') throw new Error('Format backup tidak valid.');

        if (isCloudEnabled()) {
            const json = await _cloudFetch('/api/documents/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: payload.title || _draftTitle(content), content_json: content }),
            });
            activeDocumentId = json.document.id;
            localStorage.setItem(ACTIVE_DOC_KEY, String(activeDocumentId));
        }

        await _applyDraftObject(content);
        if (isCloudEnabled()) await refreshDocumentsDashboard();
        showToast('Backup berhasil diimport.', 'success');
    } catch (err) {
        showToast(`Gagal import backup: ${err.message}`, 'danger');
    }
}

function _restoreCheckbox(id, cardId, val) {
    const el = document.getElementById(id); if (el) el.checked = !!val;
    const card = document.getElementById(cardId); if (card) card.classList.toggle('selected', !!val);
}

async function hapusSemuaData() {
    if (confirm('Hapus semua data?')) {
        localStorage.removeItem(DRAFT_KEY);
        await clearAllImages();
        window.location.reload();
    }
}

Object.assign(window, {
    nextStep, prevStep, goToStep,
    selectNode, quickAdd,
    tambahPengesahan, hapusPengesahan, tambahTTD, handleCustomJabatan,
    tambahUcapan, hapusUcapan, handleUcapanJabatanSelect,
    tambahParagrafPembuka, hapusParagrafPembuka,
    tambahParagrafPenutup, hapusParagrafPenutup,
    hapusSemuaData,
    generateLaporan(format = null) {
        if (!format && window.openDownloadModal) return window.openDownloadModal();
        return collectIsiLaporanAsync(true).then(isi => {
            if (window._generateLaporanInternal) return window._generateLaporanInternal(isi, format || 'docx');
        });
    },
    openDocumentsDashboard,
    restoreLatestCloudDocument,
    startNewCloudDocument,
    importLegacyDraftToAccount,
    createCloudDocument,
    openCloudDocument,
    renameCloudDocument,
    duplicateCloudDocument,
    deleteCloudDocument,
    exportCurrentBackup,
    tambahRujukan, hapusRujukan,
    handleCoverImageSelect, removeCoverImage, toggleOptionCard,
    openDownloadModal, downloadGenerated,
    currentStep: 1,
    // Populate dropdown BAB di modal AI saat dibuka
    openAiModal() {
        if (typeof window._openAiModalInternal === 'function') {
            window._openAiModalInternal();
        }
    },
});

window._cover = { getCoverFile };

document.addEventListener('input', (e) => {
    if (e.target instanceof HTMLTextAreaElement) autoResizeTextarea(e.target);
    _debouncedSave();
});

document.addEventListener('click', (e) => {
    const text = e.target.innerText || e.target.closest('button, .menu-item')?.innerText || '';
    if (text.includes('Tambah') || text.includes('Hapus') || text.includes('Duplikat')) {
        setTimeout(() => saveDraft(), 300);
    }
});

document.addEventListener('change', (e) => {
    if (e.target.matches('select, input[type="checkbox"]')) setTimeout(() => saveDraft(), 200);
});

document.addEventListener('codex:wizard-step-change', (e) => {
    updateWorkspaceIndicators();
    const { step } = e.detail;
    const shell = document.querySelector('.editor-shell');
    const sidebar = document.querySelector('.editor-sidebar');

    // Hide hero khusus hanya di step "Isi Laporan" (step4)
    const heroSection = document.getElementById('heroSection');
    if (heroSection) {
        heroSection.style.display = step === 4 ? 'none' : 'block';
    }

    if (shell && sidebar) {
        if (step === 4) {
            shell.classList.add('builder-mode');
            sidebar.style.display = 'none';
            shell.style.gridTemplateColumns = '1fr';
        } else {
            shell.classList.remove('builder-mode');
            const isDesktop = window.innerWidth >= 1200;
            sidebar.style.display = isDesktop ? 'grid' : 'none';
            shell.style.gridTemplateColumns = isDesktop ? '320px 1fr' : '1fr';
        }
    }
});


document.addEventListener('DOMContentLoaded', () => {
    // Login onboarding overlay (guest mode) should be initialized ASAP
    try {
        const isAuthenticated = !!(window.__PKL_USER && window.__PKL_USER.authenticated);
        const googleLoginUrl = document.body.dataset.loginUrl || '/login/google';
        initLoginUI(isAuthenticated, googleLoginUrl);
    } catch (e) {
        console.warn('[main] initLoginUI failed:', e);
    }


    initNavbarScroll();
    initWizard();
    initLiveValidationClear();
    renderPengesahanInitial();
    initKataPengantar();
    initCoverDropZone();
    initIsiBuilder();
    initIsiBuilderBindings();
    renderRujukanInitial();
    setupRecoveryTools();
    initAiAssistant();
    initKnowledgeManager();
    initKataPengantar();
    initAiAgentSidebar();

    loadDraft().finally(() => {
        initAutoResize();
        updateWorkspaceIndicators();
        initCloudWorkspace();
    
    
    });

    document.getElementById('backupImportInput')?.addEventListener('change', (event) => {
        importBackupFile(event.target.files?.[0]).finally(() => {
            event.target.value = '';
        });
    });
});



// ==================== SAFETY CHECK (v5.0) ====================
// Ensure all functions available globally
(function() {
    const needed = ['nextStep', 'prevStep', 'goToStep'];
    const missing = needed.filter(fn => typeof window[fn] !== 'function');
    if (missing.length > 0) {
        console.warn('[main] Missing functions:', missing);
        // Try to fallback
        if (typeof window.nextStep !== 'function') {
            window.nextStep = () => { console.log('[fallback] nextStep'); };
        }
        if (typeof window.prevStep !== 'function') {
            window.prevStep = () => { console.log('[fallback] prevStep'); };
        }
    }
    console.log('[main] Global functions check:', {
        nextStep: typeof window.nextStep,
        prevStep: typeof window.prevStep,
        goToStep: typeof window.goToStep,
    });
})();

