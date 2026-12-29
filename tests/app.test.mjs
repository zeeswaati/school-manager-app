import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createAppServer, normalizePhoneDigits } from '../backend/server.js';

const require = createRequire(import.meta.url);
const U = require('../utils.js');

test('esc escapes HTML special characters', () => {
  assert.equal(U.esc(`<script>"x'&</script>`), '&lt;script&gt;&quot;x&#39;&amp;&lt;/script&gt;');
  assert.equal(U.esc(null), '');
});

test('safeUrl allows only http and https URLs', () => {
  assert.equal(U.safeUrl('https://chat.whatsapp.com/ABC123'), 'https://chat.whatsapp.com/ABC123');
  assert.equal(U.safeUrl('http://example.com/path'), 'http://example.com/path');
  assert.equal(U.safeUrl('javascript:alert(1)'), '');
  assert.equal(U.safeUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(U.safeUrl('not a url'), '');
  assert.equal(U.safeUrl(''), '');
});

test('csvCell escapes quotes/commas and neutralizes formula injection', () => {
  assert.equal(U.csvCell('hello, world'), '"hello, world"');
  assert.equal(U.csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(U.csvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(U.csvCell('+cmd|calc'), "'+cmd|calc");
});

test('phone normalization and PK mobile validation', () => {
  assert.equal(U.normalizeWA('0300-1234567', '92'), '923001234567');
  assert.equal(U.normalizeWA('3001234567', '92'), '923001234567');
  assert.equal(U.normalizeWA('00923001234567', '92'), '923001234567');
  assert.equal(U.normalizeWA('', '92'), '');
  assert.equal(U.normalizeSMS('+92 300-1234567'), '+923001234567');
  assert.equal(U.isValidPKMobile('03001234567'), true);
  assert.equal(U.isValidPKMobile('+92 300-1234567'), true);
  assert.equal(U.isValidPKMobile('923001234567'), true);
  assert.equal(U.isValidPKMobile('12345'), false);
  assert.equal(normalizePhoneDigits('0321-7654321'), '923217654321');
});

test('parseFirebaseConfig handles JSON and JS object literals without eval', () => {
  const fromJson = U.parseFirebaseConfig('{"apiKey":"abc","projectId":"proj"}');
  assert.deepEqual(fromJson, { apiKey: 'abc', projectId: 'proj' });

  const fromJs = U.parseFirebaseConfig(`const firebaseConfig = {
    // copied from console
    apiKey: 'abc123',
    projectId: 'my-school',
  };`);
  assert.equal(fromJs.apiKey, 'abc123');
  assert.equal(fromJs.projectId, 'my-school');

  assert.throws(() => U.parseFirebaseConfig('{"apiKey":"only-key"}'), /projectId/);
  assert.throws(() => U.parseFirebaseConfig(''), /Paste Firebase/);
});

test('fee summary, overrides, waivers, and admission month logic', () => {
  const student = { id: 's1', name: 'Ali', className: 'Class 1', monthlyFee: 3000, admissionMonth: '2026-03' };
  const state = {
    students: [student],
    fees: [
      { id: 'f1', studentId: 's1', month: '2026-03', amount: 3000, date: '2026-03-05' },
      { id: 'f2', studentId: 's1', month: '2026-04', amount: 1500, date: '2026-04-05' }
    ],
    feeOverrides: {
      s1: { '2026-05': 0, '2026-06': 4000 }
    }
  };

  assert.equal(U.getFeeSummary(state, student, '2026-02', '2026-06').status, 'N/A');
  assert.equal(U.getFeeSummary(state, student, '2026-03', '2026-06').status, 'Paid');
  assert.equal(U.getFeeSummary(state, student, '2026-04', '2026-06').status, 'Partial');
  assert.equal(U.getFeeSummary(state, student, '2026-04', '2026-06').balance, 1500);
  assert.equal(U.getFeeSummary(state, student, '2026-05', '2026-06').status, 'Waived');
  assert.equal(U.getFeeSummary(state, student, '2026-06', '2026-06').total, 4000);
  assert.equal(U.getFeeSummary(state, student, '2026-07', '2026-06').status, 'Upcoming');

  const dues = U.getDues(state, student, '2026-06');
  assert.equal(dues.total, 5500); // Apr (1500) + Jun (4000)
});

test('getDues tracks arrears older than 12 months', () => {
  const student = { id: 's1', name: 'Sara', className: 'Class 2', monthlyFee: 2000, admissionMonth: '2025-01' };
  const state = { students: [student], fees: [], feeOverrides: {} };
  const dues = U.getDues(state, student, '2026-06'); // 18 months * 2000
  assert.equal(dues.months.length, 18);
  assert.equal(dues.total, 36000);
});

test('hisabData and registerRows handle missing cash/payment dates safely', () => {
  const state = {
    students: [{ id: 's1', name: 'Ali', className: 'Class 1', monthlyFee: 3000, admissionMonth: '2026-01' }],
    fees: [
      { id: 'f1', studentId: 's1', month: '2026-01', amount: 3000, date: '2026-01-05', receiptNo: '101' },
      { id: 'f2', studentId: 's1', month: '2026-02', amount: 1000, date: '', receiptNo: '' }
    ],
    cash: [
      { id: 'c1', type: 'income', date: '2026-02-10', detail: 'Grant', amount: 500 },
      { id: 'c2', type: 'expense', date: '2026-02-12', detail: 'Chalk', amount: 200 },
      { id: 'c3', type: 'expense', detail: 'Missing date entry', amount: 100 }
    ],
    feeOverrides: {}
  };

  const d = U.hisabData(state, '2026-02', '2026-02');
  assert.equal(d.opening, 3000); // Undated fee & expense are safely excluded from prior balance
  assert.equal(d.other, 500);
  assert.equal(d.expense, 200);

  const reg = U.registerRows(state, '2026-02');
  assert.equal(reg.length, 1);
  assert.equal(reg[0].current, 3000);
});

test('hisabData opening balance accounts for undated records consistently', () => {
  const state = {
    students: [{ id: 's1', name: 'Ali', className: 'Class 1', monthlyFee: 3000, admissionMonth: '2026-01' }],
    fees: [{ id: 'f1', studentId: 's1', month: '2026-01', amount: 3000, date: '2026-01-05', receiptNo: '101' }],
    cash: [
      { id: 'c1', type: 'income', date: '2026-02-10', detail: 'Grant', amount: 500 },
      { id: 'c2', type: 'expense', date: '2026-02-12', detail: 'Rent', amount: 1200 }
    ],
    feeOverrides: {}
  };
  const d = U.hisabData(state, '2026-02', '2026-02');
  assert.equal(d.opening, 3000);
  assert.equal(d.fee, 0);
  assert.equal(d.other, 500);
  assert.equal(d.expense, 1200);
  assert.equal(d.closing, 2300);
});

test('backend server health, auth, fail-closed live mode, and dry-run dispatch', async () => {
  const server = createAppServer({ apiSecretKey: 'top-secret', sendMode: 'dry-run' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Health check with query string
    const health = await fetch(`${base}/health?check=1`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true, mode: 'dry-run' });

    // Unauthorized without key
    const unauth = await fetch(`${base}/api/send-absent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] })
    });
    assert.equal(unauth.status, 401);

    // Invalid JSON
    const badJson = await fetch(`${base}/api/send-absent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': 'top-secret' },
      body: '{bad'
    });
    assert.equal(badJson.status, 400);

    // Valid dry-run batch with one valid and one invalid item
    const sent = await fetch(`${base}/api/send-absent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': 'top-secret' },
      body: JSON.stringify({
        messages: [
          { studentId: 's1', studentName: 'Ali', phone: '03001234567', text: 'Absent today' },
          { studentId: 's2', studentName: 'NoPhone', phone: '123', text: 'Absent today' },
          { studentId: 's3', studentName: 'NoText', phone: '03001234567', text: '   ' }
        ]
      })
    });
    assert.equal(sent.status, 200);
    const data = await sent.json();
    assert.equal(data.sent, 1);
    assert.equal(data.total, 3);
    assert.equal(data.results[0].ok, true);
    assert.equal(data.results[1].ok, false);
    assert.equal(data.results[2].ok, false);

    // 404 route
    const nf = await fetch(`${base}/nope`);
    assert.equal(nf.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  // Fail closed when live sending mode lacks API_SECRET_KEY
  const liveServer = createAppServer({ apiSecretKey: '', sendMode: 'whatsapp' });
  await new Promise((resolve) => liveServer.listen(0, '127.0.0.1', resolve));
  const livePort = liveServer.address().port;
  try {
    const res = await fetch(`http://127.0.0.1:${livePort}/api/send-absent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] })
    });
    assert.equal(res.status, 503);
  } finally {
    await new Promise((resolve) => liveServer.close(resolve));
  }
});
