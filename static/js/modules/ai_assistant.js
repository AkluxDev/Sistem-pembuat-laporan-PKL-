'use strict';

import { isKnowledgeEnabled, getKnowledgeText } from './ai_knowledge.js';

const DEFAULT_MODEL = 'google/gemini-2.0-flash-001';
const OR_MODELS_URL = 'https://openrouter.ai/api/v1/models';

let _lastAiResult = '';

// Model group listing for mode enforcement
const _FREE_MODEL_IDS = new Set([
    'google/gemini-2.0-flash-001',
    'deepseek/deepseek-r1:free',
    'deepseek/deepseek-chat-v3-0324:free',
    'meta-llama/llama-4-maverick:free',
    'mistralai/mistral-small-3.1-24b-instruct:free',
    'qwen/qwen3-235b-a22b:free',
]);

/** Returns true if modelId is in the free (non-agent) group */
function _isFreeModel(modelId) {
    if (!modelId || modelId === 'auto') return false;
    return _FREE_MODEL_IDS.has(modelId) || modelId.includes(':free');
}

/** Returns true if modelId is in the paid (agent-capable) group */
function _isPaidModel(modelId) {
    if (!modelId || modelId === 'auto') return false;
    return !_isFreeModel(modelId);
}

/**
 * Clean AI output text so it's perfectly formatted for copy-paste
 * - Normalizes paragraph breaks (exactly 1 blank line between blocks)
 * - Trims every line
 * - Ensures sentences end with punctuation
 * - Removes excessive whitespace
 */
function _cleanCopyText(text, actionType) {
    // 1. Split into lines, trim each
    let lines = text.split('\n').map(l => l.trim());

    // 2. Collapse repeated blank lines — max 1 empty line between blocks
    const cleaned = [];
    let prevBlank = false;
    for (const line of lines) {
        const isEmpty = line === '';
        if (isEmpty && prevBlank) continue;
        cleaned.push(line);
        prevBlank = isEmpty;
    }

    // 3. Ensure sentences end with punctuation (for prose lines only)
    const processed = cleaned.map(line => {
        if (line === '') return '';
        // Don't touch table rows, list items, headings, caption labels
        const isTable = /^[|]/.test(line);
        const isList  = /^[-*\d+.]\s/.test(line);
        const isHeading = /^#+\s/.test(line);
        const isLabel = /^(Caption|Deskripsi|Keterangan):/i.test(line);
        if (isTable || isList || isHeading || isLabel) return line;

        // If line ends with letter/word char (no punctuation), add period
        const last = line[line.length - 1];
        if (last && /[a-zA-Z0-9\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF\u4E00-\u9FFF]/.test(last)) {
            return line + '.';
        }
        return line;
    });

    // 4. Smart paragraph reconstruction:
    //    - Merge consecutive non-empty prose lines (wrapped lines) into paragraphs
    //    - Preserve explicit blank lines as paragraph breaks
    //    - Keep tables/lists/headings as-is
    const finalLines = [];
    let buffer = [];

    for (let i = 0; i < processed.length; i++) {
        const line = processed[i];
        const isEmpty = line === '';
        const isSpecial = /^[|]/.test(line) || /^[-*\d+.]\s/.test(line) || /^#+\s/.test(line) || /^(Caption|Deskripsi|Keterangan):/i.test(line);

        if (isEmpty) {
            // Flush buffer as paragraph
            if (buffer.length) {
                finalLines.push(buffer.join(' '));
                buffer = [];
            }
            finalLines.push(''); // preserve paragraph break
        } else if (isSpecial) {
            // Flush buffer first
            if (buffer.length) {
                finalLines.push(buffer.join(' '));
                buffer = [];
            }
            finalLines.push(line);
        } else {
            // Prose line - add to buffer (will be merged)
            buffer.push(line);
        }
    }
    if (buffer.length) finalLines.push(buffer.join(' '));

    // 5. Final join - exactly \n\n between paragraphs, \n within special blocks
    let joined = finalLines.join('\n');
    // Normalize: max 2 consecutive newlines
    joined = joined.replace(/\n{3,}/g, '\n\n');
    return joined;
}

/** Apply mode radio based on selected model */
function _applyModelMode() {
    const modelSel = document.getElementById('openRouterModel');
    const autoRadio = document.getElementById('aiModeAuto');
    const copyRadio = document.getElementById('aiModeCopy');
    if (!modelSel || !autoRadio || !copyRadio) return;
    const model = modelSel.value;
    if (_isFreeModel(model)) {
        copyRadio.checked = true;
    } else if (_isPaidModel(model)) {
        autoRadio.checked = true;
    }
}

export function initAiAssistant() {
    const savedKey   = localStorage.getItem('openRouterApiKey');
    const savedModel = localStorage.getItem('openRouterModel') || DEFAULT_MODEL;

    const keyInput = document.getElementById('openRouterApiKey');
    if (keyInput && savedKey) keyInput.value = savedKey;

    _populateModelSelect(savedModel);

    // Auto-switch mode radio when model selection changes
    const modelSel = document.getElementById('openRouterModel');
    if (modelSel) {
        modelSel.addEventListener('change', _applyModelMode);
    }

    window.saveAiSettings        = saveAiSettings;
    window._openAiModalInternal  = openAiModal;
    window.generateAiContent     = generateAiContent;
    window.copyAiResult          = copyAiResult;
    window.openTemplateModal     = openTemplateModal;
    window.insertTemplate        = insertTemplate;
    window.loadOpenRouterModels  = loadOpenRouterModels;
    window.reviewWithAI          = reviewWithAI;
    window.expandWithAI          = expandWithAI;
    window.insertAiResultToEditor = insertAiResultToEditor;
}

async function _populateModelSelect(selectedValue) {
    const sel = document.getElementById('openRouterModel');
    if (!sel) return;

    const STATIC_MODELS = [
        { group: 'auto', id: 'auto',                                          name: '⚡ Auto — Pilih model terbaik tersedia' },
        { group: 'free', id: 'google/gemini-2.0-flash-001',                   name: 'Gemini 2.0 Flash — [Gratis]' },
        { group: 'free', id: 'deepseek/deepseek-r1:free',                     name: 'DeepSeek R1 — [Gratis]' },
        { group: 'free', id: 'deepseek/deepseek-chat-v3-0324:free',           name: 'DeepSeek V3 — [Gratis]' },
        { group: 'free', id: 'meta-llama/llama-4-maverick:free',              name: 'Llama 4 Maverick — [Gratis]' },
        { group: 'free', id: 'mistralai/mistral-small-3.1-24b-instruct:free', name: 'Mistral Small 3.1 — [Gratis]' },
        { group: 'free', id: 'qwen/qwen3-235b-a22b:free',                    name: 'Qwen3 235B — [Gratis]' },
        { group: 'paid', id: 'google/gemini-2.5-pro',                         name: 'Gemini 2.5 Pro — [Berbayar]' },
        { group: 'paid', id: 'anthropic/claude-3.5-sonnet',                   name: 'Claude 3.5 Sonnet — [Berbayar]' },
        { group: 'paid', id: 'openai/gpt-4o',                                 name: 'GPT-4o — [Berbayar]' },
    ];

    sel.innerHTML = '';
    const groups = { auto: '⚡ Otomatis', free: '🆓 Gratis (Stabil)', paid: '💰 Berbayar' };
    const optgroups = {};

    for (const [key, label] of Object.entries(groups)) {
        const og = document.createElement('optgroup');
        og.label = label;
        optgroups[key] = og;
        sel.appendChild(og);
    }

    STATIC_MODELS.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.name;
        optgroups[m.group].appendChild(opt);
    });

    sel.value = selectedValue || DEFAULT_MODEL;
}

export async function loadOpenRouterModels() {
    const apiKey = localStorage.getItem('openRouterApiKey');
    const sel    = document.getElementById('openRouterModel');
    const btn    = document.getElementById('btnLoadModels');
    if (!sel) return;

    if (!apiKey) {
        alert('Simpan API Key dulu sebelum memuat model dari OpenRouter.');
        return;
    }

    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Memuat...'; }

    try {
        const res  = await fetch(OR_MODELS_URL, {
            headers: { 'Authorization': `Bearer ${apiKey}` }
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        const allModels = (data.data || [])
            .filter(m => m.id && m.name)
            .sort((a, b) => a.name.localeCompare(b.name));

        const freeModels = allModels.filter(m =>
            m.id.includes(':free') ||
            (m.pricing && parseFloat(m.pricing.prompt || '1') === 0)
        );
        const paidModels = allModels.filter(m =>
            !m.id.includes(':free') &&
            !(m.pricing && parseFloat(m.pricing.prompt || '1') === 0)
        );

        const currentVal = sel.value;
        sel.innerHTML = '';

        const autoOg = document.createElement('optgroup');
        autoOg.label = '⚡ Otomatis';
        const autoOpt = document.createElement('option');
        autoOpt.value = 'auto';
        autoOpt.textContent = '⚡ Auto — Pilih otomatis model terbaik tersedia';
        autoOg.appendChild(autoOpt);
        sel.appendChild(autoOg);

        if (freeModels.length > 0) {
            const og = document.createElement('optgroup');
            og.label = `🆓 Gratis (${freeModels.length} model dari OpenRouter)`;
            freeModels.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m.id;
                opt.textContent = `${m.name} — [Gratis]`;
                og.appendChild(opt);
            });
            sel.appendChild(og);
        }

        if (paidModels.length > 0) {
            const og = document.createElement('optgroup');
            og.label = `💰 Berbayar (${paidModels.length} model)`;
            paidModels.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m.id;
                opt.textContent = `${m.name} — [Berbayar]`;
                og.appendChild(opt);
            });
            sel.appendChild(og);
        }

        if (currentVal) sel.value = currentVal;
        if (!sel.value && freeModels.length > 0) sel.value = freeModels[0].id;

        // Re-apply mode radio after dynamic model load
        _applyModelMode();

        const total = freeModels.length + paidModels.length;
        if (btn) btn.innerHTML = `<i class="bi bi-check-circle me-1"></i> ${total} model dimuat`;

    } catch (err) {
        console.error('[loadOpenRouterModels]', err);
        if (btn) btn.innerHTML = '<i class="bi bi-exclamation-triangle me-1"></i> Gagal';
        alert(`Gagal memuat model: ${err.message}`);
    } finally {
        if (btn) { setTimeout(() => { if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-arrow-clockwise me-1"></i> Muat dari OpenRouter'; } }, 3000); }
    }
}

function saveAiSettings() {
    const key   = (document.getElementById('openRouterApiKey')?.value || '').trim();
    const model = document.getElementById('openRouterModel')?.value || DEFAULT_MODEL;

    if (!key) {
        alert('API Key tidak boleh kosong. Dapatkan di https://openrouter.ai/keys');
        return;
    }

    localStorage.setItem('openRouterApiKey', key);
    localStorage.setItem('openRouterModel',  model);

    const warn = document.getElementById('aiWarningAlert');
    if (warn) warn.style.display = 'none';

    const modalEl = document.getElementById('modalAiSettings');
    if (modalEl) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
    }

    alert('✅ Pengaturan AI berhasil disimpan!');
}

function openAiModal() {
    const savedKey = localStorage.getItem('openRouterApiKey');
    const warn     = document.getElementById('aiWarningAlert');
    if (warn) warn.style.display = savedKey ? 'none' : 'block';

    const prompt    = document.getElementById('aiPrompt');
    const resultBox = document.getElementById('aiResultBox');
    const resultTxt = document.getElementById('aiResultText');
    const btnCopy   = document.getElementById('btnAiCopy');
    const btnInsert = document.getElementById('btnAiInsert');
    const copyStatus = document.getElementById('aiCopyStatus');

    if (prompt)     prompt.value           = '';
    if (resultBox)  resultBox.style.display = 'none';
    if (resultTxt)  resultTxt.textContent   = '';
    if (btnCopy)    btnCopy.style.display   = 'none';
    if (btnInsert)  btnInsert.style.display  = 'none';
    if (copyStatus) copyStatus.textContent  = '';
    _lastAiResult = '';

    // Populate target BAB/subbab dropdown
    _populateTargetDropdown();

    const modal = new bootstrap.Modal(document.getElementById('modalAiAssistant'));
    modal.show();
}

function _populateTargetDropdown() {
    const sel = document.getElementById('aiTargetBab');
    const docState = window.__getDocState?.();
    if (!sel || !docState) return;

    const prev = sel.value;
    sel.innerHTML = '<option value="">— Otomatis (BAB/subbab aktif) —</option>';

    for (const bab of (docState.tree || [])) {
        const og = document.createElement('optgroup');
        og.label = bab.title || 'BAB (tanpa judul)';
        const babOpt = document.createElement('option');
        babOpt.value = bab.id;
        babOpt.textContent = `📚 ${bab.title || 'BAB (tanpa judul)'}`;
        og.appendChild(babOpt);

        for (const sub of (bab.children || [])) {
            const subOpt = document.createElement('option');
            subOpt.value = sub.id;
            subOpt.textContent = `  📄 ${sub.title || 'Sub-bab'}`;
            og.appendChild(subOpt);
        }

        sel.appendChild(og);
    }
    if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
}

async function generateAiContent() {
    const apiKey = localStorage.getItem('openRouterApiKey');
    if (!apiKey) {
        alert('Silakan simpan API Key OpenRouter terlebih dahulu di tombol "AI Setup".');
        return;
    }

    let model = localStorage.getItem('openRouterModel') || DEFAULT_MODEL;
    const actionType = document.getElementById('aiActionType')?.value || 'paragraf';
    const promptText = (document.getElementById('aiPrompt')?.value || '').trim();
    let outputMode = document.querySelector('input[name="aiOutputMode"]:checked')?.value || 'copy';

    if (!promptText) {
        alert('Silakan tuliskan topik atau instruksi yang ingin dibuat.');
        return;
    }

    if (model === 'auto') model = await _resolveAutoModel(apiKey);

    // ====== Mode enforcement based on model group ======
    let modeWarning = null;
    if (_isFreeModel(model) && outputMode === 'auto') {
        outputMode = 'copy';
        const copyRadio = document.getElementById('aiModeCopy');
        if (copyRadio) copyRadio.checked = true;
        modeWarning = 'Model gratis tidak mendukung mode Otomatis. Beralih ke Salin Teks.';
    } else if (_isPaidModel(model) && outputMode === 'copy') {
        // Optional: suggest auto mode
    }

    const btnGen     = document.getElementById('btnAiGenerate');
    const spinner    = document.getElementById('aiSpinner');
    const icon       = document.getElementById('aiIcon');
    const resultBox  = document.getElementById('aiResultBox');
    const resultText = document.getElementById('aiResultText');
    const btnCopy    = document.getElementById('btnAiCopy');
    const btnInsert  = document.getElementById('btnAiInsert');
    const copyStatus = document.getElementById('aiCopyStatus');

    if (btnGen)  btnGen.disabled = true;
    if (spinner) spinner.classList.remove('d-none');
    if (icon)    icon.classList.add('d-none');
    if (resultBox) resultBox.style.display = 'none';

    try {
        // Gather context from existing report content
        const context = _gatherReportContext();

        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type':  'application/json',
                'HTTP-Referer':  window.location.origin,
                'X-Title':       'Sistem Laporan PKL',
            },
            body: JSON.stringify({
                model:       model,
                messages:    [
                    { role: 'system', content: _buildSystemPrompt(actionType, context, outputMode) },
                    { role: 'user',   content: promptText },
                ],
                temperature: outputMode === 'copy' ? 0.6 : 0.7,
                top_p:       outputMode === 'copy' ? 0.95 : 0.92,
                max_tokens:  outputMode === 'copy' ? 3072 : 2048,
            }),
        });

        if (!response.ok) {
            let errMsg = `HTTP ${response.status}`;
            try { const e = await response.json(); errMsg = e?.error?.message || errMsg; } catch (_) {}
            throw new Error(errMsg);
        }

        const data = await response.json();
        let aiText = data?.choices?.[0]?.message?.content || '';

        aiText = aiText.replace(/<think>[\s\S]*?<\/think>\s*/gi, '').trim();

        if (!aiText) throw new Error('AI tidak menghasilkan teks. Coba prompt yang lebih spesifik.');

        // Clean text for copy mode (premium formatting); keep raw for auto mode
        if (outputMode === 'copy') {
            aiText = _cleanCopyText(aiText, actionType);
        }

        _lastAiResult = aiText;

        if (resultText) resultText.textContent = aiText;
        if (resultBox)  resultBox.style.display = 'block';

        // Show mode enforcement warning if applicable
        if (modeWarning) _showToast(modeWarning, 'warning');

        if (outputMode === 'auto') {
            // Auto-insert mode: langsung insert ke editor
            const targetId = document.getElementById('aiTargetBab')?.value || '';
            _autoInsertToEditor(actionType, aiText, targetId);
            if (btnCopy)    btnCopy.style.display   = 'none';
            if (btnInsert)  btnInsert.style.display  = 'none';
            if (copyStatus) copyStatus.textContent  = '✓ Berhasil di-insert!';
            _showToast(`✅ ${actionType === 'bab' ? 'BAB' : actionType === 'subbab' ? 'Sub-bab' : actionType === 'list' ? 'List' : actionType === 'gambar' ? 'Gambar' : actionType === 'table' ? 'Tabel' : 'Paragraf'} berhasil ditambahkan.`, 'success');
        } else {
            // Copy mode: tampilkan hasil + tombol copy/insert
            if (btnCopy)    btnCopy.style.display   = 'inline-flex';
            if (btnInsert)  btnInsert.style.display  = 'inline-flex';
            if (copyStatus) copyStatus.textContent  = '';
        }

    } catch (error) {
        console.error('[ai_assistant] error:', error);
        if (resultText) resultText.textContent = `❌ Gagal: ${error.message}`;
        if (resultBox)  resultBox.style.display = 'block';
        _lastAiResult = '';
    } finally {
        if (btnGen)  btnGen.disabled = false;
        if (spinner) spinner.classList.add('d-none');
        if (icon)    icon.classList.remove('d-none');
    }
}

async function copyAiResult() {
    if (!_lastAiResult) return;
    try {
        await navigator.clipboard.writeText(_lastAiResult);
        const s = document.getElementById('aiCopyStatus');
        if (s) {
            s.textContent = '✓ Tersalin!';
            setTimeout(() => { s.textContent = ''; }, 2500);
        }
    } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = _lastAiResult;
        ta.style.position = 'fixed';
        ta.style.opacity  = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        const s = document.getElementById('aiCopyStatus');
        if (s) {
            s.textContent = '✓ Tersalin!';
            setTimeout(() => { s.textContent = ''; }, 2500);
        }
    }
}

/**
 * Gather ALL context from the existing report for accurate AI suggestions
 */
function _gatherReportContext() {
    const docState = window.__getDocState?.();
    const context = {};

    // Get ALL form fields (step 1 identitas)
    const fieldMap = {
        nama_lengkap: 'namaLengkap',
        nis_nim: 'nisNim',
        kelas_jurusan: 'kelasJurusan',
        nama_sekolah: 'namaSekolah',
        nama_instansi: 'namaInstansi',
        nama_pembimbing_lapangan: 'namaPembimbingLapangan',
        nama_pembimbing_sekolah: 'namaPembimbingSekolah',
        tanggal_mulai: 'tanggalMulai',
        tanggal_selesai: 'tanggalSelesai',
    };
    context.identitas = {};
    for (const [key, id] of Object.entries(fieldMap)) {
        context.identitas[key] = document.getElementById(id)?.value?.trim() || '';
    }

    // Get existing BAB structure
    if (docState?.tree) {
        context.bab_structure = docState.tree.map(bab => ({
            title: bab.title,
            subbab_count: (bab.children || []).length,
            subbabs: (bab.children || []).map(s => ({
                title: s.title,
                has_content: (s.children || []).length > 0,
                content_types: [...new Set((s.children || []).map(c => c.type))]
            }))
        }));
    }

    return context;
}

/**
 * Build a context-aware system prompt
 * outputMode: 'copy' = Salin Teks (premium-quality, ready-to-copy)
 *             'auto' = Otomatis (concise, structured for quickAdd parser)
 */
function _buildSystemPrompt(actionType, context = {}, outputMode = 'copy') {
    const identitas = context.identitas || {};
    const namaSiswa = identitas.nama_lengkap || 'siswa';
    const namaSekolah = identitas.nama_sekolah || 'sekolah';
    const namaInstansi = identitas.nama_instansi || 'instansi';
    const kelasJurusan = identitas.kelas_jurusan || 'jurusan';
    const pembimbingLapangan = identitas.nama_pembimbing_lapangan || '';
    const pembimbingSekolah = identitas.nama_pembimbing_sekolah || '';
    const tglMulai = identitas.tanggal_mulai || '';
    const tglSelesai = identitas.tanggal_selesai || '';

    const existingBabInfo = (context.bab_structure || []).map(b =>
        `${b.title} (${b.subbab_count} sub-bab)`
    ).join(', ');

    // Extract jurusan pokok (misal: "XII TKJ B" → "TKJ")
    const jurusanPokok = (kelasJurusan.match(/[A-Z]{2,}(?:\s*[A-Z]+)*/) || [kelasJurusan])[0];

    // ====== Common context preamble (same for both modes) ======
    let base = `Kamu adalah asisten penulisan laporan PKL (Praktik Kerja Lapangan) yang profesional.

⚠️ PERINGATAN: SEMUA konten yang kamu buat HARUS berdasarkan DATA KONTEKS di bawah ini. JANGAN PERNAH membuat asumsi atau konten yang tidak sesuai dengan data berikut:

IDENTITAS SISWA:
- Nama: ${namaSiswa}
- Sekolah: ${namaSekolah}
- Jurusan/Kelas: ${kelasJurusan}
- Instansi PKL: ${namaInstansi}
- Pembimbing Lapangan: ${pembimbingLapangan || '(tidak diisi)'}
- Pembimbing Sekolah: ${pembimbingSekolah || '(tidak diisi)'}
- Tanggal PKL: ${tglMulai || '(tidak diisi)'} s.d. ${tglSelesai || '(tidak diisi)'}
${existingBabInfo ? '- BAB yang sudah ada: ' + existingBabInfo : '- Belum ada BAB yang ditulis'}

ATURAN KONTEKS:
1. Konten HARUS sesuai jurusan "${kelasJurusan}" (${jurusanPokok}) dan instansi "${namaInstansi}"
2. CONTOH SALAH: Jika jurusan TKJ, jangan tulis tentang "produksi cetak" atau "mesin industri" — tulis tentang jaringan, komputer, IT
3. CONTOH SALAH: Jika instansi "Percetakan", jangan tulis tentang "jaringan" — sesuaikan dengan bidang percetakan
4. Gunakan istilah teknis yang sesuai jurusan ${kelasJurusan}
5. Gunakan sudut pandang orang pertama ("saya" atau "penulis")
6. PENTING: Cek KEMBALI sebelum output. Pastikan konten sesuai dengan "${namaInstansi}" dan jurusan "${kelasJurusan}".`;

    // Append knowledge base if available
    if (isKnowledgeEnabled()) {
        const knowledge = getKnowledgeText();
        if (knowledge) {
            const truncated = knowledge.length > 8000 ? knowledge.slice(0, 8000) + '\n...(teks dipotong)' : knowledge;
            base += `\n\nREFERENSI TAMBAHAN (dari file yang diupload):\n${truncated}\n\nGunakan referensi di atas jika relevan untuk menambah akurasi konten. Jangan memaksakan jika tidak relevan.`;
        }
    }

    // ====== MODE-SPECIFIC INSTRUCTIONS ======
    if (outputMode === 'copy') {
        // === SALIN TEKS MODE: premium-quality, complete, ready-to-copy ===
        base += `\n\nKUALITAS PREMIUM — Bayangkan ini adalah tulisan lulusan S1 yang sedang magang di perusahaan ternama.
Tidak ada kata "maaf", "sekiranya", atau basa-basi. Langsung ke inti dengan percaya diri.

PEDOMAN PENULISAN:
- Bahasa Indonesia formal-akademik yang mengalir alami, tidak kaku seperti terjemahan
- Setiap paragraf 5-7 kalimat dengan ide yang matang dan development yang utuh
- Gunakan variasi panjang kalimat: kalimat kompleks untuk menjelaskan, kalimat pendek untuk menekankan
- Sisipkan istilah teknis yang relevan dengan ${kelasJurusan} secara alami, tidak dipaksakan
- Gunakan kata penghubung variatif (Oleh karena itu, Selain itu, Berdasarkan hal tersebut, Sejalan dengan itu, Pada praktiknya)
- Tidak ada satu pun kata klise seperti "Dapat disimpulkan bahwa", "Sebagaimana kita ketahui", "Perlu diketahui bahwa"
- Tone: percaya diri, kompeten, seperti penulis yang menguasai bidangnya`;

        if (actionType === 'paragraf') {
            base += `\n\nTUGAS — PARAGRAF PREMIUM:
Buat SATU paragraf ekspositori yang padat, berbobot, dan profesional (5-7 kalimat).
Output HANYA isi paragraf — tanpa judul, tanpa pengantar, tanpa penutup.
Paragraf harus berdiri sendiri sebagai bacaan yang utuh dan informatif.
Gunakan sudut pandang orang pertama secara alami.
Contoh gaya (bukan template):
"Saya memulai kegiatan PKL dengan mempelajari infrastruktur jaringan yang digunakan oleh ${namaInstansi}. Perusahaan ini menerapkan arsitektur client-server dengan sistem operasi Linux Ubuntu Server pada sisi backend. Selama minggu pertama, saya mendokumentasikan topologi jaringan yang terdiri dari ..."

Jangan meniru contoh di atas persis. Buat yang original sesuai konteks.`;
        } else if (actionType === 'subbab') {
            base += `\n\nTUGAS — SUB-BAB PREMIUM:
Buat SATU sub-bab lengkap dengan:
1. Judul sub-bab (tanpa simbol markdown, cukup teks biasa di baris pertama)
2. 3-4 paragraf isi yang mendalam, informatif, dan mengalir

Setiap paragraf membahas satu aspek spesifik. Antara paragraf ada transisi yang halus.
Gunakan data konkret, pengalaman nyata, dan observasi detail — seolah-olah benar-benar menjalani PKL di ${namaInstansi}.
Total panjang: 400-600 kata.`;
        } else if (actionType === 'bab') {
            base += `\n\nTUGAS — BAB LENGKAP PREMIUM:
Buat konten SATU BAB lengkap dengan 3-4 sub-bab. Format:
[Di baris pertama, tulis judul sub-bab 1]
[2-3 paragraf isi sub-bab 1]
[kosong]
[Judul sub-bab 2]
[2-3 paragraf isi sub-bab 2]
[kosong]
[Judul sub-bab 3]
[2-3 paragraf isi sub-bab 3]

Setiap sub-bab membahas aspek berbeda namun saling terhubung.
Gaya penulisan: naratif-akademik, seolah benar-benar pengalaman PKL di ${namaInstansi}.
Total: 800-1200 kata.`;
        } else if (actionType === 'list') {
            base += `\n\nTUGAS — LIST PREMIUM:
Buat daftar poin informatif dengan format:
- Setiap poin berupa 1-2 kalimat LENGKAP (bukan fragment)
- 4-6 poin yang substansial
- Gunakan sudut pandang orang pertama
- Contoh gaya: "- Saya mengidentifikasi tiga jenis topologi yang digunakan di ${namaInstansi}, yaitu star, mesh, dan hybrid."
Langsung output list, tanpa pengantar atau penutup.`;
        } else if (actionType === 'gambar') {
            base += `\n\nTUGAS — DESKRIPSI GAMBAR:
Output format:
Caption: [judul caption sesuai format Indonesia: Gambar X.Y Nama Gambar]
Deskripsi: [deskripsi singkat tentang gambar yang perlu dilampirkan, maks 2 kalimat]
Keterangan: [penjelasan tambahan jika diperlukan]`;
        } else if (actionType === 'table') {
            base += `\n\nTUGAS — TABEL INFORMATIF:
Buat tabel dalam format markdown:
| Header 1 | Header 2 | Header 3 |
|----------|----------|----------|
| Data     | Data     | Data     |
Beri 5-7 baris data yang relevan dengan konteks PKL di ${namaInstansi}.
Langsung output tabel, tanpa pengantar.`;
        }

    } else {
        // === OTOMATIS MODE (auto-insert via quickAdd): concise, parseable ===
        base += `\n\nPEDOMAN:
- Bahasa Indonesia formal, 3-5 kalimat per paragraf
- Jangan gunakan frasa pembuka seperti "Tentu," "Berikut adalah," "Saya akan"
- Langsung ke konten yang diminta
- Hasilkan teks yang seolah ditulis siswa SMK sendiri — natural, tidak berlebihan`;

        if (actionType === 'paragraf') {
            base += '\n\nTUGAS: Buat SATU paragraf (3-5 kalimat). Output hanya isi paragraf, tanpa judul. Gunakan sudut pandang orang pertama.';
        } else if (actionType === 'subbab') {
            base += '\n\nTUGAS: Baris pertama = judul sub-bab (tanpa #). Baris berikutnya = 2-3 paragraf isi. Gunakan sudut pandang orang pertama.';
        } else if (actionType === 'bab') {
            base += '\n\nTUGAS: Format:\n## Judul Sub-bab 1\n[2-3 paragraf]\n## Judul Sub-bab 2\n[2-3 paragraf]';
        } else if (actionType === 'list') {
            base += '\n\nTUGAS: Format markdown:\n- Poin pertama\n- Poin kedua\n(4-6 poin, sudut pandang orang pertama)';
        } else if (actionType === 'gambar') {
            base += '\n\nTUGAS: Output:\nCaption: [judul caption]\nDeskripsi: [deskripsi]';
        } else if (actionType === 'table') {
            base += '\n\nTUGAS: Format markdown:\n| Header | Header |\n|--------|--------|\n| Data   | Data   |\n(4-6 baris data)';
        }
    }

    return base;
}

function openTemplateModal() {
    _updateTemplateStatus();
    const modal = new bootstrap.Modal(document.getElementById('modalQuickTemplate'));
    modal.show();
}

function _updateTemplateStatus() {
    const docState = window.__getDocState?.();
    if (!docState) return;

    const BAB_TITLES = {
        bab1: ['PENDAHULUAN', 'BAB I', 'BAB 1'],
        bab2: ['GAMBARAN UMUM', 'BAB II', 'BAB 2', 'PROFIL'],
        bab3: ['PELAKSANAAN', 'BAB III', 'BAB 3'],
        bab4: ['PENUTUP', 'BAB IV', 'BAB 4'],
    };

    for (const [key, keywords] of Object.entries(BAB_TITLES)) {
        const card   = document.querySelector(`[data-template="${key}"]`);
        const badge  = document.querySelector(`[data-template-badge="${key}"]`);
        if (!card) continue;

        const exists = docState.tree.some(bab =>
            keywords.some(kw => (bab.title || '').toUpperCase().includes(kw))
        );

        if (badge) {
            badge.textContent  = exists ? '✓ Sudah Ada' : '';
            badge.style.display = exists ? 'inline' : 'none';
        }
        card.classList.toggle('border-opacity-25', exists);
        card.classList.toggle('opacity-75', exists);
    }
}

export function insertTemplate(templateType) {
    if (typeof window.quickAdd !== 'function') {
        console.warn('[ai_assistant] window.quickAdd tidak tersedia');
        return;
    }

    const docState = window.__getDocState?.();

    const BAB_KEYWORDS = {
        bab1: ['PENDAHULUAN', 'BAB I', 'BAB 1'],
        bab2: ['GAMBARAN UMUM', 'BAB II', 'BAB 2', 'PROFIL'],
        bab3: ['PELAKSANAAN', 'BAB III', 'BAB 3'],
        bab4: ['PENUTUP', 'BAB IV', 'BAB 4'],
    };

    const keywords   = BAB_KEYWORDS[templateType] || [];
    let existingBab  = null;

    if (docState) {
        existingBab = docState.tree.find(bab =>
            keywords.some(kw => (bab.title || '').toUpperCase().includes(kw))
        );
    }

    if (existingBab) {
        window.selectNode?.(existingBab.id);
        _appendMissingSubbabs(existingBab, templateType);

        const modalEl = document.getElementById('modalQuickTemplate');
        if (modalEl) { const m = bootstrap.Modal.getInstance(modalEl); if (m) m.hide(); }

        _showToast(`BAB sudah ada — melanjutkan ke BAB yang ada dan menambahkan sub-bab yang belum ada.`, 'info');
        return;
    }

    // Build context-aware templates based on form data
    const identitas = _gatherReportContext().identitas || {};
    const namaInstansi = identitas.nama_instansi || '[nama instansi]';
    const namaSekolah = identitas.nama_sekolah || '[nama sekolah]';
    const namaSiswa = identitas.nama_lengkap || '[nama siswa]';
    const durasi = '[durasi]';
    const tglMulai = document.getElementById('tanggalMulai')?.value || '[tanggal mulai]';
    const tglSelesai = document.getElementById('tanggalSelesai')?.value || '[tanggal selesai]';

    const TEMPLATES = {
        bab1: {
            bab: 'PENDAHULUAN',
            subs: [
                {
                    judul: '1.1 Latar Belakang',
                    teks: `Praktik Kerja Lapangan (PKL) merupakan salah satu program wajib yang harus dilaksanakan oleh peserta didik sebagai bagian dari kurikulum pendidikan vokasi di ${namaSekolah}. Program ini bertujuan untuk memberikan pengalaman kerja nyata kepada peserta didik sesuai dengan kompetensi yang telah dipelajari di sekolah, khususnya pada program keahlian yang saya tekuni. Sebagai siswa ${identitas.kelas_jurusan || 'SMK'}, PKL menjadi kesempatan berharga untuk menerapkan teori yang diperoleh di bangku sekolah ke dalam praktik langsung di dunia industri.`
                },
                {
                    judul: '1.2 Tujuan Praktik Kerja Lapangan',
                    teks: `Tujuan dilaksanakannya Praktik Kerja Lapangan di ${namaInstansi} adalah: (1) Meningkatkan kompetensi peserta didik sesuai program keahlian; (2) Memberikan pengalaman kerja langsung di dunia industri atau dunia usaha; (3) Menumbuhkan sikap profesional, disiplin, dan tanggung jawab dalam bekerja; serta (4) Menjalin hubungan kerjasama yang baik antara ${namaSekolah} dengan ${namaInstansi}.`
                },
                {
                    judul: '1.3 Manfaat Praktik Kerja Lapangan',
                    teks: `Pelaksanaan PKL di ${namaInstansi} memberikan banyak manfaat. Bagi peserta didik, kegiatan ini memberikan pengalaman kerja nyata dan pengembangan kompetensi yang tidak bisa didapatkan di bangku sekolah. Bagi ${namaSekolah}, terjalinnya kerjasama yang baik dengan dunia usaha dan industri menjadi nilai tambah dalam pengembangan kurikulum. Sedangkan bagi ${namaInstansi}, kehadiran peserta PKL dapat membantu kegiatan operasional sehari-hari.`
                },
                {
                    judul: '1.4 Waktu dan Tempat Pelaksanaan',
                    teks: `Praktik Kerja Lapangan ini dilaksanakan di ${namaInstansi} yang beralamat di [alamat lengkap instansi]. Kegiatan PKL berlangsung selama ${durasi} bulan, terhitung mulai tanggal ${tglMulai} sampai dengan ${tglSelesai}. Selama pelaksanaan PKL, saya ditempatkan di [bagian/divisi] yang sesuai dengan kompetensi jurusan ${identitas.kelas_jurusan || 'saya'}.`
                },
            ],
        },
        bab2: {
            bab: 'GAMBARAN UMUM INSTANSI',
            subs: [
                {
                    judul: '2.1 Sejarah Singkat Instansi',
                    teks: `${namaInstansi} merupakan [jenis instansi/perusahaan] yang bergerak di bidang [bidang usaha]. ${namaInstansi} didirikan pada tahun [tahun] oleh [pendiri] dengan visi untuk [tujuan pendirian]. Sejak berdiri hingga saat ini, ${namaInstansi} terus berkembang menjadi salah satu [instansi/perusahaan] terpercaya di bidangnya.`
                },
                {
                    judul: '2.2 Visi dan Misi Instansi',
                    teks: `Visi dari ${namaInstansi} adalah:\n"[isi visi instansi]"\n\nUntuk mewujudkan visi tersebut, ${namaInstansi} memiliki beberapa misi, antara lain:\n1. [Misi pertama]\n2. [Misi kedua]\n3. [Misi ketiga]`
                },
                {
                    judul: '2.3 Struktur Organisasi',
                    teks: `Struktur organisasi ${namaInstansi} dipimpin oleh [jabatan pimpinan tertinggi] yang membawahi beberapa divisi atau bidang kerja. Setiap divisi memiliki tugas dan fungsi yang berbeda namun saling bersinergi untuk mencapai tujuan organisasi. Struktur organisasi yang jelas memungkinkan setiap karyawan memahami posisi dan tanggung jawabnya masing-masing.`
                },
                {
                    judul: '2.4 Bidang Usaha/Layanan',
                    teks: `${namaInstansi} bergerak di bidang [bidang usaha]. Layanan utama yang diberikan meliputi [daftar layanan utama] yang ditujukan kepada [target pengguna layanan]. Dalam menjalankan kegiatan operasionalnya, ${namaInstansi} menerapkan standar kualitas yang ketat untuk memastikan kepuasan pelanggan.`
                },
            ],
        },
        bab3: {
            bab: 'PELAKSANAAN KEGIATAN PRAKTIK KERJA LAPANGAN',
            subs: [
                {
                    judul: '3.1 Deskripsi Kegiatan PKL',
                    teks: `Selama melaksanakan Praktik Kerja Lapangan di ${namaInstansi}, saya ditempatkan pada divisi/bagian [nama divisi]. Kegiatan yang dilaksanakan meliputi berbagai tugas yang berkaitan dengan bidang [bidang keahlian] sesuai dengan kompetensi jurusan ${identitas.kelas_jurusan || 'saya'}. Setiap hari, saya mendapat bimbingan dari pembimbing lapangan yang membantu saya memahami alur kerja di ${namaInstansi}.`
                },
                {
                    judul: '3.2 Hasil Kegiatan PKL',
                    teks: `Selama ${durasi} bulan melaksanakan PKL di ${namaInstansi}, saya berhasil menyelesaikan beberapa tugas dan pekerjaan. Hasil kegiatan tersebut antara lain: (1) [Kegiatan/tugas pertama beserta hasilnya]; (2) [Kegiatan/tugas kedua beserta hasilnya]; (3) [Kegiatan/tugas ketiga beserta hasilnya]. Semua tugas dilaksanakan dengan bimbingan dari pembimbing lapangan dan hasilnya mendapat evaluasi yang baik.`
                },
                {
                    judul: '3.3 Kendala yang Dihadapi',
                    teks: `Dalam melaksanakan kegiatan PKL di ${namaInstansi}, terdapat beberapa kendala yang saya hadapi. Kendala tersebut antara lain: (1) [Kendala pertama dan penjelasannya]; (2) [Kendala kedua dan penjelasannya]. Namun demikian, kendala-kendala tersebut justru menjadi pembelajaran berharga selama menjalani PKL.`
                },
                {
                    judul: '3.4 Cara Mengatasi Kendala',
                    teks: `Untuk mengatasi berbagai kendala yang muncul selama PKL di ${namaInstansi}, saya mengambil beberapa langkah strategis. Pertama, [cara mengatasi kendala pertama]. Kedua, [cara mengatasi kendala kedua]. Selain itu, saya juga aktif berkonsultasi dengan pembimbing lapangan dan rekan kerja di ${namaInstansi} untuk mendapatkan solusi terbaik.`
                },
            ],
        },
        bab4: {
            bab: 'PENUTUP',
            subs: [
                {
                    judul: '4.1 Kesimpulan',
                    teks: `Berdasarkan kegiatan Praktik Kerja Lapangan yang telah dilaksanakan di ${namaInstansi} selama ${durasi} bulan, dapat disimpulkan bahwa program PKL memberikan dampak positif bagi pengembangan kompetensi dan kesiapan kerja peserta didik. Selama PKL, saya berhasil menerapkan ilmu yang dipelajari di ${namaSekolah} pada situasi kerja nyata di ${namaInstansi}. Pengalaman ini sangat berharga dan tidak bisa diperoleh hanya dari pembelajaran di kelas.`
                },
                {
                    judul: '4.2 Saran',
                    teks: `A. Saran untuk ${namaSekolah}: Diharapkan sekolah dapat terus menjalin kerjasama yang baik dengan ${namaInstansi} dan berbagai instansi/perusahaan lainnya untuk memberikan kesempatan PKL yang berkualitas bagi peserta didik.\n\nB. Saran untuk ${namaInstansi}: Diharapkan instansi dapat terus memberikan bimbingan dan arahan yang baik kepada peserta didik yang melaksanakan PKL, sehingga tujuan program PKL dapat tercapai secara optimal.\n\nC. Saran untuk peserta didik: Manfaatkan kesempatan PKL sebaik mungkin untuk belajar dan mengembangkan diri. Jangan ragu untuk bertanya dan meminta bimbingan.`
                },
            ],
        },
    };

    const tmpl = TEMPLATES[templateType];
    if (!tmpl) return;

    window.quickAdd('bab', { title: tmpl.bab });

    setTimeout(() => {
        tmpl.subs.forEach((sub, i) => {
            setTimeout(() => {
                window.quickAdd('subbab', { title: sub.judul });
                if (sub.teks) {
                    setTimeout(() => {
                        window.quickAdd('paragraf', { text: sub.teks, teks: sub.teks });
                    }, 30);
                }
            }, i * 80);
        });
    }, 60);

    const modalEl = document.getElementById('modalQuickTemplate');
    if (modalEl) { const m = bootstrap.Modal.getInstance(modalEl); if (m) m.hide(); }

    _showToast(`Template ${tmpl.bab} berhasil ditambahkan!`, 'success');
}

function _appendMissingSubbabs(existingBab, templateType) {
    const SUBS_MAP = {
        bab1: ['1.1 Latar Belakang', '1.2 Tujuan', '1.3 Manfaat', '1.4 Waktu dan Tempat'],
        bab2: ['2.1 Sejarah', '2.2 Visi dan Misi', '2.3 Struktur Organisasi', '2.4 Bidang Usaha'],
        bab3: ['3.1 Deskripsi Kegiatan', '3.2 Hasil Kegiatan', '3.3 Kendala', '3.4 Cara Mengatasi'],
        bab4: ['4.1 Kesimpulan', '4.2 Saran'],
    };

    const needed   = SUBS_MAP[templateType] || [];
    const existing = (existingBab.children || []).map(s => (s.title || '').toLowerCase());

    const missing  = needed.filter(s =>
        !existing.some(e => e.includes(s.toLowerCase().split(' ')[1] || s))
    );

    if (missing.length === 0) {
        _showToast('Semua sub-bab sudah lengkap di BAB ini.', 'info');
        return;
    }

    missing.forEach((sub, i) => {
        setTimeout(() => {
            window.quickAdd('subbab', { title: sub });
        }, i * 60);
    });

    _showToast(`Menambahkan ${missing.length} sub-bab yang belum ada.`, 'success');
}

// ── REVIEW / PROOFREAD FEATURE ──────────────────────────────
/**
 * Review selected text or current node content for improvements,
 * grammar issues, and suggestions.
 */
async function reviewWithAI() {
    const apiKey = localStorage.getItem('openRouterApiKey');
    if (!apiKey) {
        alert('Silakan setup API Key AI terlebih dahulu.');
        return;
    }

    const activeNode = window.__getActiveNode?.();
    if (!activeNode) {
        alert('Pilih paragraf atau teks yang ingin direview terlebih dahulu.');
        return;
    }

    const textToReview = activeNode.text || activeNode.teks || '';
    if (!textToReview || textToReview.length < 20) {
        alert('Teks terlalu pendek untuk direview. Tulis minimal beberapa kalimat.');
        return;
    }

    let model = localStorage.getItem('openRouterModel') || DEFAULT_MODEL;
    if (model === 'auto') model = await _resolveAutoModel(apiKey);

    const prompt    = document.getElementById('aiPrompt');
    const btnGen     = document.getElementById('btnAiGenerate');
    const spinner    = document.getElementById('aiSpinner');
    const resultBox  = document.getElementById('aiResultBox');
    const resultText = document.getElementById('aiResultText');
    const modal = new bootstrap.Modal(document.getElementById('modalAiAssistant'));
    modal.show();

    if (btnGen) btnGen.disabled = true;
    if (spinner) spinner.classList.remove('d-none');
    if (resultBox) resultBox.style.display = 'none';

    try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type':  'application/json',
                'HTTP-Referer':  window.location.origin,
                'X-Title':       'Sistem Laporan PKL',
            },
            body: JSON.stringify({
                model: model,
                messages: [
                    {
                        role: 'system',
                        content: `Kamu adalah asisten review laporan PKL yang membantu siswa. 
Tugasmu adalah mereview teks laporan yang ditulis siswa dan memberikan saran perbaikan.

REVIEW FORMAT (gunakan format ini):
[Bagian yang perlu diperbaiki]
→ Saran perbaikan: [saran]

FOKUS REVIEW PADA:
1. Ejaan dan tanda baca (PUEBI)
2. Penggunaan kata yang kurang tepat
3. Struktur kalimat yang tidak efektif
4. Konsistensi sudut pandang
5. Saran pengembangan ide

Gunakan bahasa yang ramah dan membangun. Akhiri dengan ringkasan perbaikan.`
                    },
                    {
                        role: 'user',
                        content: `Tolong review teks laporan PKL berikut:\n\n${textToReview}`
                    },
                ],
                temperature: 0.3,
                max_tokens: 1024,
            }),
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();
        let aiText = data?.choices?.[0]?.message?.content || '';
        aiText = aiText.replace(/<think>[\s\S]*?<\/think>\s*/gi, '').trim();

        _lastAiResult = aiText;
        if (resultText) resultText.textContent = aiText;
        if (resultBox) resultBox.style.display = 'block';

    } catch (error) {
        console.error('[reviewWithAI] error:', error);
        if (resultText) resultText.textContent = `❌ Gagal review: ${error.message}`;
        if (resultBox) resultBox.style.display = 'block';
    } finally {
        if (btnGen) btnGen.disabled = false;
        if (spinner) spinner.classList.add('d-none');
    }
}

/**
 * Expand selected content with more detail and depth
 */
async function expandWithAI() {
    const apiKey = localStorage.getItem('openRouterApiKey');
    if (!apiKey) {
        alert('Silakan setup API Key AI terlebih dahulu.');
        return;
    }

    const activeNode = window.__getActiveNode?.();
    if (!activeNode) {
        alert('Pilih paragraf atau teks yang ingin dikembangkan terlebih dahulu.');
        return;
    }

    const textToExpand = activeNode.text || activeNode.teks || '';
    if (!textToExpand || textToExpand.length < 10) {
        alert('Teks terlalu pendek. Tulis minimal beberapa kalimat terlebih dahulu.');
        return;
    }

    let model = localStorage.getItem('openRouterModel') || DEFAULT_MODEL;
    if (model === 'auto') model = await _resolveAutoModel(apiKey);

    const spinner    = document.getElementById('aiSpinner');
    const resultBox  = document.getElementById('aiResultBox');
    const resultText = document.getElementById('aiResultText');
    const modal = new bootstrap.Modal(document.getElementById('modalAiAssistant'));
    modal.show();

    if (spinner) spinner.classList.remove('d-none');
    if (resultBox) resultBox.style.display = 'none';

    try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type':  'application/json',
                'HTTP-Referer':  window.location.origin,
                'X-Title':       'Sistem Laporan PKL',
            },
            body: JSON.stringify({
                model: model,
                messages: [
                    {
                        role: 'system',
                        content: `Kamu adalah asisten penulisan laporan PKL. Tugasmu adalah mengembangkan teks yang sudah ditulis siswa agar lebih lengkap, detail, dan informatif.

PANDUAN:
- Pertahankan gaya bahasa asli siswa
- Tambahkan detail dan penjelasan yang relevan
- Perbaiki struktur kalimat jika perlu
- Jangan mengubah makna atau informasi inti
- Gunakan bahasa Indonesia yang baik
- Output: teks yang sudah dikembangkan (Langsung teksnya, tanpa pengantar)`
                    },
                    {
                        role: 'user',
                        content: `Kembangkan teks laporan PKL berikut agar lebih detail dan informatif:\n\n${textToExpand}`
                    },
                ],
                temperature: 0.5,
                max_tokens: 1536,
            }),
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();
        let aiText = data?.choices?.[0]?.message?.content || '';
        aiText = aiText.replace(/<think>[\s\S]*?<\/think>\s*/gi, '').trim();

        _lastAiResult = aiText;
        if (resultText) resultText.textContent = aiText;
        if (resultBox) resultBox.style.display = 'block';

    } catch (error) {
        console.error('[expandWithAI] error:', error);
        if (resultText) resultText.textContent = `❌ Gagal: ${error.message}`;
        if (resultBox) resultBox.style.display = 'block';
    } finally {
        if (spinner) spinner.classList.add('d-none');
    }
}

// ── Auto-insert ──────────────────────────────────────────────
function _autoInsertToEditor(actionType, content, targetDropdownId) {
    if (typeof window.quickAdd !== 'function') {
        console.warn('[ai_assistant] window.quickAdd belum tersedia di window');
        return;
    }

    const docState   = window.__getDocState?.() || null;
    const activeNode = window.__getActiveNode?.() || null;
    if (docState && activeNode) docState.activeNode = activeNode;

    const _getTarget = () => {
        if (targetDropdownId && docState) {
            const found = _deepFind(docState.tree, targetDropdownId);
            if (found?.type === 'subbab') return found;
            if (found?.type === 'bab') {
                const activeSub = docState.activeNode?.type === 'subbab'
                    ? docState.activeNode
                    : found.children?.[0] || null;
                return activeSub;
            }
        }
        if (docState?.activeNode) {
            const an = docState.activeNode;
            if (an.type === 'subbab') return an;
            if (an.type !== 'bab') return _findParentSub(docState.tree, an.id);
        }
        return null;
    };

    if (actionType === 'paragraf') {
        const sub = _getTarget();
        if (!sub) {
            _showToast('Pilih subbab terlebih dahulu di editor, lalu generate ulang.', 'error');
            return;
        }
        window.selectNode(sub.id);
        window.quickAdd('paragraf', { text: content, teks: content });

    } else if (actionType === 'subbab') {
        const lines     = content.split('\n').filter(l => l.trim());
        const judulLine = lines[0]?.replace(/^#+\s*/, '').trim() || 'Sub-bab Baru';
        const isiLines  = lines.slice(1).join('\n').trim();

        const sub = _getTarget();
        if (sub) window.selectNode(sub.id);

        window.quickAdd('subbab', { title: judulLine });

        if (isiLines) {
            setTimeout(() => {
                window.quickAdd('paragraf', { text: isiLines, teks: isiLines });
            }, 60);
        }

    } else if (actionType === 'bab') {
        const sections = _parseBabContent(content);
        sections.forEach((sec, i) => {
            setTimeout(() => {
                window.quickAdd(i === 0 ? 'bab' : 'subbab', { title: sec.judul });
                if (sec.isi) {
                    setTimeout(() => {
                        window.quickAdd('paragraf', { text: sec.isi, teks: sec.isi });
                    }, 40);
                }
            }, i * 110);
        });

    } else if (actionType === 'list') {
        const sub = _getTarget();
        if (!sub) {
            _showToast('Pilih subbab terlebih dahulu.', 'error');
            return;
        }
        window.selectNode(sub.id);
        // Create a list node; extract items from markdown list
        const items = content.split('\n')
            .map(l => l.replace(/^[-*+]\s*/, '').trim())
            .filter(l => l.length > 0);
        window.quickAdd('list', { items: items.map(t => ({ text: t, teks: t })), style: '1.' });

    } else if (actionType === 'gambar') {
        const sub = _getTarget();
        if (!sub) {
            _showToast('Pilih subbab terlebih dahulu.', 'error');
            return;
        }
        window.selectNode(sub.id);
        // Parse caption from AI output
        const captionMatch = content.match(/Caption:\s*(.+)/i);
        const caption = captionMatch ? captionMatch[1].trim() : 'Gambar';
        window.quickAdd('gambar', { caption, imgId: null });
        _showToast(`🖼️ Node gambar dibuat dengan caption: "${caption}". Upload gambar secara manual.`, 'info');

    } else if (actionType === 'table') {
        const sub = _getTarget();
        if (!sub) {
            _showToast('Pilih subbab terlebih dahulu.', 'error');
            return;
        }
        window.selectNode(sub.id);
        // Parse markdown table
        const lines = content.split('\n').filter(l => l.trim() && !l.trim().match(/^[|\-:\s]+$/));
        window.quickAdd('table', { raw: lines.join('\n') });
    }
}

/** Insert last AI result into editor manually (copy mode) */
function insertAiResultToEditor() {
    if (!_lastAiResult) return;
    const actionType = document.getElementById('aiActionType')?.value || 'paragraf';
    const targetId = document.getElementById('aiTargetBab')?.value || '';
    _autoInsertToEditor(actionType, _lastAiResult, targetId);
    _showToast(`✅ ${actionType === 'bab' ? 'BAB' : actionType === 'subbab' ? 'Sub-bab' : actionType === 'list' ? 'List' : actionType === 'gambar' ? 'Gambar' : actionType === 'table' ? 'Tabel' : 'Paragraf'} berhasil ditambahkan.`, 'success');
}

function _deepFind(tree, id) {
    for (const bab of (tree || [])) {
        if (bab.id === id) return bab;
        for (const sub of (bab.children || [])) {
            if (sub.id === id) return sub;
            for (const item of (sub.children || [])) {
                if (item.id === id) return item;
            }
        }
    }
    return null;
}

function _findParentSub(tree, childId) {
    for (const bab of (tree || [])) {
        for (const sub of (bab.children || [])) {
            if (sub.id === childId) return sub;
            if ((sub.children || []).some(c => c.id === childId)) return sub;
        }
    }
    return null;
}

function _parseBabContent(content) {
    const lines    = content.split('\n');
    const sections = [];
    let current    = null;

    for (const line of lines) {
        const heading = line.match(/^#{1,3}\s+(.+)/);
        if (heading) {
            if (current) sections.push(current);
            current = { judul: heading[1].trim(), isi: '' };
        } else if (current) {
            current.isi += (current.isi ? '\n' : '') + line;
        } else {
            current = { judul: 'Konten AI', isi: line };
        }
    }
    if (current) sections.push(current);
    return sections.map(s => ({ ...s, isi: s.isi.trim() })).filter(s => s.judul || s.isi);
}

async function _resolveAutoModel(apiKey) {
    const PRIORITY = [
        'google/gemini-2.0-flash-001',
        'deepseek/deepseek-chat-v3-0324:free',
        'deepseek/deepseek-r1:free',
        'meta-llama/llama-4-maverick:free',
        'qwen/qwen3-235b-a22b:free',
        'mistralai/mistral-small-3.1-24b-instruct:free',
    ];

    try {
        const res = await fetch(OR_MODELS_URL, {
            headers: { 'Authorization': `Bearer ${apiKey}` }
        });
        if (!res.ok) return DEFAULT_MODEL;

        const data       = await res.json();
        const available  = new Set((data.data || []).map(m => m.id));

        for (const id of PRIORITY) {
            if (available.has(id)) {
                console.log(`[ai_assistant] Auto-selected model: ${id}`);
                return id;
            }
        }

        const firstFree = (data.data || []).find(m =>
            m.id.includes(':free') ||
            (m.pricing && parseFloat(m.pricing.prompt || '1') === 0)
        );
        return firstFree?.id || DEFAULT_MODEL;

    } catch (_) {
        return DEFAULT_MODEL;
    }
}

function _showToast(msg, type = 'info') {
    if (typeof window.showToast === 'function') {
        window.showToast(msg, type);
        return;
    }
    const t = document.createElement('div');
    t.style.cssText = `
        position:fixed; bottom:24px; right:24px; z-index:9999;
        padding:12px 20px; border-radius:8px; font-size:14px; max-width:320px;
        background:${type === 'success' ? '#198754' : type === 'error' ? '#dc3545' : '#0dcaf0'};
        color:#fff; box-shadow:0 4px 12px rgba(0,0,0,.2);
        animation: slideIn .3s ease;
    `;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
}
