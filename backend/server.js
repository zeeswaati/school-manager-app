/**
 * School Manager — Optional Auto WhatsApp & SMS Server (Zero Dependencies, Node 18+)
 *
 * Supports:
 *  - SEND_MODE=dry-run    (default: logs messages safely for testing)
 *  - SEND_MODE=whatsapp   (Official Meta WhatsApp Business Cloud API)
 *  - SEND_MODE=twilio-sms (Twilio SMS API)
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.PORT || 3000);
const API_SECRET_KEY = process.env.API_SECRET_KEY || '';
const SEND_MODE = process.env.SEND_MODE || 'dry-run';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB
const MAX_BATCH_SIZE = 200;
const REQUEST_TIMEOUT_MS = 15000;

const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN || '';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || '';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || '';
const TWILIO_FROM_NUMBER = process.env.TWILIO_FROM_NUMBER || '';

/** Normalize phone numbers (defaults Pakistani 03xxxxxxxxx to 923xxxxxxxxx). */
export function normalizePhoneDigits(phone, defaultCountryCode = '92') {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0') && d.length >= 10) d = defaultCountryCode + d.slice(1);
  else if (d.length === 10 && d.startsWith('3')) d = defaultCountryCode + d;
  return d;
}

function timingSafeEquals(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sendJson(res, code, data, corsOrigin = CORS_ORIGIN) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': corsOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-api-key',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const err = new Error('Request payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8') || '{}';
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON body');
    err.statusCode = 400;
    throw err;
  }
}

async function sendWhatsAppCloud(toDigits, text) {
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    throw new Error('Missing WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID');
  }
  const url = `https://graph.facebook.com/v20.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: toDigits,
      type: 'text',
      text: { body: text }
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `Meta API HTTP ${res.status}`);
  return data;
}

async function sendTwilioSMS(toDigits, text) {
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM_NUMBER) {
    throw new Error('Missing Twilio environment variables');
  }
  const to = toDigits.startsWith('+') ? toDigits : `+${toDigits}`;
  const url = `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`;
  const form = new URLSearchParams({ To: to, From: TWILIO_FROM_NUMBER, Body: text });
  const auth = Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64');
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: form,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Twilio HTTP ${res.status}`);
  return data;
}

export function createAppServer(opts = {}) {
  const apiKey = opts.apiSecretKey ?? API_SECRET_KEY;
  const sendMode = opts.sendMode ?? SEND_MODE;
  const corsOrigin = opts.corsOrigin ?? CORS_ORIGIN;

  async function dispatchOne(msg) {
    const digits = normalizePhoneDigits(msg?.phone || msg?.rawPhone || '');
    const text = String(msg?.text || '').trim();
    if (!digits || digits.length < 10) {
      return { studentId: msg?.studentId, ok: false, error: 'Invalid or missing phone number' };
    }
    if (!text) {
      return { studentId: msg?.studentId, ok: false, error: 'Message text is required' };
    }

    if (sendMode === 'dry-run') {
      console.log(`[DRY-RUN] -> +${digits} (${msg?.studentName || 'Student'}): ${text}`);
      return { studentId: msg?.studentId, ok: true, channel: 'DryRun' };
    }
    if (sendMode === 'whatsapp') {
      await sendWhatsAppCloud(digits, text);
      return { studentId: msg?.studentId, ok: true, channel: 'WhatsApp API' };
    }
    if (sendMode === 'twilio-sms') {
      await sendTwilioSMS(digits, text);
      return { studentId: msg?.studentId, ok: true, channel: 'SMS API' };
    }
    return { studentId: msg?.studentId, ok: false, error: `Unknown SEND_MODE: ${sendMode}` };
  }

  return http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') return sendJson(res, 200, { ok: true }, corsOrigin);

      const pathname = new URL(req.url || '/', 'http://localhost').pathname;

      if (pathname === '/health' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, mode: sendMode }, corsOrigin);
      }

      if (pathname === '/api/send-absent' && req.method === 'POST') {
        // Fail closed when live sending modes are enabled without an API key
        if (sendMode !== 'dry-run' && !apiKey) {
          return sendJson(res, 503, { error: 'Server API_SECRET_KEY must be configured for live sending' }, corsOrigin);
        }
        if (apiKey && !timingSafeEquals(req.headers['x-api-key'], apiKey)) {
          return sendJson(res, 401, { error: 'Invalid x-api-key' }, corsOrigin);
        }

        const body = await readBody(req);
        const list = Array.isArray(body.messages) ? body.messages : [];
        if (list.length > MAX_BATCH_SIZE) {
          return sendJson(res, 400, { error: `Batch size exceeds limit (${MAX_BATCH_SIZE})` }, corsOrigin);
        }

        const results = [];
        for (const msg of list) {
          try {
            results.push(await dispatchOne(msg));
          } catch (err) {
            results.push({ studentId: msg?.studentId, ok: false, error: err.message });
          }
        }
        const sent = results.filter((r) => r.ok).length;
        return sendJson(res, 200, { ok: true, mode: sendMode, sent, total: list.length, results }, corsOrigin);
      }

      return sendJson(res, 404, { error: 'Not found' }, corsOrigin);
    } catch (err) {
      const code = err?.statusCode || 500;
      return sendJson(res, code, { error: err?.message || 'Internal server error' }, corsOrigin);
    }
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const server = createAppServer();
  server.on('error', (err) => {
    console.error('Server error:', err.message);
    process.exitCode = 1;
  });
  server.listen(PORT, () => {
    console.log(`School Manager Auto-Sender running on http://localhost:${PORT} (mode: ${SEND_MODE})`);
  });
}
