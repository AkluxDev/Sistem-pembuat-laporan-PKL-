/**
 * image_persistence.js
 * ====================
 * Sistem persistence gambar untuk editor Isi Laporan.
 *
 * FILOSOFI:
 *   IndexedDB menyimpan File/Blob sementara — hilang saat refresh di banyak
 *   konteks (private browsing, browser tertentu, tab baru).
 *   Satu-satunya format yang survive refresh tanpa server adalah base64
 *   yang disimpan langsung di docState → localStorage.
 *
 *   Arsitektur baru:
 *     upload → baca sebagai base64 → simpan ke docState.node.imgData
 *              → ikut autosave ke localStorage → restore langsung dari state
 *
 *   imgId tetap ada untuk backward compat dengan IndexedDB lama,
 *   tapi imgData (base64) adalah sumber kebenaran utama.
 *
 * CARA INTEGRASI:
 *   1. Import / copy ke proyek sebagai module.
 *   2. Panggil initImagePersistence() satu kali saat app boot.
 *   3. Gunakan ImageStore.save() dan ImageStore.restore() di builder.
 *   4. Ikuti instruksi patch di bawah untuk 3 titik di builder.
 *
 * File: static/js/modules/image_persistence.js
 */

'use strict';

// ─── Konstanta ────────────────────────────────────────────────────────────────

const IMG_LS_PREFIX   = 'pkl_img_v2_';   // prefix di localStorage per gambar
const IMG_MAX_BYTES   = 4 * 1024 * 1024; // 4MB per gambar (base64 ~33% lebih besar dari file)
const IMG_MAX_DIM     = 1200;            // max lebar/tinggi sebelum di-resize (turun dari 1600)
const IMG_QUALITY     = 0.75;            // kualitas JPEG saat resize (turun dari 0.82)
const LS_QUOTA_WARN   = 3 * 1024 * 1024; // peringatan jika sisa < 3MB
const IMG_PLACEHOLDER = 'data:image/svg+xml;base64,' + btoa(`
  <svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200">
    <rect width="400" height="200" fill="#f1f5f9"/>
    <text x="200" y="90" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#94a3b8">
      Gambar tidak dapat dimuat
    </text>
    <text x="200" y="115" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#cbd5e1">
      Klik tombol Unggah Ulang di bawah
    </text>
  </svg>
`.trim());

// ─── ImageStore — persistent key-value untuk base64 gambar ───────────────────

export const ImageStore = {

  /**
   * Simpan File/Blob gambar ke SERVER.
   * Melakukan kompresi client-side sebelum upload.
   * Return hash SHA-256 yang dikembalikan server.
   */
  async save(imgId, file) {
    if (!file) throw new Error('File wajib ada');

    let uploadBlob = file;

    // Kompresi jika bukan GIF (GIF jangan dikompres canvas karena jadi diam)
    if (file.type !== 'image/gif') {
      try {
        const base64 = await _resizeAndEncode(file);
        const res = await fetch(base64);
        uploadBlob = await res.blob();
        console.log(`[ImageStore] Compressed: ${(file.size/1024).toFixed(1)}KB -> ${(uploadBlob.size/1024).toFixed(1)}KB`);
      } catch (e) {
        console.warn('[ImageStore] Gagal kompresi, upload file asli:', e);
      }
    }

    const formData = new FormData();
    formData.append('image', uploadBlob, file.name);

    const res = await fetch('/api/images/upload', {
      method: 'POST',
      body: formData,
      headers: {
        'X-CSRFToken': document.querySelector('meta[name="csrf-token"]')?.content 
                      || document.querySelector('[name="_csrf_token"]')?.value 
                      || ''
      }
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal upload ke server');

    // Simpan pemetaan imgId -> hash di localStorage agar survive refresh
    localStorage.setItem(IMG_LS_PREFIX + imgId, data.hash);
    
    return data.hash;
  },

  /**
   * Ambil URL gambar (server-side).
   */
  get(imgId) {
    if (!imgId) return null;
    const hash = localStorage.getItem(IMG_LS_PREFIX + imgId);
    if (!hash) return null;
    return `/api/images/${hash}`;
  },

  /**
   * Ambil URL langsung jika kita sudah punya hash.
   */
  getUrlByHash(hash) {
    return hash ? `/api/images/${hash}` : null;
  },

  remove(imgId) {
    if (!imgId) return;
    localStorage.removeItem(IMG_LS_PREFIX + imgId);
  },

  has(imgId) {
    return !!localStorage.getItem(IMG_LS_PREFIX + imgId);
  },

  listAll() {
    return Object.keys(localStorage)
      .filter(k => k.startsWith(IMG_LS_PREFIX))
      .map(k => k.slice(IMG_LS_PREFIX.length));
  },

  pruneOrphans(activeImgIds) {
    const all = this.listAll();
    const activeSet = new Set(activeImgIds);
    for (const id of all) {
      if (!activeSet.has(id)) {
        this.remove(id);
      }
    }
  },
};

// ─── Helper: resize gambar sebelum simpan ────────────────────────────────────

function _resizeAndEncode(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(url);

      let { width, height } = img;
      if (width > IMG_MAX_DIM || height > IMG_MAX_DIM) {
        const ratio = Math.min(IMG_MAX_DIM / width, IMG_MAX_DIM / height);
        width  = Math.round(width  * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width  = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      resolve(canvas.toDataURL('image/jpeg', IMG_QUALITY));
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal memuat gambar untuk resize'));
    };

    img.src = url;
  });
}

function _readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('FileReader gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

function _pruneOldImages() {
  // Hapus gambar paling lama (FIFO berdasarkan key alphabetical)
  const keys = Object.keys(localStorage)
    .filter(k => k.startsWith(IMG_LS_PREFIX))
    .sort();
  // Hapus 25% terlama
  const toRemove = keys.slice(0, Math.max(1, Math.floor(keys.length * 0.25)));
  for (const k of toRemove) localStorage.removeItem(k);
}

function _checkStorageQuota() {
  try {
    // Estimate remaining space by measuring what we can write
    const testKey = '_space_test_';
    localStorage.setItem(testKey, 'x'.repeat(1024 * 100)); // write 100KB
    const usedAfter = new Blob([localStorage.getItem(testKey)]).size;
    localStorage.removeItem(testKey);

    // Rough estimate: total available is typically 5-10MB
    // We can't query exact quota, but we can check if we're close by
    // measuring all pkl_img_v2_ keys total size
    let totalSize = 0;
    const imgKeys = Object.keys(localStorage).filter(k => k.startsWith(IMG_LS_PREFIX));
    for (const key of imgKeys) {
      const val = localStorage.getItem(key);
      if (val) totalSize += val.length * 2; // approximate (UTF-16)
    }
    // Add draft size
    const draft = localStorage.getItem('draft_laporan_full');
    if (draft) totalSize += draft.length * 2;
    
    // Typical limit is 5-10MB. If we're over 4MB used, warn.
    const MB_USED = totalSize / 1024 / 1024;
    if (MB_USED > 3.5) {
      return { ok: false, usedMB: Math.round(MB_USED * 10) / 10, message: `Penyimpanan hampir penuh (${Math.round(MB_USED * 10) / 10}MB terpakai). Hapus gambar yang tidak dipakai.` };
    }
    return { ok: true, usedMB: Math.round(MB_USED * 10) / 10 };
  } catch (_) {
    return { ok: true, usedMB: 0 };
  }
}

// ─── Patch functions yang menggantikan handler gambar di builder ──────────────
//
// CARA PAKAI:
//   Di isi_laporan_builder.js, ganti handler upload gambar yang lama
//   dengan fungsi-fungsi ini.

/**
 * Handler upload gambar untuk node GAMBAR utama (bukan list item).
 * Menggantikan event listener `.edit-image` di _bindEditorEvents().
 *
 * PATCH POINT 1 di _bindEditorEvents():
 *
 * LAMA:
 *   imgInp.addEventListener('change', async () => {
 *     const file = imgInp.files[0];
 *     if (!file) return;
 *     const id = `img_${Date.now()}`;
 *     await saveImage(id, file);          // ← hanya ke IndexedDB
 *     node.imgId = id;
 *     _renderEditorImage(node);
 *     renderSidebar();
 *   });
 *   if (node.imgId) _renderEditorImage(node);
 *
 * BARU:
 *   imgInp.addEventListener('change', async () => {
 *     await handleGambarUpload(imgInp.files[0], node, _renderEditorImage, renderSidebar);
 *   });
 *   restoreGambarPreview(node);  // ← restore dari base64, bukan IndexedDB
 *
 * @param {File} file
 * @param {Object} node — docState node bertipe TYPE.GAMBAR
 * @param {Function} renderImageFn — fungsi _renderEditorImage
 * @param {Function} renderSidebarFn — fungsi renderSidebar
 */
export async function handleGambarUpload(file, node, renderImageFn, renderSidebarFn) {
  if (!file) return;

  const maxOriginalMB = 10;
  if (file.size > maxOriginalMB * 1024 * 1024) {
    alert(`Ukuran gambar maksimal ${maxOriginalMB}MB. Gambar ini ${(file.size / 1024 / 1024).toFixed(1)}MB.`);
    return;
  }

  // ID unik transien untuk UI
  const imgId = `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  try {
    // Tampilkan loading state jika ada logic-nya di builder
    // (di sini kita hanya update state)

    // Simpan ke SERVER, dapatkan HASH (save() sudah melakukan kompresi)
    const imgHash = await ImageStore.save(imgId, file);

    // Update state node
    node.imgId   = imgId;
    node.imgHash = imgHash;         
    node.imgData = '';               // KOSONGKAN base64 agar DB tidak bengkak
    node.imgMeta = {
      name:   file.name,
      type:   file.type,
      size:   file.size,
      width:  0,
      height: 0,
      uploaded_at: new Date().toISOString()
    };

    const serverUrl = ImageStore.getUrlByHash(imgHash);

    // Dapatkan dimensi untuk disimpan di meta (untuk aspec ratio di DOCX)
    _getImageDimensions(serverUrl).then(dims => {
      if (node.imgMeta) {
        node.imgMeta.width  = dims.width;
        node.imgMeta.height = dims.height;
      }
    });

    // Render preview via server URL
    _injectImagePreview(node.id, serverUrl);
    renderSidebarFn?.();

  } catch (err) {
    console.error('[handleGambarUpload]', err);
    alert(`Gagal menyimpan gambar: ${err.message}`);
  }
}

/**
 * Restore preview gambar dari state (imgData) — dipanggil setelah render HTML.
 * Tidak perlu IndexedDB. Tidak async.
 *
 * PATCH POINT 2 di _bindEditorEvents():
 *   Ganti:   if (node.imgId) _renderEditorImage(node);
 *   Dengan:  restoreGambarPreview(node);
 *
 * @param {Object} node
 */
export function restoreGambarPreview(node) {
  if (!node || node.type !== 'gambar') return;

  // Node baru yang belum punya gambar
  if (!node.imgId && !node.imgHash && !node.imgData) return;

  // Prioritas: 1. imgHash (server), 2. imgId (local cache), 3. imgData (legacy base64)
  const serverUrl = node.imgHash ? ImageStore.getUrlByHash(node.imgHash) : null;
  const localUrl  = ImageStore.get(node.imgId);
  const finalUrl  = serverUrl || localUrl || node.imgData;

  if (!finalUrl) {
    _showImageErrorState(node.id);
    return;
  }

  _injectImagePreview(node.id, finalUrl);
}

/**
 * Handler upload gambar di dalam LIST ITEM.
 * Menggantikan window.handleListItemImg().
 *
 * PATCH POINT 3 — ganti window.handleListItemImg:
 *
 * LAMA:
 *   window.handleListItemImg = async (listId, itemId, event) => {
 *     const file = event.target.files[0];
 *     if (!file) return;
 *     const item = findNode(itemId);
 *     const id = `img_li_${Date.now()}`;
 *     await saveImage(id, file);   // ← hanya IndexedDB
 *     item.imgId = id;
 *     renderEditor();
 *   };
 *
 * BARU:
 *   window.handleListItemImg = async (listId, itemId, event) => {
 *     await handleListItemImageUpload(listId, itemId, event.target.files[0], findNode, renderEditor);
 *   };
 *
 * @param {string} listId
 * @param {string} itemId
 * @param {File} file
 * @param {Function} findNodeFn
 * @param {Function} renderEditorFn
 */
export async function handleListItemImageUpload(listId, itemId, file, findNodeFn, renderEditorFn) {
  if (!file) return;

  const item = findNodeFn(itemId);
  if (!item) return;

  const imgId = `img_li_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  try {
    const imgHash = await ImageStore.save(imgId, file);
    const serverUrl = ImageStore.getUrlByHash(imgHash);

    item.imgId   = imgId;
    item.imgHash = imgHash;
    item.imgData = ''; // KOSONGKAN base64
    item.imgMeta = { name: file.name, type: file.type, size: file.size };

    // Inject preview langsung
    _injectListItemImagePreview(itemId, serverUrl);

  } catch (err) {
    console.error('[handleListItemImageUpload]', err);
    alert(`Gagal menyimpan gambar: ${err.message}`);
  }
}

/**
 * Restore semua preview gambar di list items setelah renderEditor().
 * Dipanggil sekali setelah HTML di-render, scan semua .list-item-img-preview.
 *
 * PATCH POINT 4 — tambahkan di akhir _bindEditorEvents() untuk LIST:
 *   restoreAllListItemImages(node.items);
 *
 * @param {Array} items — node.items dari list
 */
export function restoreAllListItemImages(items) {
  const restore = (arr) => {
    for (const item of (arr || [])) {
      if (item.imgId || item.imgHash || item.imgData) {
        const serverUrl = item.imgHash ? ImageStore.getUrlByHash(item.imgHash) : null;
        const localUrl  = ImageStore.get(item.imgId);
        const finalUrl  = serverUrl || localUrl || item.imgData;

        if (finalUrl) {
          _injectListItemImagePreview(item.id, finalUrl);
        } else {
          const el = document.querySelector(`.list-item-img-preview[data-item-id="${item.id}"]`);
          if (el) el.alt = 'Gambar tidak tersedia';
        }
      }
      if (item.children?.length) restore(item.children);
    }
  };
  restore(items);
}

// ─── DOM helpers ──────────────────────────────────────────────────────────────

function _injectImagePreview(nodeId, base64) {
  const zone = document.querySelector(`.image-preview-zone[data-node-id="${nodeId}"]`);
  if (!zone) return;

  // Bersihkan SELURUH konten zone (placeholder, error state, img lama) — Fix Bug D
  zone.innerHTML = '';

  const img = document.createElement('img');
  img.className = 'img-fluid rounded preview-img';
  img.dataset.id = nodeId;
  img.style.maxWidth = '100%';
  img.style.maxHeight = '300px';
  img.style.objectFit = 'contain';
  img.src = base64;
  zone.appendChild(img);
}

function _injectListItemImagePreview(itemId, base64) {
  // Container selalu ada di DOM (mungkin tersembunyi saat kosong)
  const container = document.querySelector(`.list-item-block[data-item-id="${itemId}"] .list-item-img-container`);

  let img = document.querySelector(`.list-item-img-preview[data-item-id="${itemId}"]`);

  if (!img && container) {
    // Buat elemen img baru di dalam container
    img = document.createElement('img');
    img.className = 'list-item-img-preview';
    img.dataset.itemId = itemId;
    img.style.maxHeight = '120px';
    img.style.borderRadius = '8px';
    img.style.border = '1px solid #e2e8f0';
    img.style.display = 'block';
    container.innerHTML = ''; // bersihkan konten lama jika ada
    container.appendChild(img);
  }

  if (img) {
    img.src = base64;
    img.style.display = 'block';
  }

  // Tampilkan container (dari display:none menjadi visible)
  if (container) {
    container.style.display = 'block';
  }
}

function _showImageErrorState(nodeId) {
  const zone = document.querySelector(`.image-preview-zone[data-node-id="${nodeId}"]`) || document.querySelector('.image-preview-zone');
  if (!zone) return;

  zone.innerHTML = `
    <div class="img-error-state text-center p-4">
      <i class="bi bi-exclamation-triangle text-warning" style="font-size:2rem"></i>
      <p class="mt-2 mb-1 small fw-bold text-muted">Gambar tidak dapat dimuat</p>
      <p class="small text-muted mb-3">File mungkin sudah dihapus atau penyimpanan penuh.</p>
      <label class="btn btn-sm btn-outline-primary">
        <i class="bi bi-upload me-1"></i>Unggah Ulang
        <input type="file" accept="image/*" class="d-none"
               onchange="window._handleImageReupload('${nodeId}', this)">
      </label>
    </div>
  `;
}

// Handler reupload dari error state
window._handleImageReupload = async (nodeId, input) => {
  const file = input.files[0];
  if (!file) return;
  // Cari node di docState — exposed via window.__getDocState
  const tree = window.__getDocState?.()?.tree;
  if (!tree) return;
  const node = _findInTree(tree, nodeId);
  if (!node) return;
  await handleGambarUpload(file, node, null, null);
};

function _findInTree(nodes, id) {
  for (const n of (nodes || [])) {
    if (n.id === id) return n;
    const found = _findInTree(n.children || n.items, id);
    if (found) return found;
  }
  return null;
}

function _getImageDimensions(base64) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload  = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = base64;
  });
}

// ─── Serializer patch ─────────────────────────────────────────────────────────
//
// collectIsiLaporanAsync() di builder harus menyertakan imgData.
// Ini adalah versi patcher yang bisa dipanggil SEBELUM collectIsiLaporanAsync lama.

/**
 * Pastikan semua node gambar di tree memiliki imgData yang up-to-date
 * dari localStorage sebelum serialisasi.
 *
 * CARA PAKAI:
 *   Di collectIsiLaporanAsync(), tambahkan di baris pertama:
 *     hydrateImageData(docState.tree);
 *
 * @param {Array} nodes
 */
/**
 * Pastikan semua node gambar di tree memiliki referensi yang benar.
 * Jika node punya imgHash, imgData harus kosong.
 *
 * @param {Array} nodes
 */
export function hydrateImageData(nodes) {
  const walk = (arr) => {
    for (const node of (arr || [])) {
      if (node.type === 'gambar') {
        // Jika ada hash, kita pakai hash. Jangan biarkan imgData mengotori state.
        if (node.imgHash) {
          node.imgData = '';
        } else if (node.imgId && !node.imgData) {
          // Backward compat: ambil dari localStorage cache jika ada
          const stored = ImageStore.get(node.imgId);
          if (stored && !stored.startsWith('/api/images/')) {
            node.imgData = stored;
          }
        }
      }

      if (node.type === 'list') {
        _hydrateListItems(node.items);
      }

      if (node.children) walk(node.children);
    }
  };

  const _hydrateListItems = (items) => {
    for (const item of (items || [])) {
      if (item.imgHash) {
        item.imgData = '';
      } else if (item.imgId && !item.imgData) {
        const stored = ImageStore.get(item.imgId);
        if (stored && !stored.startsWith('/api/images/')) {
          item.imgData = stored;
        }
      }
      if (item.children) _hydrateListItems(item.children);
    }
  };

  walk(nodes);
}

/**
 * Migrasi gambar LEGACY (base64) ke server-side hash storage.
 * Mencari node yang punya imgData (base64) tapi belum punya imgHash.
 */
export async function migrateLegacyImages(nodes, renderSidebarFn) {
  let migratedCount = 0;

  const walk = async (arr) => {
    for (const node of (arr || [])) {
      // Cek node gambar
      if ((node.type === 'gambar' || node.imgId) && node.imgData && node.imgData.startsWith('data:image') && !node.imgHash) {
        try {
          console.log(`[Migrate] Migrating legacy image ${node.imgId || node.id}...`);
          const res = await fetch('/api/images/migrate-base64', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRFToken': document.querySelector('meta[name="csrf-token"]')?.content || ''
            },
            body: JSON.stringify({
              data: node.imgData,
              filename: node.imgMeta?.name || 'migrated_image.jpg',
              mimetype: node.imgMeta?.type || 'image/jpeg'
            })
          });
          const data = await res.json();
          if (res.ok && data.hash) {
            node.imgHash = data.hash;
            node.imgData = ''; // Bersihkan base64 setelah migrasi sukses
            migratedCount++;
            console.log(`[Migrate] Success: ${data.hash}`);
          }
        } catch (e) {
          console.error('[Migrate] Failed:', e);
        }
      }
      
      if (node.children) await walk(node.children);
      if (node.items) {
        for (const it of node.items) await walk([it]);
      }
    }
  };

  await walk(nodes);
  if (migratedCount > 0) {
    console.log(`[Migrate] Total migrated: ${migratedCount} images`);
    renderSidebarFn?.();
  }
}

// ─── Restore entry point ──────────────────────────────────────────────────────

/**
 * Dipanggil setelah __restoreIsiBuilderFromDraft() selesai meload docState.
 * Memastikan semua imgData di-hydrate dari localStorage sebelum render.
 *
 * CARA PAKAI:
 *   Di window.__restoreIsiBuilderFromDraft, tambahkan di akhir sebelum renderSidebar():
 *     hydrateImageData(docState.tree);
 *
 * Atau panggil initImagePersistence() sekali saat boot — ini akan auto-patch.
 */
export function initImagePersistence() {
  // Expose docState accessor untuk error recovery
  // (dipanggil dari window._handleImageReupload)
  // Ini harus di-wire oleh builder:
  //   window.__getDocState = () => docState;

  // Patch window.handleListItemImg global
  const originalHandleListItemImg = window.handleListItemImg;

  // Kita tidak override di sini karena perlu findNode dari builder.
  // Lihat PATCH POINT 3 di atas — patch dilakukan langsung di builder.

  console.log('[ImagePersistence] Initialized. Images survive via localStorage.');
}
