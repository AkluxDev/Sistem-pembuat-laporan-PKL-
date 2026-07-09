'use strict';

/**
 * AI Agent Sidebar (Nara) - Frontend Core Controller
 * Implements full interaction, state management, and mock logic.
 * Developed to perfection in terms of UI/UX while preserving original characteristics.
 */
export function initAiAgentSidebar() {
    // --------------------------------------------------
    // DOM Element References
    // --------------------------------------------------
    const wrapper = document.getElementById('aiAgentWrapper');
    const panel = document.getElementById('aiAgentPanel');
    const handle = document.getElementById('aiAgentHandle');
    const closeBtn = document.getElementById('aiAgentClose');
    const overlay = document.getElementById('aiAgentOverlay');
    const resetBtn = document.getElementById('aiAgentReset');
    const body = document.getElementById('aiAgentBody');
    const emptyState = document.getElementById('aiAgentEmptyState');
    const messagesContainer = document.getElementById('aiAgentMessages');
    const typingIndicator = document.getElementById('aiAgentTyping');
    const inputForm = document.getElementById('aiAgentForm');
    const inputField = document.getElementById('aiAgentInput');
    const sendBtn = document.getElementById('aiAgentSend');
    const statusText = document.getElementById('aiAgentStatusText');
    const statusDot = document.getElementById('aiAgentStatusDot');
    
    // Attachments & Uploads
    const attachBtn = document.getElementById('aiAgentAttachBtn');
    const attachMenu = document.getElementById('aiAgentAttachMenu');
    const btnUploadImage = document.getElementById('aiAgentBtnUploadImage');
    const btnUploadDoc = document.getElementById('aiAgentBtnUploadDoc');
    const inputImage = document.getElementById('aiAgentAttachImage');
    const inputDoc = document.getElementById('aiAgentAttachDoc');
    const previewBar = document.getElementById('aiAgentAttachmentPreviewBar');
    const dropZone = document.getElementById('aiAgentDropZone');
    const toastContainer = document.getElementById('naraToastContainer');
    const suggestionsContainer = document.getElementById('aiAgentSuggestions');

    // Advanced UI/UX Polish Elements
    const categoryTabsContainer = document.getElementById('naraCategoryTabs');
    const mentionsPopup = document.getElementById('naraMentionsPopup');
    const mentionsList = document.getElementById('naraMentionsList');
    const streamingControlBar = document.getElementById('naraStreamingControlBar');
    const stopGeneratingBtn = document.getElementById('aiAgentStopGenerating');
    const continueGeneratingBtn = document.getElementById('aiAgentContinueGenerating');
    const voiceBtn = document.getElementById('aiAgentVoiceBtn');
    const charCounter = document.getElementById('aiAgentCharCounter');
    const unreadBadge = document.getElementById('aiAgentUnreadBadge');

    if (!panel || !handle) {
        console.warn('AI Agent Sidebar: Required elements not found in DOM.');
        return;
    }

    // Centralized event listener registry to prevent memory leaks
    const _listeners = [];
    function registerEvent(target, event, callback) {
        if (!target) return;
        target.addEventListener(event, callback);
        _listeners.push({ target, event, callback });
    }

    // --------------------------------------------------
    // Application State Management
    // --------------------------------------------------
    const state = {
        isOpen: false,
        messages: [
            {
                id: 'msg-init-ai',
                sender: 'ai',
                text: 'Hai! Aku Nara ✨. Ceritakan kegiatan PKL kamu hari ini, dan aku akan bantu menyusunnya ke dalam laporanmu.',
                timestamp: formatTime(new Date()),
                status: 'delivered'
            }
        ],
        attachments: [], // { name, type, size, dataUrl, iconClass }
        status: 'Ready', // Ready, Thinking, Analyzing, Reading, Writing, Stopped, Offline, Reconnecting
        connection: navigator.onLine ? 'Online' : 'Offline',
        suggestionsCategory: 'umum', // 'umum', 'struktur', 'bahasa'
        streamIntervalId: null,
        isThinking: false,
        charLimit: 4000,
        // Advanced UX States
        unreadCount: 0,
        hasUnreadSeparator: false,
        isVoiceRecording: false,
        voiceTimeoutId: null,
        streamingState: {
            text: '',
            words: [],
            wordIndex: 0,
            id: null,
            isMarkdown: true,
            thinkingSteps: ''
        }
    };

    // --------------------------------------------------
    // Suggestion Categories Data
    // --------------------------------------------------
    const suggestionData = {
        umum: [
            { text: 'Buatkan kerangka Bab 1', icon: 'bi-magic' },
            { text: 'Rapikan tata bahasa saya', icon: 'bi-journal-text' },
            { text: 'Ide untuk kesimpulan', icon: 'bi-lightbulb' }
        ],
        struktur: [
            { text: 'Cara buat Batasan Masalah', icon: 'bi-bookmark-check' },
            { text: 'Kerangka Bab 2 Landasan Teori', icon: 'bi-book' },
            { text: 'Sistematika penulisan laporan', icon: 'bi-list-ol' }
        ],
        bahasa: [
            { text: 'Ubah kalimat informal jadi formal', icon: 'bi-translate' },
            { text: 'Periksa typo di laporan saya', icon: 'bi-spellcheck' },
            { text: 'Cara merujuk pustaka (APA Style)', icon: 'bi-quote' }
        ]
    };

    // --------------------------------------------------
    // Helper & Utility Functions
    // --------------------------------------------------
    function formatTime(date) {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function generateId() {
        return 'nara-msg-' + Math.random().toString(36).substr(2, 9);
    }

    // --------------------------------------------------
    // Toast Notification System
    // --------------------------------------------------
    function showToast(message, type = 'success') {
        if (!toastContainer) return;
        const toast = document.createElement('div');
        toast.className = `nara-toast ${type}`;
        
        let icon = 'bi-info-circle';
        if (type === 'success') icon = 'bi-check-circle';
        if (type === 'error') icon = 'bi-exclamation-triangle';
        if (type === 'warning') icon = 'bi-exclamation-circle';

        toast.innerHTML = `<i class="bi ${icon}"></i> <span>${message}</span>`;
        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.animation = 'slide-out-toast 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards';
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 3500);
    }

    // --------------------------------------------------
    // Simple Markdown to HTML Engine
    // --------------------------------------------------
    function renderMarkdown(text) {
        let html = text;

        // Escape original HTML to prevent XSS
        html = html
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        // Code Blocks with Copy button
        html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (match, lang, code) => {
            const cleanCode = code.trim();
            const copyId = 'copy-btn-' + Math.random().toString(36).substr(2, 9);
            return `
                <div class="position-relative my-2">
                    <pre><code class="language-${lang}">${cleanCode}</code></pre>
                    <button class="pre-copy-btn btn btn-sm" id="${copyId}">Copy</button>
                </div>
            `;
        });

        // Inline Code
        html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');

        // Bold
        html = html.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');

        // Italic
        html = html.replace(/\*([\s\S]+?)\*/g, '<em>$1</em>');

        // Blockquotes
        html = html.replace(/^&gt;\s+(.*)$/gm, '<blockquote>$1</blockquote>');

        // Tables
        html = html.replace(/(\|.*?\|)\n(\|[-|]*?\|)\n((?:\|.*?\|\n?)+)/g, (match, header, separator, bodyText) => {
            const headers = header.split('|').map(h => h.trim()).filter(Boolean);
            const rows = bodyText.trim().split('\n').map(row => row.split('|').map(cell => cell.trim()).filter(Boolean));
            
            let tableHtml = '<table class="table table-sm table-bordered mt-2">';
            tableHtml += '<thead><tr>' + headers.map(h => `<th>${h}</th>`).join('') + '</tr></thead>';
            tableHtml += '<tbody>';
            rows.forEach(row => {
                if (row.length > 0) {
                    tableHtml += '<tr>' + row.map(cell => `<td>${cell}</td>`).join('') + '</tr>';
                }
            });
            tableHtml += '</tbody></table>';
            return tableHtml;
        });

        // Unordered Lists
        html = html.replace(/^\s*-\s+(.*)$/gm, '<ul><li>$1</li></ul>');
        html = html.replace(/<\/ul>\s*<ul>/g, ''); // consolidate lists

        // Ordered Lists
        html = html.replace(/^\s*\d+\.\s+(.*)$/gm, '<ol><li>$1</li></ol>');
        html = html.replace(/<\/ol>\s*<ol>/g, ''); // consolidate lists

        // Line breaks
        html = html.replace(/\n/g, '<br>');

        return html;
    }

    // Attach copy listeners to rendered code blocks
    function bindCodeBlockCopy() {
        document.querySelectorAll('.pre-copy-btn').forEach(btn => {
            if (btn.dataset.bound) return;
            btn.dataset.bound = "true";
            registerEvent(btn, 'click', (e) => {
                const codeElement = btn.previousElementSibling.querySelector('code');
                if (codeElement) {
                    navigator.clipboard.writeText(codeElement.textContent)
                        .then(() => {
                            btn.textContent = 'Copied!';
                            btn.classList.add('btn-success');
                            showToast('Kode disalin ke clipboard!');
                            setTimeout(() => {
                                btn.textContent = 'Copy';
                                btn.classList.remove('btn-success');
                            }, 2000);
                        })
                        .catch(err => {
                            console.error('Failed to copy text: ', err);
                        });
                }
            });
        });
    }

    // --------------------------------------------------
    // Visual Status Setting
    // --------------------------------------------------
    function setStatus(status) {
        state.status = status;
        if (!statusText || !statusDot) return;

        statusDot.className = 'ai-agent-status-dot';
        
        switch (status) {
            case 'Ready':
                statusText.innerText = 'Asisten Laporan PKL';
                statusDot.style.backgroundColor = '#22c55e'; // Green
                break;
            case 'Thinking':
                statusText.innerText = 'Nara sedang berpikir...';
                statusDot.className += ' is-busy';
                break;
            case 'Analyzing':
                statusText.innerText = 'Nara sedang menganalisis...';
                statusDot.className += ' is-busy';
                break;
            case 'Reading document':
                statusText.innerText = 'Nara membaca dokumen...';
                statusDot.className += ' is-busy';
                break;
            case 'Reading image':
                statusText.innerText = 'Nara membaca gambar...';
                statusDot.className += ' is-busy';
                break;
            case 'Searching references':
                statusText.innerText = 'Mencari referensi...';
                statusDot.className += ' is-busy';
                break;
            case 'Writing response':
                statusText.innerText = 'Nara sedang menulis...';
                statusDot.className += ' is-busy';
                break;
            case 'Stopped':
                statusText.innerText = 'Generasi dihentikan';
                statusDot.style.backgroundColor = '#ef4444'; // Red
                break;
            case 'Offline':
                statusText.innerText = 'Offline';
                statusDot.style.backgroundColor = '#64748b'; // Gray
                break;
            case 'Reconnecting':
                statusText.innerText = 'Menghubungkan kembali...';
                statusDot.style.backgroundColor = '#f59e0b'; // Amber
                break;
            default:
                statusText.innerText = status;
                statusDot.style.backgroundColor = '#3b82f6';
        }
    }

    // --------------------------------------------------
    // Message Rendering Controller
    // --------------------------------------------------
    function scrollBottom() {
        setTimeout(() => {
            if (body) body.scrollTop = body.scrollHeight;
        }, 50);
    }

    function appendMessage(sender, text, isMarkdown = true, attachments = [], thinkingSteps = null) {
        const id = generateId();
        const timestamp = formatTime(new Date());

        // Hide empty state if first message
        if (state.messages.length === 1 && emptyState) {
            emptyState.style.display = 'none';
        }

        // UNREAD UX: If message is from AI and panel is closed, increase unread badge
        if (sender === 'ai' && !state.isOpen) {
            state.unreadCount++;
            if (unreadBadge) {
                unreadBadge.textContent = state.unreadCount;
                unreadBadge.style.display = 'flex';
            }
            
            // Add a visual unread separator if this is the first unread message
            if (!state.hasUnreadSeparator) {
                state.hasUnreadSeparator = true;
                const separator = document.createElement('div');
                separator.className = 'nara-unread-separator';
                separator.id = 'naraUnreadSeparator';
                separator.innerHTML = 'Pesan Baru';
                if (messagesContainer) {
                    messagesContainer.appendChild(separator);
                }
            }
        }

        // Add to state
        state.messages.push({ id, sender, text, timestamp, attachments, thinkingSteps });

        const msgElement = document.createElement('div');
        msgElement.id = id;
        msgElement.className = `ai-agent-msg from-${sender} mb-3 shadow-sm`;

        // Content Builder
        let bubbleContent = '';

        // Render thinking steps if assistant message contains them
        if (sender === 'ai' && thinkingSteps) {
            bubbleContent += `
                <div class="nara-thinking-mode mb-2">
                    <div class="nara-thinking-header" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'block' : 'none'">
                        <span><i class="bi bi-cpu-fill text-primary"></i> Proses Berpikir Nara</span>
                        <i class="bi bi-chevron-down"></i>
                    </div>
                    <div class="nara-thinking-body" style="display: none;">
                        ${renderMarkdown(thinkingSteps)}
                    </div>
                </div>
            `;
        }

        // Normal Text Markdown
        const statusChecks = sender === 'user' ? '<span class="msg-status-checks read"><i class="bi bi-check-all"></i></span>' : '';
        bubbleContent += `<div class="msg-markdown">${isMarkdown ? renderMarkdown(text) : text}</div>`;

        // Attachments
        if (attachments && attachments.length > 0) {
            attachments.forEach(file => {
                bubbleContent += `
                    <div class="bubble-attachment">
                        <i class="bi ${file.iconClass || 'bi-file-earmark'}"></i>
                        <span>${file.name}</span>
                    </div>
                `;
            });
        }

        // Meta (Time & Actions)
        const isUser = sender === 'user';
        bubbleContent += `
            <div class="msg-meta">
                <span>${timestamp}${statusChecks}</span>
                <div class="msg-actions">
                    <button class="msg-action-btn copy-msg" data-id="${id}" title="Salin pesan">
                        <i class="bi bi-clipboard"></i> Salin
                    </button>
                    ${isUser ? `
                        <button class="msg-action-btn edit-msg" data-id="${id}" title="Edit pesan">
                            <i class="bi bi-pencil"></i> Edit
                        </button>
                    ` : `
                        <button class="msg-action-btn regen-msg" data-id="${id}" title="Regenerasi">
                            <i class="bi bi-arrow-clockwise"></i> Regenerasi
                        </button>
                    `}
                    <button class="msg-action-btn delete-msg" data-id="${id}" title="Hapus pesan">
                        <i class="bi bi-trash"></i> Hapus
                    </button>
                </div>
            </div>
        `;

        msgElement.innerHTML = bubbleContent;
        if (messagesContainer) {
            messagesContainer.appendChild(msgElement);
        }
        scrollBottom();

        // Bind code-block copy buttons & actions
        bindCodeBlockCopy();
        bindMessageActions(msgElement);

        return id;
    }

    function updateMessage(id, text, isMarkdown = true) {
        const msgElement = document.getElementById(id);
        if (!msgElement) return;

        const mdContainer = msgElement.querySelector('.msg-markdown');
        if (mdContainer) {
            mdContainer.innerHTML = isMarkdown ? renderMarkdown(text) : text;
        }

        // Update in state
        const index = state.messages.findIndex(m => m.id === id);
        if (index !== -1) {
            state.messages[index].text = text;
        }

        bindCodeBlockCopy();
        scrollBottom();
    }

    // --------------------------------------------------
    // Message Action Button Handlers (Copy, Edit, Delete, Regen)
    // --------------------------------------------------
    function bindMessageActions(element) {
        // Copy Message
        const copyBtn = element.querySelector('.copy-msg');
        if (copyBtn) {
            registerEvent(copyBtn, 'click', () => {
                const id = copyBtn.dataset.id;
                const msg = state.messages.find(m => m.id === id);
                if (msg) {
                    navigator.clipboard.writeText(msg.text)
                        .then(() => showToast('Pesan berhasil disalin!'))
                        .catch(() => showToast('Gagal menyalin pesan.', 'error'));
                }
            });
        }

        // Edit Message
        const editBtn = element.querySelector('.edit-msg');
        if (editBtn) {
            registerEvent(editBtn, 'click', () => {
                const id = editBtn.dataset.id;
                const msg = state.messages.find(m => m.id === id);
                if (msg && inputField) {
                    inputField.value = msg.text;
                    inputField.focus();
                    autoGrowTextarea();
                    showToast('Mengedit draf pesan...');
                }
            });
        }

        // Delete Message
        const deleteBtn = element.querySelector('.delete-msg');
        if (deleteBtn) {
            registerEvent(deleteBtn, 'click', () => {
                const id = deleteBtn.dataset.id;
                const index = state.messages.findIndex(m => m.id === id);
                if (index !== -1) {
                    state.messages.splice(index, 1);
                    document.getElementById(id)?.remove();
                    showToast('Pesan dihapus.', 'warning');

                    // If empty, show suggestions state again
                    if (state.messages.length === 0 && emptyState) {
                        emptyState.style.display = 'flex';
                    }
                }
            });
        }

        // Regenerate Message
        const regenBtn = element.querySelector('.regen-msg');
        if (regenBtn) {
            registerEvent(regenBtn, 'click', () => {
                showToast('Meregenerasi laporan PKL...', 'success');
                triggerMockResponse("Tolong regenerasi draf laporan sebelumnya.");
            });
        }
    }

    // --------------------------------------------------
    // Auto-growing Input Textarea
    // --------------------------------------------------
    function autoGrowTextarea() {
        if (!inputField) return;
        inputField.style.height = 'auto';
        const scrollHeight = inputField.scrollHeight;
        inputField.style.height = (scrollHeight > 120 ? 120 : scrollHeight) + 'px';
    }

    if (inputField) {
        registerEvent(inputField, 'input', autoGrowTextarea);
    }

    // --------------------------------------------------
    // Typing Indicators
    // --------------------------------------------------
    function showTyping() {
        if (typingIndicator) {
            typingIndicator.style.display = 'inline-flex';
            scrollBottom();
        }
    }

    function hideTyping() {
        if (typingIndicator) {
            typingIndicator.style.display = 'none';
        }
    }

    // --------------------------------------------------
    // Interactive Category Tabs
    // --------------------------------------------------
    if (categoryTabsContainer) {
        const tabButtons = categoryTabsContainer.querySelectorAll('.btn-category');
        tabButtons.forEach(btn => {
            registerEvent(btn, 'click', () => {
                tabButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                const category = btn.dataset.category;
                refillSuggestions(category);
            });
        });
    }

    // --------------------------------------------------
    // Suggestions Controller (Categories & Refill)
    // --------------------------------------------------
    function refillSuggestions(category = 'umum') {
        if (!suggestionsContainer) return;
        state.suggestionsCategory = category;

        const prompts = suggestionData[category] || suggestionData.umum;
        suggestionsContainer.style.opacity = '0';

        // Synchronize category tabs UI
        if (categoryTabsContainer) {
            categoryTabsContainer.querySelectorAll('.btn-category').forEach(btn => {
                if (btn.dataset.category === category) {
                    btn.classList.add('active');
                } else {
                    btn.classList.remove('active');
                }
            });
        }

        setTimeout(() => {
            suggestionsContainer.innerHTML = prompts.map(item => `
                <button class="btn elegant-btn-outline nara-prompt-pill" type="button" data-ai-agent-suggestion="${item.text}">
                    <i class="bi ${item.icon}"></i> ${item.text}
                </button>
            `).join('') + `
                <div class="d-flex justify-content-between mt-2 px-1 w-full" style="font-size: 11px;">
                    <span class="text-muted">Kategori aktif: <strong class="text-primary">${category.toUpperCase()}</strong></span>
                    <a href="#" id="naraRefillBtn" class="text-primary text-decoration-none font-weight-bold">
                        <i class="bi bi-arrow-repeat"></i> Ganti Kategori
                    </a>
                </div>
            `;

            suggestionsContainer.style.opacity = '1';

            // Re-bind click event to new chips
            bindSuggestionChips();
        }, 150);
    }

    function rotateSuggestionCategory() {
        const categories = ['umum', 'struktur', 'bahasa'];
        const currentIndex = categories.indexOf(state.suggestionsCategory);
        const nextIndex = (currentIndex + 1) % categories.length;
        refillSuggestions(categories[nextIndex]);
        showToast(`Saran dialihkan ke kategori: ${categories[nextIndex].toUpperCase()}`);
    }

    function bindSuggestionChips() {
        document.querySelectorAll('[data-ai-agent-suggestion]').forEach(chip => {
            // Unbind first to prevent double triggers
            const newChip = chip.cloneNode(true);
            chip.parentNode.replaceChild(newChip, chip);
            
            registerEvent(newChip, 'click', () => {
                const promptText = newChip.getAttribute('data-ai-agent-suggestion') || newChip.innerText.trim();
                sendMessage(promptText);
            });
        });

        const refillBtn = document.getElementById('naraRefillBtn');
        if (refillBtn) {
            registerEvent(refillBtn, 'click', (e) => {
                e.preventDefault();
                rotateSuggestionCategory();
            });
        }
    }

    // Initial binding
    bindSuggestionChips();

    // --------------------------------------------------
    // Attachment System Controllers
    // --------------------------------------------------
    function updateAttachmentPreviewBar() {
        if (!previewBar) return;
        previewBar.innerHTML = '';

        if (state.attachments.length === 0) {
            previewBar.style.display = 'none';
            return;
        }

        previewBar.style.display = 'flex';
        state.attachments.forEach((file, index) => {
            const pill = document.createElement('div');
            pill.className = 'preview-pill';
            pill.innerHTML = `
                <i class="bi ${file.iconClass}"></i>
                <span class="text-truncate" style="max-width: 120px;">${file.name}</span>
                <button type="button" class="preview-pill-remove" data-index="${index}" title="Batalkan">
                    <i class="bi bi-x-circle-fill"></i>
                </button>
            `;
            previewBar.appendChild(pill);
        });

        // Bind remove actions
        previewBar.querySelectorAll('.preview-pill-remove').forEach(btn => {
            registerEvent(btn, 'click', () => {
                const idx = parseInt(btn.dataset.index, 10);
                removeAttachment(idx);
            });
        });
    }

    function attachFile(file) {
        // Validate file type
        let iconClass = 'bi-file-earmark';
        if (file.type.startsWith('image/')) {
            iconClass = 'bi-file-earmark-image';
        } else if (file.type === 'application/pdf') {
            iconClass = 'bi-file-earmark-pdf';
        } else if (file.type.includes('word') || file.name.endsWith('.doc') || file.name.endsWith('.docx')) {
            iconClass = 'bi-file-earmark-word';
        } else if (file.type.startsWith('text/') || file.name.endsWith('.txt')) {
            iconClass = 'bi-file-earmark-text';
        }

        const attachment = {
            name: file.name,
            type: file.type,
            size: file.size,
            iconClass,
            fileObj: file
        };

        // Simulated progress toast
        showToast(`Mengunggah ${file.name}...`, 'info');
        
        setTimeout(() => {
            state.attachments.push(attachment);
            updateAttachmentPreviewBar();
            showToast(`${file.name} siap dikirim!`, 'success');
        }, 500);
    }

    function removeAttachment(index) {
        if (index > -1 && index < state.attachments.length) {
            const removed = state.attachments.splice(index, 1);
            updateAttachmentPreviewBar();
            showToast(`${removed[0].name} dibatalkan.`, 'warning');
        }
    }

    // Connect form upload elements
    if (inputImage) {
        registerEvent(inputImage, 'change', (e) => {
            Array.from(e.target.files).forEach(attachFile);
            inputImage.value = ''; // Reset
        });
    }

    if (inputDoc) {
        registerEvent(inputDoc, 'change', (e) => {
            Array.from(e.target.files).forEach(attachFile);
            inputDoc.value = ''; // Reset
        });
    }

    // --------------------------------------------------
    // Drag & Drop Functionality
    // --------------------------------------------------
    if (panel && dropZone) {
        registerEvent(panel, 'dragenter', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.style.display = 'flex';
        });

        registerEvent(panel, 'dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });

        registerEvent(panel, 'dragleave', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const rect = panel.getBoundingClientRect();
            if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
                dropZone.style.display = 'none';
            }
        });

        registerEvent(panel, 'drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.style.display = 'none';

            if (e.dataTransfer.files.length > 0) {
                Array.from(e.dataTransfer.files).forEach(attachFile);
            }
        });
    }

    // --------------------------------------------------
    // Paste Clipboard Media Support
    // --------------------------------------------------
    if (inputField) {
        registerEvent(inputField, 'paste', (e) => {
            const items = (e.clipboardData || e.originalEvent.clipboardData).items;
            for (let index in items) {
                const item = items[index];
                if (item.kind === 'file') {
                    const blob = item.getAsFile();
                    attachFile(blob);
                    showToast('Media disisipkan dari clipboard!', 'info');
                }
            }
        });
    }

    // --------------------------------------------------
    // Mentions Autocomplete (@) Controller
    // --------------------------------------------------
    const mentionsData = [
        { key: 'Bab1', label: 'Bab I: Pendahuluan', icon: 'bi-file-earmark-person' },
        { key: 'Bab2', label: 'Bab II: Profil Instansi', icon: 'bi-building' },
        { key: 'Bab3', label: 'Bab III: Pembahasan & Jurnal', icon: 'bi-journal-check' },
        { key: 'Bab4', label: 'Bab IV: Penutup & Kesimpulan', icon: 'bi-file-earmark-check' },
        { key: 'Logbook', label: 'Logbook Jurnal PKL Harian', icon: 'bi-calendar-check' },
        { key: 'Pedoman', label: 'Panduan Penulisan Laporan PKL', icon: 'bi-bookmark-star' }
    ];

    let selectedMentionIndex = 0;

    function renderMentions(filterText = '') {
        if (!mentionsList || !mentionsPopup) return;
        const filtered = mentionsData.filter(m => 
            m.key.toLowerCase().includes(filterText.toLowerCase()) || 
            m.label.toLowerCase().includes(filterText.toLowerCase())
        );

        if (filtered.length === 0) {
            mentionsPopup.style.display = 'none';
            return;
        }

        mentionsList.innerHTML = filtered.map((m, idx) => `
            <div class="nara-mention-item ${idx === selectedMentionIndex ? 'active' : ''}" data-key="${m.key}">
                <i class="bi ${m.icon} text-primary"></i>
                <span>${m.label} <strong class="text-muted" style="font-size: 10px;">@${m.key}</strong></span>
            </div>
        `).join('');

        // Bind clicks
        mentionsList.querySelectorAll('.nara-mention-item').forEach((item, idx) => {
            registerEvent(item, 'click', () => {
                insertMention(item.dataset.key);
            });
        });

        mentionsPopup.style.display = 'block';
    }

    function insertMention(key) {
        if (!inputField) return;
        const text = inputField.value;
        const caretPos = inputField.selectionStart;
        const lastAtPos = text.lastIndexOf('@', caretPos - 1);
        
        if (lastAtPos !== -1) {
            const before = text.substring(0, lastAtPos);
            const after = text.substring(caretPos);
            inputField.value = before + `@${key} ` + after;
            inputField.focus();
            const newCursorPos = lastAtPos + key.length + 2;
            inputField.setSelectionRange(newCursorPos, newCursorPos);
            autoGrowTextarea();
            if (charCounter) {
                charCounter.textContent = `${inputField.value.length}/4000`;
            }
        }
        if (mentionsPopup) mentionsPopup.style.display = 'none';
        showToast(`Konteks @${key} ditambahkan ke draf.`);
    }

    if (inputField) {
        registerEvent(inputField, 'keyup', (e) => {
            // Update character count
            if (charCounter) {
                charCounter.textContent = `${inputField.value.length}/4000`;
                if (inputField.value.length > 3800) {
                    charCounter.classList.add('text-danger');
                } else {
                    charCounter.classList.remove('text-danger');
                }
            }

            // Keyboard navigation for mentions popup
            if (mentionsPopup && mentionsPopup.style.display === 'block') {
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    selectedMentionIndex = (selectedMentionIndex + 1) % mentionsData.length;
                    renderMentions(getMentionQuery());
                    return;
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    selectedMentionIndex = (selectedMentionIndex - 1 + mentionsData.length) % mentionsData.length;
                    renderMentions(getMentionQuery());
                    return;
                } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const activeItem = mentionsList.querySelector('.nara-mention-item.active');
                    if (activeItem) {
                        insertMention(activeItem.dataset.key);
                    }
                    return;
                }
            }

            // Detect @ key
            const text = inputField.value;
            const caretPos = inputField.selectionStart;
            const lastAtPos = text.lastIndexOf('@', caretPos - 1);

            if (lastAtPos !== -1 && !text.substring(lastAtPos, caretPos).includes(' ')) {
                const query = text.substring(lastAtPos + 1, caretPos);
                renderMentions(query);
            } else {
                if (mentionsPopup) mentionsPopup.style.display = 'none';
            }
        });

        // Close mentions list on click outside
        registerEvent(document, 'click', (e) => {
            if (mentionsPopup && !mentionsPopup.contains(e.target) && e.target !== inputField) {
                mentionsPopup.style.display = 'none';
            }
        });
    }

    function getMentionQuery() {
        if (!inputField) return '';
        const text = inputField.value;
        const caretPos = inputField.selectionStart;
        const lastAtPos = text.lastIndexOf('@', caretPos - 1);
        if (lastAtPos !== -1) {
            return text.substring(lastAtPos + 1, caretPos);
        }
        return '';
    }

    // --------------------------------------------------
    // Voice Dictation Simulator
    // --------------------------------------------------
    if (voiceBtn) {
        registerEvent(voiceBtn, 'click', (e) => {
            e.stopPropagation();
            if (state.isVoiceRecording) {
                stopVoiceRecording();
            } else {
                startVoiceRecording();
            }
        });
    }

    function startVoiceRecording() {
        state.isVoiceRecording = true;
        if (voiceBtn) {
            voiceBtn.classList.add('recording');
            voiceBtn.setAttribute('title', 'Sedang Merekam... Klik untuk Berhenti');
            voiceBtn.innerHTML = '<i class="bi bi-mic-fill"></i>';
        }
        if (inputField) {
            inputField.placeholder = "Mendengarkan suara Anda...";
            inputField.value = "";
            inputField.disabled = true;
        }
        showToast('Perekaman suara aktif (Simulasi). Silakan bicara...', 'info');

        // Simulate conversion to text after 2.5 seconds
        state.voiceTimeoutId = setTimeout(() => {
            const voicePhrases = [
                "Tolong rapikan draf logbook harian saya tentang konfigurasi router Cisco dan pengujian bandwidth jaringan LAN di ruang IT Support.",
                "Buatkan kerangka kesimpulan laporan PKL tentang merakit komputer dan install sistem operasi di divisi hardware.",
                "Bagaimana cara menulis saran yang baik untuk sekolah agar porsi praktikum ditambah pada laporan PKL?",
                "Tolong buatkan deskripsi profil instansi PT Tech Solusindo untuk sub-bab Bab II."
            ];
            const randomPhrase = voicePhrases[Math.floor(Math.random() * voicePhrases.length)];
            
            stopVoiceRecording(randomPhrase);
        }, 2500);
    }

    function stopVoiceRecording(typedText = null) {
        state.isVoiceRecording = false;
        if (state.voiceTimeoutId) {
            clearTimeout(state.voiceTimeoutId);
            state.voiceTimeoutId = null;
        }
        if (voiceBtn) {
            voiceBtn.classList.remove('recording');
            voiceBtn.setAttribute('title', 'Dikte Suara (Simulasi)');
            voiceBtn.innerHTML = '<i class="bi bi-mic"></i>';
        }
        if (inputField) {
            inputField.disabled = false;
            inputField.placeholder = "Tanya Nara sesuatu atau ketik @...";
            if (typedText) {
                inputField.value = typedText;
                autoGrowTextarea();
                if (charCounter) {
                    charCounter.textContent = `${inputField.value.length}/4000`;
                }
                showToast('Suara berhasil diterjemahkan ke teks!', 'success');
            } else {
                showToast('Perekaman suara dibatalkan.', 'warning');
            }
            inputField.focus();
        }
    }

    // --------------------------------------------------
    // Mock Response Engine (Generates smart outcomes)
    // --------------------------------------------------
    async function triggerMockResponse(userPrompt) {
        if (state.streamIntervalId) {
            clearInterval(state.streamIntervalId);
            state.streamIntervalId = null;
        }

        // Hide streaming control bar if active
        if (streamingControlBar) {
            streamingControlBar.style.display = 'none';
        }

        // State Transitions: Thinking -> Reading -> Writing -> Ready
        setStatus('Thinking');
        showTyping();

        // Check if there are attachments
        const hasAttachments = state.attachments.length > 0;
        state.attachments = []; // Clear attachments after message send
        updateAttachmentPreviewBar();

        setTimeout(async () => {
            if (hasAttachments) {
                setStatus('Reading document');
                setTimeout(startStreaming, 1000);
            } else {
                await startStreaming();
            }
        }, 1200);

        async function startStreaming() {
            setStatus('Writing response');

            let responseText = '';
            let thinkingSteps = '';

            const promptLower = userPrompt.toLowerCase();

            // Set default thinking steps based on prompt content
            if (promptLower.includes('kerangka') || promptLower.includes('bab 1') || promptLower.includes('bab i')) {
                thinkingSteps = `Mengevaluasi pedoman PKL standar nasional...\n- Mengidentifikasi tujuan PKL: menyinkronkan keahlian industri dengan kurikulum sekolah.\n- Menyusun Bab 1 Pendahuluan: Latar Belakang, Tujuan, Manfaat, dan Sistematika.\n- Menyelaraskan tata bahasa formal Bahasa Indonesia (PUEBI).\n`;
            } else if (promptLower.includes('bahasa') || promptLower.includes('rapikan') || promptLower.includes('typo')) {
                thinkingSteps = `Menganalisis gaya penulisan dan struktur kalimat...\n- Mengubah gaya bahasa naratif personal ("saya") menjadi gaya objektif ilmiah/pasif.\n- Menyesuaikan ejaan kata depan, partikel, serta konjungsi intrakalimat.\n`;
            } else if (promptLower.includes('kesimpulan') || promptLower.includes('ide') || promptLower.includes('bab 5')) {
                thinkingSteps = `Mengekstrak korelasi hasil pelaksanaan dengan saran taktis...\n- Merumuskan kesimpulan substantif bukan sekadar normatif.\n- Menyusun saran konstruktif untuk sekolah dan industri.\n`;
            } else {
                thinkingSteps = `Menganalisis intent pengguna umum...\n- Menggali pemahaman konteks PKL.\n- Memberikan respons instruktif informatif yang interaktif.\n`;
            }

            try {
                // Fetch context from global window
                const activeChapter = window.activeChapter || 'bab1';
                const editorText = window.editorText || '';

                // Call our server-side API proxy
                const response = await fetch('/api/ai/chat', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        prompt: userPrompt,
                        activeChapter,
                        editorText
                    })
                });

                if (!response.ok) {
                    let errMsg = 'API server returned error status';
                    try {
                        const errJson = await response.json();
                        if (errJson && errJson.error && errJson.error.message) {
                            errMsg = errJson.error.message;
                        }
                    } catch (_) {}
                    // Show meaningful toast for each error type
                    if (response.status === 429) {
                        showToast('⏳ Gemini sedang sibuk (rate limit). Server otomatis retry — Nara pakai mode offline dulu.', 'warning');
                    } else if (response.status === 401) {
                        showToast('❌ Gemini API Key tidak valid. Periksa konfigurasi server.', 'error');
                    } else if (response.status === 503 || response.status === 504) {
                        showToast('⚠️ Tidak dapat terhubung ke Gemini. Menggunakan mode offline.', 'warning');
                    }
                    throw new Error(errMsg);
                }

                const json = await response.json();
                if (json && json.success && json.data) {
                    responseText = json.data.response;
                    if (json.data.thinkingSteps) {
                        thinkingSteps = json.data.thinkingSteps;
                    }
                } else {
                    throw new Error('Malformed API response');
                }
            } catch (err) {
                console.warn('Unable to connect to live Nara server, using intelligent local sandbox helper:', err);
                
                // Intelligent Local Sandbox Fallbacks (so the app works 100% of the time offline!)
                if (promptLower.includes('kerangka') || promptLower.includes('bab 1') || promptLower.includes('bab i')) {
                    responseText = `Berikut adalah usulan **Kerangka Bab 1 Pendahuluan** untuk Laporan PKL Anda:

### BAB I PENDAHULUAN

**1.1 Latar Belakang Pelaksanaan PKL**
*   Penjelasan mengenai relevansi kompetensi keahlian Anda di dunia kerja.
*   Alasan pemilihan instansi/perusahaan tempat PKL.
*   Pentingnya PKL sebagai jembatan teori akademis dengan dunia industri nyata.

**1.2 Tujuan PKL**
*   *Tujuan Umum:* Meningkatkan soft skill, kedisiplinan, serta pemahaman alur kerja profesional.
*   *Tujuan Khusus:* Menguasai teknologi/metodologi spesifik yang digunakan di industri tempat magang (misal: analisis data, pemrograman backend, dll).

**1.3 Manfaat PKL**
*   *Bagi Siswa/Mahasiswa:* Pengalaman kerja nyata dan portfolio portabel.
*   *Bagi Sekolah:* Evaluasi kurikulum agar selaras dengan kebutuhan industri terkini.
*   *Bagi Instansi/Perusahaan:* Membantu penyelesaian operasional harian dan rekrutmen potensial.

**1.4 Waktu dan Tempat Pelaksanaan**
*   Detail jadwal harian, durasi total, dan nama departemen tempat penugasan.

*Apakah Anda ingin saya membantu mendrafkan salah satu sub-bab di atas secara spesifik? Silakan kirimkan poin-poin kegiatannya!*`;
                } else if (promptLower.includes('bahasa') || promptLower.includes('rapikan') || promptLower.includes('typo')) {
                    responseText = `Tentu, saya bisa merapikan tata bahasa penulisan Anda. Di bawah ini adalah contoh perbandingan perbaikan kalimat laporan PKL agar terdengar lebih akademis dan formal:

| Sebelum Perbaikan (Informal) | Setelah Dirapikan (Formal/Akademis) |
|---|---|
| "Kemarin saya disuruh bos buat bantuin benerin printer kantor yang rusak." | "Pada tanggal 6 Juli 2026, penulis ditugaskan untuk melakukan perbaikan perangkat keras mesin pencetak (printer) instansi." |
| "Kita dapet banyak ilmu berharga pas ikutan rapat divisi IT kemarin dulu." | "Pelaksanaan diskusi interaktif bersama Divisi Teknologi Informasi memberikan pemahaman komprehensif mengenai arsitektur sistem." |

**Tips Tata Bahasa Laporan PKL:**
1.  Gunakan kata **"Penulis"** atau **"Siswa"** untuk merujuk diri sendiri, hindari kata "Saya", "Aku", atau "Kita".
2.  Gunakan kalimat pasif untuk menjelaskan langkah kerja (misal: *"Alat dirakit"* daripada *"Saya merakit alat"*).
3.  Pastikan penulisan kata depan seperti *"di"* dipisah jika menunjukkan tempat (misal: *di perusahaan*, bukan *diperusahaan*).

*Silakan paste paragraf Anda di sini, dan saya akan merapikannya secara instan!*`;
                } else if (promptLower.includes('kesimpulan') || promptLower.includes('ide') || promptLower.includes('bab 5')) {
                    responseText = `Berikut adalah pola penyusunan **Kesimpulan dan Saran** (biasanya Bab 5) agar berbobot dan informatif:

### BAB V PENUTUP

#### 5.1 Kesimpulan
Berdasarkan pengalaman langsung yang didapatkan penulis selama 3 bulan pelaksanaan PKL di bagian IT Support, dapat disimpulkan beberapa hal sebagai berikut:
1.  **Integrasi Teori & Praktik:** Teori jaringan dasar yang dipelajari di sekolah berhasil diaplikasikan secara langsung pada konfigurasi router komersial instansi.
2.  **Pemecahan Masalah Nyata:** Penulis belajar menangani penanganan insiden perangkat lunak secara cepat melalui platform *Helpdesk ticketing*.
3.  **Pengembangan Soft Skill:** Sikap disiplin waktu dan komunikasi interpersonal antardivisi merupakan faktor krusial kelancaran kerja.

#### 5.2 Saran
*   **Untuk Sekolah:** Disarankan menambahkan porsi materi praktikum konfigurasi server modern yang relevan dengan tren industri terkini.
*   **Untuk Perusahaan:** Diharapkan modul penugasan magang disusun lebih terstruktur sejak awal agar alur kerja pendelegasian tugas berjalan efektif.

*Ingin saya menyesuaikannya dengan bidang PKL Anda? Sebutkan bidang/divisi tempat Anda magang!*`;
                } else {
                    responseText = `Pertanyaan bagus! Sebagai asisten laporan PKL Anda, saya bisa mendampingi Anda menyelesaikan tugas laporan ini dengan beberapa fitur:

1.  **Penyusunan Bab Laporan:** Dari Bab 1 (Pendahuluan) hingga Bab 5 (Kesimpulan).
2.  **Koreksi Kalimat:** Mengubah draf logbook harian menjadi kalimat ilmiah formal.
3.  **Tanya-Jawab:** Menjelaskan istilah teknis atau format penulisan standar.

*Ada file pendukung atau catatan harian PKL yang ingin Anda unggah? Klik ikon **(+)** atau drop file di panel ini untuk saya baca!*`;
                }
            } finally {
                hideTyping();
                
                // Create placeholder message element to stream into
                const responseId = appendMessage('ai', '', true, [], thinkingSteps);
                
                // Populate streamingState
                state.streamingState = {
                    text: '',
                    words: responseText.split(' '),
                    wordIndex: 0,
                    id: responseId,
                    isMarkdown: true,
                    thinkingSteps: thinkingSteps
                };

                // Show stop/continue panel
                if (streamingControlBar) {
                    streamingControlBar.style.display = 'flex';
                    if (stopGeneratingBtn) stopGeneratingBtn.style.display = 'inline-flex';
                    if (continueGeneratingBtn) continueGeneratingBtn.style.display = 'none';
                }

                executeStream();
            }
        }
    }

    function executeStream() {
        const sState = state.streamingState;
        if (!sState.id) return;

        state.streamIntervalId = setInterval(() => {
            if (sState.wordIndex < sState.words.length) {
                sState.text += (sState.wordIndex === 0 ? '' : ' ') + sState.words[sState.wordIndex];
                updateMessage(sState.id, sState.text);
                sState.wordIndex++;
            } else {
                finishStreaming();
            }
        }, 50); // Fast typing chunks
    }

    function finishStreaming() {
        if (state.streamIntervalId) {
            clearInterval(state.streamIntervalId);
            state.streamIntervalId = null;
        }
        setStatus('Ready');
        if (streamingControlBar) {
            streamingControlBar.style.display = 'none';
        }
    }

    // --------------------------------------------------
    // Stop / Continue Streaming Interactions
    // --------------------------------------------------
    if (stopGeneratingBtn) {
        registerEvent(stopGeneratingBtn, 'click', () => {
            if (state.streamIntervalId) {
                clearInterval(state.streamIntervalId);
                state.streamIntervalId = null;
                setStatus('Stopped');
                showToast('Penyusunan laporan dihentikan.', 'warning');
                
                if (stopGeneratingBtn) stopGeneratingBtn.style.display = 'none';
                if (continueGeneratingBtn) continueGeneratingBtn.style.display = 'inline-flex';
            }
        });
    }

    if (continueGeneratingBtn) {
        registerEvent(continueGeneratingBtn, 'click', () => {
            if (!state.streamIntervalId && state.streamingState.id) {
                setStatus('Writing response');
                showToast('Melanjutkan penulisan...', 'success');
                
                if (stopGeneratingBtn) stopGeneratingBtn.style.display = 'inline-flex';
                if (continueGeneratingBtn) continueGeneratingBtn.style.display = 'none';
                
                executeStream();
            }
        });
    }

    // --------------------------------------------------
    // Send Message Trigger
    // --------------------------------------------------
    function sendMessage(text = null) {
        if (state.status === 'Offline') {
            showToast('Anda sedang offline. Tidak dapat mengirim pesan.', 'error');
            return;
        }

        const msgText = text !== null ? text.trim() : (inputField ? inputField.value.trim() : '');
        if (!msgText && state.attachments.length === 0) return;

        // Reset input field
        if (inputField && text === null) {
            inputField.value = '';
            autoGrowTextarea();
            if (charCounter) charCounter.textContent = '0/4000';
        }

        // Get attachments to send
        const currentAttachments = [...state.attachments];

        // Send User message
        appendMessage('user', msgText, false, currentAttachments);

        // Call Response
        triggerMockResponse(msgText);
    }

    if (inputForm) {
        registerEvent(inputForm, 'submit', (e) => {
            e.preventDefault();
            sendMessage();
        });
    }

    // Shift+Enter vs Enter behavior
    if (inputField) {
        registerEvent(inputField, 'keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                if (mentionsPopup && mentionsPopup.style.display === 'block') {
                    // Handled by the keyup event for mentions insertion
                    return;
                }
                e.preventDefault();
                sendMessage();
            }
        });
    }

    // --------------------------------------------------
    // Reset Chat (Percakapan Baru)
    // --------------------------------------------------
    function resetChat() {
        if (state.streamIntervalId) {
            clearInterval(state.streamIntervalId);
            state.streamIntervalId = null;
        }

        // Clear State except original init message
        state.messages = [
            {
                id: 'msg-init-ai',
                sender: 'ai',
                text: 'Hai! Aku Nara ✨. Ceritakan kegiatan PKL kamu hari ini, dan aku akan bantu menyusunnya ke dalam laporanmu.',
                timestamp: formatTime(new Date()),
                status: 'delivered'
            }
        ];
        state.attachments = [];
        
        if (previewBar) previewBar.innerHTML = '';
        if (messagesContainer) {
            messagesContainer.innerHTML = `
                <div class="ai-agent-msg from-ai elegant-chat-bubble-ai nara-bubble-ai mb-3">
                    Hai! Aku Nara ✨. Ceritakan kegiatan PKL kamu hari ini, dan aku akan bantu menyusunnya ke dalam laporanmu.
                </div>
            `;
        }

        if (emptyState) {
            emptyState.style.display = 'flex';
        }

        setStatus('Ready');
        showToast('Percakapan telah diatur ulang.');
        scrollBottom();
    }

    if (resetBtn) {
        registerEvent(resetBtn, 'click', resetChat);
    }

    // --------------------------------------------------
    // Sidebar Opening / Closing Mechanics
    // --------------------------------------------------
    const open = () => {
        if (state.isOpen) return;
        state.isOpen = true;

        document.body.classList.add('ai-agent-open');
        panel.classList.add('is-open');
        handle.classList.add('is-open');

        if (overlay) overlay.classList.add('is-visible');

        panel.setAttribute('aria-hidden', 'false');
        handle.setAttribute('aria-expanded', 'true');

        // UNREAD CLEAR UX
        state.unreadCount = 0;
        if (unreadBadge) {
            unreadBadge.style.display = 'none';
        }
        // Slowly fade out unread separator after opening
        setTimeout(() => {
            const separator = document.getElementById('naraUnreadSeparator');
            if (separator) {
                separator.style.transition = 'opacity 0.5s ease';
                separator.style.opacity = '0';
                setTimeout(() => {
                    separator.remove();
                    state.hasUnreadSeparator = false;
                }, 500);
            }
        }, 1500);

        // Focus input on open
        setTimeout(() => {
            inputField?.focus();
        }, 300);
        
        scrollBottom();
    };

    const close = () => {
        if (!state.isOpen) return;
        state.isOpen = false;

        document.body.classList.remove('ai-agent-open');
        panel.classList.remove('is-open');
        handle.classList.remove('is-open');

        if (overlay) overlay.classList.remove('is-visible');

        panel.setAttribute('aria-hidden', 'true');
        handle.setAttribute('aria-expanded', 'false');

        // Close dropdown
        if (attachMenu) attachMenu.classList.remove('is-visible');
        if (attachBtn) attachBtn.classList.remove('is-active');
    };

    const toggle = () => {
        state.isOpen ? close() : open();
    };

    registerEvent(handle, 'click', (e) => {
        e.stopPropagation();
        if (document.body.classList.contains('onboarding-active')) {
            document.body.classList.remove('onboarding-active');
        }
        toggle();
    });

    if (closeBtn) {
        registerEvent(closeBtn, 'click', (e) => {
            e.stopPropagation();
            close();
        });
    }

    if (overlay) {
        registerEvent(overlay, 'click', (e) => {
            e.stopPropagation();
            close();
        });
    }

    registerEvent(document, 'keydown', (e) => {
        if (e.key === 'Escape' && state.isOpen) {
            close();
        }
    });

    // --------------------------------------------------
    // Attachment Dropdown Menus
    // --------------------------------------------------
    if (attachBtn && attachMenu) {
        registerEvent(attachBtn, 'click', (e) => {
            e.stopPropagation();
            const isMenuVisible = attachMenu.classList.toggle('is-visible');
            attachBtn.classList.toggle('is-active', isMenuVisible);
        });

        registerEvent(document, 'click', () => {
            attachMenu.classList.remove('is-visible');
            attachBtn.classList.remove('is-active');
        });

        registerEvent(attachMenu, 'click', (e) => {
            e.stopPropagation();
        });

        if (btnUploadImage && inputImage) {
            registerEvent(btnUploadImage, 'click', () => {
                inputImage.click();
                attachMenu.classList.remove('is-visible');
                attachBtn.classList.remove('is-active');
            });
        }

        if (btnUploadDoc && inputDoc) {
            registerEvent(btnUploadDoc, 'click', () => {
                inputDoc.click();
                attachMenu.classList.remove('is-visible');
                attachBtn.classList.remove('is-active');
            });
        }
    }

    // --------------------------------------------------
    // Online / Offline Status Detection
    // --------------------------------------------------
    function handleOnlineStatus() {
        if (navigator.onLine) {
            state.connection = 'Online';
            setStatus('Ready');
            showToast('Koneksi internet terhubung kembali!', 'success');
        } else {
            state.connection = 'Offline';
            setStatus('Offline');
            showToast('Koneksi internet terputus!', 'error');
        }
    }

    registerEvent(window, 'online', handleOnlineStatus);
    registerEvent(window, 'offline', handleOnlineStatus);

    // Initial check
    if (!navigator.onLine) {
        setStatus('Offline');
    }

    // --------------------------------------------------
    // Public API Binding (For outside control)
    // --------------------------------------------------
    window.AIAgentSidebar = {
        open,
        close,
        toggle,
        isOpen: () => state.isOpen,
        sendMessage: (text) => sendMessage(text),
        appendMessage: (sender, text, isMarkdown = true, attachments = []) => appendMessage(sender, text, isMarkdown, attachments),
        updateMessage: (id, text) => updateMessage(id, text),
        streamChunk: (id, chunk) => {
            const msg = state.messages.find(m => m.id === id);
            if (msg) {
                updateMessage(id, msg.text + chunk);
            }
        },
        finishMessage: (id) => setStatus('Ready'),
        showTyping,
        hideTyping,
        showThinking: () => setStatus('Thinking'),
        hideThinking: () => setStatus('Ready'),
        clearConversation: resetChat,
        resetChat,
        attachFile: (file) => attachFile(file),
        removeAttachment: (index) => removeAttachment(index),
        setStatus: (statusName) => setStatus(statusName),
        setConnection: (isConnected) => {
            state.connection = isConnected ? 'Online' : 'Offline';
            setStatus(isConnected ? 'Ready' : 'Offline');
        },
        scrollBottom,
        showToast,
        destroy: () => {
            _listeners.forEach(({ target, event, callback }) => {
                target.removeEventListener(event, callback);
            });
            console.log('AI Agent Sidebar destroyed cleanly.');
        }
    };

    console.log('AI Agent Sidebar initialized successfully.');
}
