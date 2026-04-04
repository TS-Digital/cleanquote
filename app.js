/* =========================================================
   CleanQuote — app.js
   Handles navigation, API calls, and tool logic.
   Uses NVIDIA NIM API (OpenAI-compatible, direct from browser).
   ========================================================= */

'use strict';

const API_URL   = 'https://integrate.api.nvidia.com/v1/chat/completions';
const MODEL     = 'meta/llama-3.1-70b-instruct';
const API_KEY_STORAGE = 'cleanquote_nvidia_key';

// ─── NAVIGATION ──────────────────────────────────────────

const pages = ['home', 'quote', 'invoice', 'message'];

function showPage(name) {
  pages.forEach(id => {
    const el = document.getElementById('page-' + id);
    if (el) el.style.display = (id === name) ? '' : 'none';
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Show first-run banner if no API key is set
  if (!getApiKey()) {
    showFirstRunBanner();
  }
}

// ─── API KEY MANAGEMENT ───────────────────────────────────

function getApiKey() {
  return localStorage.getItem(API_KEY_STORAGE) || '';
}

function showApiKeyModal() {
  const modal = document.getElementById('api-modal');
  const input = document.getElementById('api-key-input');
  input.value = getApiKey();
  clearApiKeyStatus();
  modal.style.display = 'flex';
  setTimeout(() => input.focus(), 100);
}

function closeApiKeyModal() {
  document.getElementById('api-modal').style.display = 'none';
}

function saveApiKey() {
  const val = document.getElementById('api-key-input').value.trim();
  if (!val) {
    showApiKeyStatus('Please enter your API key.', 'error');
    return;
  }
  if (!val.startsWith('nvapi-')) {
    showApiKeyStatus('That doesn\'t look like an NVIDIA API key. It should start with "nvapi-".', 'error');
    return;
  }
  localStorage.setItem(API_KEY_STORAGE, val);
  showApiKeyStatus('API key saved successfully! You can now use all CleanQuote tools.', 'success');
  setTimeout(() => {
    closeApiKeyModal();
    dismissBanner();
  }, 1500);
}

function showApiKeyStatus(msg, type) {
  const el = document.getElementById('api-key-status');
  el.textContent = msg;
  el.className = 'api-key-status ' + type;
  el.style.display = 'block';
}

function clearApiKeyStatus() {
  const el = document.getElementById('api-key-status');
  el.style.display = 'none';
  el.textContent = '';
  el.className = 'api-key-status';
}

function toggleKeyVisibility() {
  const input = document.getElementById('api-key-input');
  const btn = document.querySelector('.toggle-visibility');
  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = 'Hide';
  } else {
    input.type = 'password';
    btn.textContent = 'Show';
  }
}

// ─── FIRST RUN BANNER ────────────────────────────────────

function showFirstRunBanner() {
  const banner = document.getElementById('first-run-banner');
  if (banner) banner.style.display = 'flex';
}

function dismissBanner() {
  const banner = document.getElementById('first-run-banner');
  if (banner) banner.style.display = 'none';
}

// Close modal on overlay click
document.getElementById('api-modal').addEventListener('click', function(e) {
  if (e.target === this) closeApiKeyModal();
});

// ─── NVIDIA NIM API CALL (streaming, OpenAI-compatible) ──

async function streamClaude({ systemPrompt, userPrompt, outputEl, onDone }) {
  const apiKey = getApiKey();

  if (!apiKey) {
    showApiKeyModal();
    throw new Error('No API key set. Please add your NVIDIA API key in Settings.');
  }

  outputEl.textContent = '';
  outputEl.classList.add('streaming');

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey,
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2048,
      stream: true,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user',   content: userPrompt   }
      ]
    })
  });

  if (!response.ok) {
    let errMsg = `API error (${response.status})`;
    try {
      const errData = await response.json();
      if (errData.error?.message) errMsg = errData.error.message;
      if (response.status === 401) errMsg = 'Invalid API key. Please check your key in API Settings.';
      if (response.status === 429) errMsg = 'Too many requests. Please wait a moment and try again.';
    } catch {}
    throw new Error(errMsg);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop(); // keep incomplete last line

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (data === '[DONE]') break;

      try {
        const parsed = JSON.parse(data);
        const token = parsed.choices?.[0]?.delta?.content;
        if (token) {
          outputEl.textContent += token;
          // Auto-scroll result panel
          outputEl.scrollTop = outputEl.scrollHeight;
        }
      } catch {}
    }
  }

  outputEl.classList.remove('streaming');
  if (onDone) onDone(outputEl.textContent);
}

// ─── COPY TO CLIPBOARD ───────────────────────────────────

function copyResult(elementId) {
  const el = document.getElementById(elementId);
  if (!el || !el.textContent.trim()) return;

  navigator.clipboard.writeText(el.textContent).then(() => {
    showCopyToast('Copied to clipboard!');
  }).catch(() => {
    // Fallback for older browsers
    const ta = document.createElement('textarea');
    ta.value = el.textContent;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showCopyToast('Copied to clipboard!');
  });
}

function showCopyToast(msg) {
  let toast = document.querySelector('.copy-success');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'copy-success';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('visible');
  setTimeout(() => toast.classList.remove('visible'), 2200);
}

// ─── SHARED: SET FORM LOADING STATE ──────────────────────

function setLoading(formId, isLoading) {
  const btn = document.querySelector(`#${formId} button[type="submit"]`);
  if (!btn) return;
  const textEl = btn.querySelector('.btn-text');
  const loadEl = btn.querySelector('.btn-loading');
  btn.disabled = isLoading;
  if (textEl) textEl.style.display = isLoading ? 'none' : '';
  if (loadEl) loadEl.style.display = isLoading ? '' : 'none';
}

function showError(containerId, message) {
  const container = document.getElementById(containerId);
  if (!container) return;

  // Remove existing error
  const existing = container.querySelector('.error-box');
  if (existing) existing.remove();

  const box = document.createElement('div');
  box.className = 'error-box';
  box.innerHTML = `<strong>Something went wrong</strong>${escapeHtml(message)}`;
  container.appendChild(box);
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ─── TOOL 1: QUOTE GENERATOR ─────────────────────────────

async function generateQuote(event) {
  event.preventDefault();

  const business  = document.getElementById('q-business').value.trim();
  const customer  = document.getElementById('q-customer').value.trim();
  const location  = document.getElementById('q-location').value.trim();
  const property  = document.getElementById('q-property').value;
  const bedrooms  = document.getElementById('q-bedrooms').value;
  const frequency = document.getElementById('q-frequency').value;
  const rate      = document.getElementById('q-rate').value;
  const notes     = document.getElementById('q-notes').value.trim();

  const checkedServices = [...document.querySelectorAll('input[name="services"]:checked')]
    .map(cb => cb.value);

  if (checkedServices.length === 0) {
    alert('Please select at least one service.');
    return;
  }

  // Remove old error
  const formEl = document.getElementById('quote-form');
  const oldErr = formEl.querySelector('.error-box');
  if (oldErr) oldErr.remove();

  setLoading('quote-form', true);

  const resultPanel = document.getElementById('quote-result');
  const outputEl    = document.getElementById('quote-output');

  resultPanel.style.display = 'block';
  outputEl.innerHTML = '<div class="result-empty">Generating your quote…</div>';

  const serviceList = checkedServices.join(', ');
  const rateText    = rate ? `Hourly rate: £${rate}` : '';
  const locationText = location ? `Location: ${location}` : '';
  const notesText   = notes ? `Special notes / requirements: ${notes}` : '';

  const systemPrompt = `You are a professional assistant helping self-employed UK cleaning business owners create quotes.
Write clear, professional, and friendly quotes that UK customers would trust.
Use British English spelling. Do not use markdown formatting like asterisks or hash symbols.
Structure the quote clearly with sections. Include the business name and customer name prominently.
If no hourly rate is given, suggest the quote be discussed and leave a placeholder.
Keep it concise — no waffle. The quote should look professional if printed or sent by email.`;

  const userPrompt = `Please write a professional cleaning quote with the following details:

Business name: ${business}
Customer name: ${customer}
${locationText}
Property: ${property} with ${bedrooms}
Services requested: ${serviceList}
Cleaning frequency: ${frequency}
${rateText}
${notesText}

Include:
- A brief professional introduction addressed to the customer
- A clear list of services included in the quote
- Pricing section (use the hourly rate to estimate a price if given, otherwise leave a clear placeholder like [£XX.XX])
- Frequency and schedule notes
- What is and isn't included
- How to accept the quote / next steps
- Your contact name at the bottom

Write it ready to copy and send.`;

  try {
    await streamClaude({ systemPrompt, userPrompt, outputEl });
  } catch (err) {
    outputEl.innerHTML = '';
    resultPanel.style.display = 'none';
    showError('quote-form', err.message);
  } finally {
    setLoading('quote-form', false);
  }
}

// ─── TOOL 2: INVOICE GENERATOR ───────────────────────────

async function generateInvoice(event) {
  event.preventDefault();

  const business = document.getElementById('i-business').value.trim();
  const phone    = document.getElementById('i-phone').value.trim();
  const email    = document.getElementById('i-email').value.trim();
  const customer = document.getElementById('i-customer').value.trim();
  const invNum   = document.getElementById('i-invnum').value.trim();
  const address  = document.getElementById('i-address').value.trim();
  const date     = document.getElementById('i-date').value;
  const services = document.getElementById('i-services').value.trim();
  const amount   = document.getElementById('i-amount').value;
  const due      = document.getElementById('i-due').value;
  const payment  = document.getElementById('i-payment').value;
  const bank     = document.getElementById('i-bank').value.trim();

  const formEl = document.getElementById('invoice-form');
  const oldErr = formEl.querySelector('.error-box');
  if (oldErr) oldErr.remove();

  setLoading('invoice-form', true);

  const resultPanel = document.getElementById('invoice-result');
  const outputEl    = document.getElementById('invoice-output');

  resultPanel.style.display = 'block';
  outputEl.innerHTML = '<div class="result-empty">Generating your invoice…</div>';

  const dateFormatted = date ? formatDate(date) : '[Date of service]';
  const dueFormatted  = due  ? formatDate(due)  : '[Payment due date]';
  const invNumText    = invNum || '[Invoice number]';
  const phoneText     = phone ? `Phone: ${phone}` : '';
  const emailText     = email ? `Email: ${email}` : '';
  const addressText   = address ? `Customer address: ${address}` : '';
  const bankText      = bank ? `Payment details: ${bank}` : '';

  const systemPrompt = `You are a professional assistant helping self-employed UK cleaning business owners create invoices.
Write clear, professional invoices formatted for easy reading.
Use British English. Do not use markdown formatting (no asterisks, no hash symbols for headings).
Use plain text formatting — you can use spacing, dashes, and capitalisation to create structure.
The invoice should look professional if printed or pasted into an email or message.`;

  const userPrompt = `Please write a professional cleaning invoice with these details:

BUSINESS / SENDER:
Business name: ${business}
${phoneText}
${emailText}

CUSTOMER / RECIPIENT:
Customer name: ${customer}
${addressText}

INVOICE DETAILS:
Invoice number: ${invNumText}
Date of service: ${dateFormatted}
Payment due by: ${dueFormatted}

SERVICES PROVIDED:
${services}

AMOUNT DUE: £${parseFloat(amount).toFixed(2)}

PAYMENT:
Preferred method: ${payment}
${bankText}

Format this as a clean, professional invoice. Include:
- Header with invoice number and your business name
- Clear "From" and "To" sections
- Service description
- Total amount clearly shown
- Payment instructions
- A polite thank-you at the end
- Note that this is not a VAT invoice (since this is a self-employed cleaner)

Write it ready to copy, print, or send.`;

  try {
    await streamClaude({ systemPrompt, userPrompt, outputEl });
  } catch (err) {
    outputEl.innerHTML = '';
    resultPanel.style.display = 'none';
    showError('invoice-form', err.message);
  } finally {
    setLoading('invoice-form', false);
  }
}

// ─── TOOL 3: MESSAGE WRITER ───────────────────────────────

async function generateMessage(event) {
  event.preventDefault();

  const business = document.getElementById('m-business').value.trim();
  const customer = document.getElementById('m-customer').value.trim();
  const msgType  = document.getElementById('m-type').value;
  const format   = document.querySelector('input[name="m-format"]:checked').value;
  const details  = document.getElementById('m-details').value.trim();
  const tone     = document.getElementById('m-tone').value;

  const formEl = document.getElementById('message-form');
  const oldErr = formEl.querySelector('.error-box');
  if (oldErr) oldErr.remove();

  setLoading('message-form', true);

  const resultPanel = document.getElementById('message-result');
  const outputEl    = document.getElementById('message-output');

  resultPanel.style.display = 'block';
  outputEl.innerHTML = '<div class="result-empty">Writing your message…</div>';

  const detailsText = details ? `Additional details: ${details}` : '';

  // Adjust length guidance by format
  const lengthGuidance = format === 'text message (SMS)'
    ? 'Keep it brief — suitable for a text message (under 160 characters if possible, or a short multi-part text). No subject line needed.'
    : format === 'email'
    ? 'Write it as a complete email with a subject line, greeting, body, and sign-off.'
    : 'Write it as a short, warm WhatsApp message. No subject line needed. Can use line breaks for readability.';

  const systemPrompt = `You are a professional writing assistant helping self-employed UK cleaning business owners communicate with their customers.
Write ${tone} messages using natural British English. Sound human, not corporate.
Do not use hollow filler phrases like "I hope this message finds you well." Get straight to the point but remain polite.
${lengthGuidance}
Do not use markdown formatting. Keep it genuine and professional.`;

  const userPrompt = `Please write a ${format} for the following situation:

Your business: ${business}
Customer name: ${customer}
Message type: ${msgType}
Tone: ${tone}
${detailsText}

Write just the message, ready to copy and send. Do not add any commentary or explanation.`;

  try {
    await streamClaude({ systemPrompt, userPrompt, outputEl });
  } catch (err) {
    outputEl.innerHTML = '';
    resultPanel.style.display = 'none';
    showError('message-form', err.message);
  } finally {
    setLoading('message-form', false);
  }
}

// ─── UTILITIES ───────────────────────────────────────────

function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

// ─── INIT ─────────────────────────────────────────────────

(function init() {
  // Set today's date as default for invoice date fields
  const today = new Date().toISOString().split('T')[0];
  const dateEl = document.getElementById('i-date');
  const dueEl  = document.getElementById('i-due');
  if (dateEl && !dateEl.value) dateEl.value = today;
  if (dueEl  && !dueEl.value) {
    // Default due date = 7 days from today
    const due = new Date();
    due.setDate(due.getDate() + 7);
    dueEl.value = due.toISOString().split('T')[0];
  }

  // Show first-run banner if no API key
  if (!getApiKey()) {
    showFirstRunBanner();
  }

  // Close modal on Escape key
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      const modal = document.getElementById('api-modal');
      if (modal && modal.style.display !== 'none') closeApiKeyModal();
    }
  });

  // Save API key on Enter in the input
  document.getElementById('api-key-input').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') saveApiKey();
  });
})();
