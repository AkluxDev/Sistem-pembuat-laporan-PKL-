/* ============================================================
   modules/generate.js — v4.2 (Loading overlay fixed & de-duped)
   ============================================================ */
'use strict';

import { showToast }             from './toast.js';
import { collectPengesahanAsync } from './pengesahan.js';
import { collectKataPengantar }  from './kata-pengantar.js';
import { collectIsiLaporanAsync } from './isi_laporan_builder.js';

/**
 * Progress steps for overlay (UI-only)
 */
const GENERATE_PROGRESS_STEPS = [
  { percent: 0,   message: 'Mempersiapkan dokumen...' },
  { percent: 10,  message: 'Menyusun struktur laporan...' },
  { percent: 25,  message: 'Membuat halaman awal...' },
  { percent: 40,  message: 'Menyusun daftar isi...' },
  { percent: 55,  message: 'Menambahkan isi laporan...' },
  { percent: 70,  message: 'Mengatur format dokumen...' },
  { percent: 85,  message: 'Menyisipkan gambar...' },
  { percent: 95,  message: 'Finalisasi dokumen...' },
  { percent: 100, message: 'Dokumen selesai dibuat' },
];

const _generateUi = {
  state: 'IDLE', // IDLE/LOADING/SUCCESS/ERROR
  busy: false,
  progress: 0,
  target: 0,
  progressTimer: null,
  autoTimer: null,
  hideTimer: null,
  lastRequest: null,
};

function _getPanel() {
  return document.getElementById('generateLoadingPanel');
}
function _getProgressValueEl() {
  return document.getElementById('generateProgressValue');
}
function _getProgressMessageEl() {
  return document.getElementById('generateProgressMessage');
}
function _setGenerateState(stateUpper) {
  const panel = _getPanel();
  _generateUi.state = stateUpper;

  if (!panel) return;
  panel.dataset.state = stateUpper.toLowerCase();

  // debug (hilang bila sudah beres)
  console.debug('[generate-ui] state=', stateUpper, 'data-state=', panel.dataset.state);

  panel.querySelector('.generate-state-loading')?.setAttribute('aria-hidden', stateUpper !== 'LOADING');
  panel.querySelector('.generate-state-success')?.setAttribute('aria-hidden', stateUpper !== 'SUCCESS');
  panel.querySelector('.generate-state-error')?.setAttribute('aria-hidden', stateUpper !== 'ERROR');
}
function _setGenerateProgress(progress) {
  const next = Math.max(0, Math.min(100, Math.round(progress)));
  _generateUi.progress = next;

  const panel = _getPanel();
  const valueEl = _getProgressValueEl();
  const msgEl = _getProgressMessageEl();

  // paper progress drives translate/animation in CSS
  panel?.style.setProperty('--paper-progress', String(next)); // angka 0-100, tanpa unit

  if (valueEl) valueEl.textContent = String(next);
  if (msgEl) msgEl.textContent = _getGenerateProgressMessage(next);

  // debug
  console.debug('[generate-ui] progress=', next, 'target=', _generateUi.target, 'state=', _generateUi.state);
}
function _getGenerateProgressMessage(progress) {
  let current = GENERATE_PROGRESS_STEPS[0]?.message ?? '';
  for (const step of GENERATE_PROGRESS_STEPS) {
    if (progress >= step.percent) current = step.message;
  }
  return current;
}

function _clearGenerateTimers() {
  if (_generateUi.progressTimer) window.clearInterval(_generateUi.progressTimer);
  if (_generateUi.autoTimer) window.clearInterval(_generateUi.autoTimer);
  if (_generateUi.hideTimer) window.clearTimeout(_generateUi.hideTimer);

  _generateUi.progressTimer = null;
  _generateUi.autoTimer = null;
  _generateUi.hideTimer = null;
}

function _setGenerateOverlayVisible(on) {
  // keep CSS-driven animation, only toggle d-none
  document.getElementById('generateLoadingPanel')?.classList.toggle('d-none', !on);
}

function _setGenerateButtons(disabled) {
  document.querySelectorAll('.btn-generate').forEach(b => { b.disabled = disabled; });

  // keep backward compat with prior logic: label + spinner
  document.querySelectorAll('[id^="btnGenerateLabel"]').forEach(el => {
    el.innerHTML = disabled
      ? '<i class="bi bi-hourglass-split me-2"></i>Sedang membuat laporan...'
      : '<i class="bi bi-download me-2"></i>Generate &amp; Unduh';
  });

  document.querySelectorAll('[id^="btnGenerateSpinner"]').forEach(el => {
    el.classList.toggle('d-none', !disabled);
  });
}

function _setLoading(on) {
  _setGenerateButtons(on);
}

function _startGenerateProgressLoop() {
  window.clearInterval(_generateUi.progressTimer);
  _generateUi.progressTimer = window.setInterval(() => {
    if (_generateUi.state !== 'LOADING') return;
    if (_generateUi.progress >= _generateUi.target) return;

    _setGenerateProgress(_generateUi.progress + 1);
  }, 40);
}

function _setProgressTarget(target) {
  _generateUi.target = Math.max(_generateUi.target, Math.max(0, Math.min(100, Math.round(target))));
}

function _beginGenerateLoading() {
  _clearGenerateTimers();
  _generateUi.busy = true;
  _generateUi.progress = 0;
  _generateUi.target = 4;

  _setGenerateState('LOADING');
  _setGenerateOverlayVisible(true);
  _setGenerateButtons(true);
  _setGenerateProgress(0);

  // BUG FIX: progress loop harus dimulai agar angka naik mengejar target
  _startGenerateProgressLoop();

  // idle auto bump (visual only) — naikkan target perlahan
  _generateUi.autoTimer = window.setInterval(() => {
    if (_generateUi.state !== 'LOADING') return;
    _setProgressTarget(Math.min(92, _generateUi.target + 1));
  }, 520);
}

function _completeGenerateProgress() {
  window.clearInterval(_generateUi.autoTimer);
  _setProgressTarget(100);

  return new Promise(resolve => {
    const doneTimer = window.setInterval(() => {
      if (_generateUi.progress >= 100) {
        window.clearInterval(doneTimer);
        resolve();
      }
    }, 40);
  });
}

function _showGenerateSuccess() {
  _clearGenerateTimers();
  _setGenerateProgress(100);
  _setGenerateState('SUCCESS');

  return new Promise(resolve => {
    _generateUi.hideTimer = window.setTimeout(() => {
      closeGenerateOverlay();
      resolve();
    }, 2400);
  });
}

function _showGenerateError(message) {
  _clearGenerateTimers();
  _generateUi.busy = false;
  _setGenerateButtons(false);
  _setGenerateState('ERROR');

  const errorMessage = document.getElementById('generateErrorMessage');
  if (errorMessage) errorMessage.textContent = message || 'Terjadi kesalahan saat membuat laporan.';
}

function _buildFetch(data, coverFile) {
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';
  if (data.buat_cover && coverFile) {
    const fd = new FormData();
    fd.append('data', JSON.stringify(data));
    fd.append('cover_image', coverFile);
    return { method: 'POST', headers: { 'X-CSRFToken': csrfToken }, body: fd };
  }
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify(data),
  };
}

function _download(res, nama, format = 'docx') {
  return res.blob().then(blob => {
    const url = URL.createObjectURL(blob);
    const safe = (nama || 'Siswa').replace(/\s+/g, '_').slice(0, 50);
    const filename = `Laporan_PKL_${safe}.${format}`;
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
}

function _getFormValue(id) {
  return document.getElementById(id)?.value?.trim() ?? '';
}

async function collectFormDataAsync() {
  const [pengesahan, isi_laporan] = await Promise.all([
    collectPengesahanAsync(),
    collectIsiLaporanAsync(true), // Sertakan base64 untuk generate langsung
  ]);

  const kata_pengantar = collectKataPengantar();

  const rujukan = [...document.querySelectorAll('.rujukan-item')]
    .map(item => ({ teks: item.querySelector('.input-rujukan')?.value?.trim() ?? '' }))
    .filter(r => r.teks);

  return {
    nama_lengkap: _getFormValue('namaLengkap'),
    nis_nim: _getFormValue('nisNim'),
    kelas_jurusan: _getFormValue('kelasJurusan'),
    nama_sekolah: _getFormValue('namaSekolah'),
    nama_instansi: _getFormValue('namaInstansi'),
    nama_pembimbing_lapangan: _getFormValue('namaPembimbingLapangan'),
    nama_pembimbing_sekolah: _getFormValue('namaPembimbingSekolah'),
    kota_ttd: _getFormValue('kotaTtd'),
    tanggal_mulai: _getFormValue('tanggalMulai'),
    tanggal_selesai: _getFormValue('tanggalSelesai'),
    tahun_ajaran: _getFormValue('tahunAjaran') || '',
    motto: _getFormValue('motto') || '',
    buat_cover: document.getElementById('switchCover')?.checked ?? false,
    buat_daftar_isi: document.getElementById('switchDaftarIsi')?.checked ?? false,
    buat_tanda_tangan: document.getElementById('switchTandaTangan')?.checked ?? false,
    pengesahan,
    kata_pengantar,
    isi_laporan,
    rujukan,
  };
}

/**
 * Internal generate function used by retry/entry points.
 */
export async function generateDocumentInternal(isiLaporanOverride = null, format = 'docx') {
  if (_generateUi.busy) return;

  const requestedFormat = (format === 'pdf') ? 'pdf' : 'docx';
  _generateUi.lastRequest = { isiLaporanOverride, format: requestedFormat };

  _beginGenerateLoading();
  _setLoading(true);

  try {
    _setProgressTarget(8);
    const data = await collectFormDataAsync();
    _setProgressTarget(20);

    if (isiLaporanOverride) {
      data.isi_laporan = isiLaporanOverride;
    }

    const coverFile = window._cover?.getCoverFile?.() ?? null;
    const opts = _buildFetch(data, coverFile);

    _setProgressTarget(30);
    const res = await fetch(`/generate/${requestedFormat}`, opts);

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        msg = j.error ?? msg;
      } catch {}
      throw new Error(msg);
    }

    _setProgressTarget(76);
    await _download(res, data.nama_lengkap, requestedFormat);

    _setProgressTarget(data.buat_cover && coverFile ? 88 : 84);
    await _completeGenerateProgress();
    await _showGenerateSuccess();

    showToast(`🎉 Laporan ${requestedFormat.toUpperCase()} berhasil dibuat!`, 'success');
  } catch (err) {
    _showGenerateError(err?.message || 'Terjadi kesalahan saat membuat laporan.');
    showToast(`❌ Gagal: ${err?.message || 'Terjadi kesalahan saat membuat laporan.'}`, 'danger');
    console.error('[generate]', err);
  } finally {
    _setLoading(false);
  }
}

// Expose to window agar bisa dipanggil main.js & retry button
export async function generateLaporan() {
  if (window.generateLaporan && typeof window.generateLaporan === 'function') {
    return await window.generateLaporan();
  }
  return generateDocumentInternal();
}

export function openDownloadModal() {
  const modalEl = document.getElementById('modalDownloadFormat');
  if (!modalEl || !window.bootstrap?.Modal) {
    return generateDocumentInternal(null, 'docx');
  }
  window.bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

export async function downloadGenerated(format = 'docx') {
  const modalEl = document.getElementById('modalDownloadFormat');
  if (modalEl && window.bootstrap?.Modal) {
    window.bootstrap.Modal.getOrCreateInstance(modalEl).hide();
  }
  return generateDocumentInternal(null, format);
}

function closeGenerateOverlay() {
  console.debug('[generate-ui] close overlay');
  _clearGenerateTimers();
  _generateUi.busy = false;
  _generateUi.progress = 0;
  _generateUi.target = 0;

  _setGenerateButtons(false);
  _setGenerateState('IDLE');
  _setGenerateProgress(0);
  _setGenerateOverlayVisible(false);

  // remove optional finishing class if exists
  document.getElementById('generateLoadingPanel')?.classList.remove('is-finishing');
}

export async function showLivePreview() {
  const modalEl = document.getElementById('modalLivePreview');
  if (!modalEl) {
    return showToast('Preview modal tidak tersedia', 'danger');
  }

  const body = document.getElementById('livePreviewBody');
  if (!body) return;

  body.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-primary" role="status"></div><p class="mt-2 text-muted">Memuat preview...</p></div>';

  const modal = window.bootstrap?.Modal.getOrCreateInstance(modalEl);
  modal?.show();

  try {
    const data = await collectFormDataAsync();
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';

    const res = await fetch('/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
      body: JSON.stringify(data),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = await res.json();
    body.innerHTML = json.html || '<p class="text-muted">Preview tidak tersedia</p>';
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">Gagal memuat preview: ${err.message}</div>`;
  }
}

export function retryGenerateDocument() {
  const last = _generateUi.lastRequest || {};
  return generateDocumentInternal(last.isiLaporanOverride ?? null, last.format ?? 'docx');
}

window._generateLaporanInternal = generateDocumentInternal;

Object.assign(window, {
  openDownloadModal,
  downloadGenerated,
  closeGenerateOverlay,
  retryGenerateDocument,
  showLivePreview,

  generateLaporan: (format = null) => {
    const fmt = (format === 'pdf') ? 'pdf' : 'docx';
    return generateDocumentInternal(null, fmt);
  },
});