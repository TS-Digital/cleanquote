/**
 * CleanQuote — Local proxy server
 *
 * Serves the static frontend and proxies AI requests to NVIDIA's API
 * server-side, avoiding browser CORS restrictions.
 *
 * Usage: node server.js
 */

'use strict';

const express = require('express');
const fetch   = require('node-fetch');
const path    = require('path');

const app  = express();
const PORT = 8080;

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const MODEL          = 'deepseek-ai/deepseek-v3-1-terminus';

// ─── MIDDLEWARE ───────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname)));

// ─── PROXY ENDPOINT ──────────────────────────────────────
app.post('/api/generate', async (req, res) => {
  const { apiKey, ...clientBody } = req.body;

  if (!apiKey) {
    console.error('[ERROR] No API key in request body');
    return res.status(400).json({ error: { message: 'No API key provided.' } });
  }

  // Build exact body — always enforce these values
  const nvidiaBody = {
    ...clientBody,
    model:      MODEL,
    stream:     false,
    max_tokens: 1024,
  };

  const requestHeaders = {
    'Content-Type':  'application/json',
    'Authorization': 'Bearer ' + apiKey,
  };

  // ── Log everything about the outgoing request ────────
  const rawRequestBody = JSON.stringify(nvidiaBody);

  console.log('\n══════════════════════════════════════════════════');
  console.log('  OUTGOING REQUEST TO NVIDIA');
  console.log('══════════════════════════════════════════════════');
  console.log('  URL   :', NVIDIA_API_URL);
  console.log('  Method: POST');
  console.log('  Headers:');
  console.log('    Content-Type :', 'application/json');
  console.log('    Authorization: Bearer ' + apiKey.slice(0, 12) + '…');
  console.log('  Body (exact JSON string on the wire):');
  console.log(rawRequestBody);
  console.log('  Parsed body fields:');
  console.log('    model     :', nvidiaBody.model);
  console.log('    stream    :', nvidiaBody.stream);
  console.log('    max_tokens:', nvidiaBody.max_tokens);
  console.log('    messages  :', nvidiaBody.messages?.length, 'message(s)');
  console.log('══════════════════════════════════════════════════\n');

  // ── Call NVIDIA API ──────────────────────────────────
  let nvidiaRes;
  try {
    nvidiaRes = await fetch(NVIDIA_API_URL, {
      method:  'POST',
      headers: requestHeaders,
      body:    rawRequestBody,
    });
  } catch (err) {
    console.error('[ERROR] Network/DNS error reaching NVIDIA:', err.message);
    return res.status(502).json({
      error: { message: 'Could not reach NVIDIA API: ' + err.message }
    });
  }

  // ── Read and log the full response ───────────────────
  const rawResponseBody = await nvidiaRes.text();

  console.log('══════════════════════════════════════════════════');
  console.log('  NVIDIA RESPONSE');
  console.log('══════════════════════════════════════════════════');
  console.log('  Status :', nvidiaRes.status, nvidiaRes.statusText);
  console.log('  Headers:', JSON.stringify(
    Object.fromEntries(nvidiaRes.headers.entries()), null, 2
  ));
  console.log('  Body (raw):');
  console.log(rawResponseBody);
  console.log('══════════════════════════════════════════════════\n');

  // ── Return error to browser if NVIDIA returned one ───
  if (!nvidiaRes.ok) {
    let errMsg = `NVIDIA API error (${nvidiaRes.status})`;
    try {
      const errJson = JSON.parse(rawResponseBody);
      errMsg = errJson.message
            || errJson.detail
            || errJson.error?.message
            || errMsg;
    } catch {}
    return res.status(nvidiaRes.status).json({ error: { message: errMsg } });
  }

  // ── Forward successful response to browser ───────────
  res.setHeader('Content-Type', 'application/json');
  res.status(200).send(rawResponseBody);
});

// ─── START ────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('  ══════════════════════════════════════════');
  console.log('   CleanQuote is running');
  console.log('  ══════════════════════════════════════════');
  console.log('');
  console.log('  App URL  :', 'http://localhost:' + PORT);
  console.log('  API URL  :', NVIDIA_API_URL);
  console.log('  Model    :', MODEL);
  console.log('  Stream   : false');
  console.log('  Max toks : 1024');
  console.log('');
  console.log('  Stop: Ctrl+C');
  console.log('');
});
