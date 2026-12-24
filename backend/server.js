/**
 * School Manager — Optional Auto WhatsApp & SMS Server (Zero Dependencies, Node 18+)
 *
 * Supports:
 *  - SEND_MODE=dry-run    (default: logs messages safely for testing)
 *  - SEND_MODE=whatsapp   (Official Meta WhatsApp Business Cloud API)
 *  - SEND_MODE=twilio-sms (Twilio SMS API)
 */
import http from 'node:http';

const PORT = Number(process.env.PORT || 3000);
const API_SECRET_KEY = process.env.API_SECRET_KEY || '';
const SEND_MODE = process.env.SEND_MODE || 'dry-run';

const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN || '';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || '';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || '';
const TWILIO_FROM_NUMBER = process.env.TWILIO_FROM_NUMBER || '';

function sendJson(res, code, data) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-api-key'
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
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
    })
  });
  const data = await res.json();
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
    body: form
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Twilio HTTP ${res.status}`);
  return data;
}

async function dispatchOne(msg) {
  const digits = String(msg.phone || '').replace(/\D/g, '');
  if (!digits) return { studentId: msg.studentId, ok: false, error: 'Missing phone number' };

  if (SEND_MODE === 'dry-run') {
    console.log(`[DRY-RUN] -> +${digits} (${msg.studentName}): ${msg.text}`);
    return { studentId: msg.studentId, ok: true, channel: 'DryRun' };
  }
  if (SEND_MODE === 'whatsapp') {
    await sendWhatsAppCloud(digits, msg.text);
    return { studentId: msg.studentId, ok: true, channel: 'WhatsApp API' };
  }
  if (SEND_MODE === 'twilio-sms') {
    await sendTwilioSMS(digits, msg.text);
    return { studentId: msg.studentId, ok: true, channel: 'SMS API' };
  }
  return { studentId: msg.studentId, ok: false, error: `Unknown SEND_MODE: ${SEND_MODE}` };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 200, { ok: true });

  if (req.url === '/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, mode: SEND_MODE });
  }

  if (req.url === '/api/send-absent' && req.method === 'POST') {
    if (API_SECRET_KEY && req.headers['x-api-key'] !== API_SECRET_KEY) {
      return sendJson(res, 401, { error: 'Invalid x-api-key' });
    }
    try {
      const body = await readBody(req);
      const list = Array.isArray(body.messages) ? body.messages : [];
      const results = [];
      for (const msg of list) {
        try {
          results.push(await dispatchOne(msg));
        } catch (err) {
          results.push({ studentId: msg.studentId, ok: false, error: err.message });
        }
      }
      const sent = results.filter((r) => r.ok).length;
      return sendJson(res, 200, { ok: true, mode: SEND_MODE, sent, total: list.length, results });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Bad request' });
    }
  }

  return sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`School Manager Auto-Sender running on http://localhost:${PORT} (mode: ${SEND_MODE})`);
});
