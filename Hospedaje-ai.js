/* =========================================================================
   HOSPEDAJE-AI.JS · ASISTENTE IA HOSPEDAJE HATUN D KAMSES (ES / EN)
   Conecta con Supabase Edge Function (dental-ai-chat) + Respaldo local
   ========================================================================= */

(function () {
    const WA_NUMBER = '51998401685';
    const EDGE_FN_NAME = 'dental-ai-chat';

    const getCurrentLang = () => {
        if (typeof getLang === 'function') return getLang();
        return (localStorage.getItem('hdk_lang') || 'es') === 'en' ? 'en' : 'es';
    };

    const getSupabase = () => {
        if (typeof supabaseClient !== 'undefined' && supabaseClient) return supabaseClient;
        if (window.dfSb) return window.dfSb;
        const url = window.DF_SUPABASE_URL || 'https://ykzpygwqiffivqywtepi.supabase.co';
        const key = window.DF_SUPABASE_ANON_KEY || 'sb_publishable_Ok9aFtT8EN4jiRPW9Hl95A_xGH7Uaqj';
        if (window.supabase && url && key) {
            window.dfSb = window.supabase.createClient(url, key);
            return window.dfSb;
        }
        return null;
    };

    const chatHistory = [];
    let isSending = false;

    const escapeHtml = (str) => String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const formatReplyHtml = (text) => escapeHtml(text)
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>');

    function getMessagesContainer() {
        return (
            document.getElementById('ai-messages') ||
            document.getElementById('ai-chat-messages') ||
            document.getElementById('hdk-chat-messages') ||
            document.querySelector('#ai-chat-box [data-chat-messages]')
        );
    }

    function getInputElement() {
        return (
            document.getElementById('ai-input') ||
            document.getElementById('ai-chat-input') ||
            document.getElementById('hdk-chat-input') ||
            document.querySelector('#ai-chat-box input[type="text"], #ai-chat-box textarea')
        );
    }

    function appendMessage(role, text) {
        const box = getMessagesContainer();
        if (!box) return;

        const isUser = role === 'user';
        const wrap = document.createElement('div');
        wrap.className = isUser ? 'flex justify-end' : 'flex justify-start';

        const bubble = document.createElement('div');
        bubble.className = isUser
            ? 'max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2.5 text-xs sm:text-[13px] bg-obsidian text-white shadow-sm'
            : 'max-w-[88%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs sm:text-[13px] bg-white border border-line text-ink leading-relaxed';

        bubble.innerHTML = isUser ? escapeHtml(text) : formatReplyHtml(text);
        wrap.appendChild(bubble);
        box.appendChild(wrap);
        box.scrollTop = box.scrollHeight;
    }

    function showTyping(show) {
        const box = getMessagesContainer();
        if (!box) return;
        let el = document.getElementById('hdk-ai-typing');
        if (show) {
            if (el) return;
            el = document.createElement('div');
            el.id = 'hdk-ai-typing';
            el.className = 'flex justify-start';
            const lang = getCurrentLang();
            el.innerHTML = `<div class="rounded-2xl px-3.5 py-2 text-xs bg-white border border-line text-muted italic">${
                lang === 'en' ? 'Hatun D Kamses AI is typing...' : 'Hatun D Kamses AI está escribiendo...'
            }</div>`;
            box.appendChild(el);
            box.scrollTop = box.scrollHeight;
        } else if (el) {
            el.remove();
        }
    }

    function fallbackLocalReply(userText, lang) {
        if (typeof window.getHdkLocalReply === 'function') {
            return window.getHdkLocalReply(userText, lang);
        }
        const t = String(userText || '').toLowerCase();
        const isEn = lang === 'en';
        if (/(precio|tarifa|costo|cuanto|price|rate|room|habitacion)/.test(t)) {
            return isEn
                ? 'Reference nightly rates at **Hospedaje Hatun D Kamses**: Single **S/ 60**, Double **S/ 85**, Twin **S/ 95**, Triple **S/ 120**, Quad **S/ 145**. WhatsApp: **+51 998 401 685**.'
                : 'Tarifas referenciales en **Hospedaje Hatun D Kamses**: Simple **S/ 60**, Matrimonial **S/ 85**, Doble **S/ 95**, Triple **S/ 120**, Cuádruple **S/ 145**. WhatsApp: **+51 998 401 685**.';
        }
        return isEn
            ? `Welcome to **Hospedaje Hatun D Kamses** (58 22B, Campamento, San Ramón). Check-in from 2:00 PM. WhatsApp: **+${WA_NUMBER}**.`
            : `Bienvenido a **Hospedaje Hatun D Kamses** (58 22B, Campamento, San Ramón). Check-in desde 2:00 PM. WhatsApp: **+${WA_NUMBER}**.`;
    }

    async function requestAIReply(lang) {
        const sb = getSupabase();
        const lastUserText = [...chatHistory].reverse().find(m => m.role === 'user')?.text || '';

        if (sb && sb.functions) {
            try {
                const { data, error } = await sb.functions.invoke(EDGE_FN_NAME, {
                    body: {
                        messages: chatHistory.slice(-12),
                        lang
                    }
                });
                if (!error && data && typeof data.reply === 'string' && data.reply.trim()) {
                    return data.reply.trim();
                }
                if (error) console.warn('Supabase function error:', error);
            } catch (err) {
                console.warn('Hospedaje-ai.js: respaldo local activado.', err);
            }
        }
        return fallbackLocalReply(lastUserText, lang);
    }

    // Función pública compatible con cualquier script en index.html
    window.askHospedajeAI = async function (userText, lang) {
        const currentLang = lang || getCurrentLang();
        const text = String(userText || '').trim();
        if (!text) return '';
        chatHistory.push({ role: 'user', text });
        const reply = await requestAIReply(currentLang);
        chatHistory.push({ role: 'assistant', text: reply });
        return reply;
    };

    async function sendChatMessage(customText) {
        if (isSending) return;
        const input = getInputElement();
        const text = String(customText ?? input?.value ?? '').trim();
        if (!text) return;

        const lang = getCurrentLang();
        if (input && customText === undefined) input.value = '';

        chatHistory.push({ role: 'user', text });
        appendMessage('user', text);

        isSending = true;
        showTyping(true);

        try {
            const reply = await requestAIReply(lang);
            chatHistory.push({ role: 'assistant', text: reply });
            showTyping(false);
            appendMessage('assistant', reply);
        } finally {
            isSending = false;
        }
    }

    function updateChatGreetingForLang() {
        const box = getMessagesContainer();
        if (!box) return;
        const lang = getCurrentLang();

        if (chatHistory.length === 0) {
            box.innerHTML = '';
            const greeting = lang === 'en'
                ? `Hi! I'm **Hatun D Kamses AI** in San Ramón. Ask me about **rooms & rates**, **WiFi & Cable TV**, **check-in**, or **WhatsApp (+51 998 401 685)**.`
                : `¡Hola! Soy **Hatun D Kamses AI** en San Ramón. Pregúntame por **habitaciones y tarifas**, **WiFi y TV Cable**, **check-in** o **WhatsApp (+51 998 401 685)**.`;
            appendMessage('assistant', greeting);
        }
    }

    function bindChatUI() {
        const form =
            document.getElementById('ai-form') ||
            document.getElementById('ai-chat-form') ||
            document.querySelector('#ai-chat-box form');
        const sendBtn = document.getElementById('ai-chat-send');
        const input = getInputElement();

        if (form && !form.dataset.hdkBound) {
            form.dataset.hdkBound = '1';
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                sendChatMessage();
            });
        }

        if (sendBtn && !sendBtn.dataset.hdkBound) {
            sendBtn.dataset.hdkBound = '1';
            sendBtn.addEventListener('click', () => sendChatMessage());
        }

        if (input && !input.dataset.hdkBound) {
            input.dataset.hdkBound = '1';
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendChatMessage();
                }
            });
        }

        document.querySelectorAll('[data-ai-prompt]').forEach((btn) => {
            if (btn.dataset.hdkBound) return;
            btn.dataset.hdkBound = '1';
            btn.addEventListener('click', () => {
                const lang = getCurrentLang();
                const promptText = lang === 'en' && btn.dataset.aiPromptEn
                    ? btn.dataset.aiPromptEn
                    : btn.dataset.aiPrompt;
                sendChatMessage(promptText);
            });
        });

        updateChatGreetingForLang();
    }

    const prevLangHook = window.onHdkLangChange;
    window.onHdkLangChange = function () {
        if (typeof prevLangHook === 'function') prevLangHook();
        updateChatGreetingForLang();
    };

    window.sendHdkAiMessage = sendChatMessage;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindChatUI);
    } else {
        bindChatUI();
    }
})();
