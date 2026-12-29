/**
 * Shared pure utilities and fee/accounting calculations for School Manager PWA.
 * Zero DOM dependencies — usable in both browser (`window.SMUtils`) and Node.js tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.SMUtils = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /** Zero-pad a number to 2 digits. */
  function pad(n) {
    return String(n).padStart(2, '0');
  }

  /** Local calendar date in YYYY-MM-DD format (avoids UTC off-by-one errors). */
  function todayStr(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  /** Local calendar month in YYYY-MM format. */
  function currentMonthStr(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
  }

  /** Shift a YYYY-MM string backward by `back` months. */
  function prevMonthStr(monthStr, back = 1) {
    const [y, m] = String(monthStr || currentMonthStr()).split('-').map(Number);
    if (!Number.isFinite(y) || !Number.isFinite(m)) return currentMonthStr();
    const d = new Date(y, m - 1 - back, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }

  /** Format YYYY-MM-DD nicely for display. */
  function formatDateNice(s) {
    if (!s) return '';
    const p = String(s).split('-').map(Number);
    if (p.length !== 3 || p.some(n => !Number.isFinite(n))) return String(s);
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('en-PK', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
  }

  /** Format YYYY-MM nicely for display. */
  function formatMonthNice(s) {
    if (!s) return '';
    const p = String(s).split('-').map(Number);
    if (p.length !== 2 || p.some(n => !Number.isFinite(n))) return String(s);
    return new Date(p[0], p[1] - 1, 1).toLocaleDateString('en-PK', {
      month: 'long', year: 'numeric'
    });
  }

  /** Generate a reasonably unique client-side ID. */
  function uid(prefix = 'id') {
    const rand = (typeof crypto !== 'undefined' && crypto.getRandomValues)
      ? Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(36)).join('').slice(0, 6)
      : Math.random().toString(36).slice(2, 8);
    return `${prefix}_${Date.now().toString(36)}_${rand}`;
  }

  /** Escape untrusted text before inserting into HTML. */
  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  /**
   * Allow only http(s) URLs for external links (prevents `javascript:` / `data:` XSS).
   * Returns empty string when invalid or unsafe.
   */
  function safeUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    try {
      const u = new URL(s);
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
    } catch {
      return '';
    }
  }

  /** Format currency amount using en-PK grouping. */
  function formatMoney(n, cur = 'Rs.') {
    return `${cur} ${(Math.round(Number(n) || 0)).toLocaleString('en-PK')}`;
  }

  /** Compact currency label for month ledger cells (e.g., 3.5k, 4k, 500). */
  function formatCompactAmount(n) {
    const v = Math.round(Number(n) || 0);
    if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
    return String(v);
  }

  /** Normalize phone digits for WhatsApp (defaults to Pakistan code 92). */
  function normalizeWA(phone, code = '92') {
    const cc = String(code || '92').replace(/\D/g, '') || '92';
    let d = String(phone || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('0') && d.length >= 10) d = cc + d.slice(1);
    else if (d.length === 10 && d.startsWith('3')) d = cc + d;
    return d;
  }

  /** Keep only digits and leading + for tel:/sms: URIs. */
  function normalizeSMS(phone) {
    return String(phone || '').replace(/[^\d+]/g, '');
  }

  /** Validate a Pakistani mobile number (03xx or +923xx). */
  function isValidPKMobile(phone) {
    const cleaned = String(phone || '').replace(/[\s-]/g, '');
    return /^(\+92|92|0)3\d{9}$/.test(cleaned);
  }

  /** Get 1–2 uppercase initials from a name. */
  function initials(name) {
    const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
  }

  /** Escape a CSV cell value and mitigate spreadsheet formula injection. */
  function csvCell(v) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  /**
   * Parse Firebase web config pasted as either strict JSON or a JS object literal
   * (without using `eval` or `new Function`).
   */
  function parseFirebaseConfig(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) throw new Error('Paste Firebase config JSON first');
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      const normalized = trimmed
        .replace(/^\s*(?:const|let|var)\s+\w+\s*=\s*/i, '')
        .replace(/;\s*$/, '')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/[^\n]*/g, '')
        .replace(/([{,]\s*)([a-zA-Z_$][\w$]*)\s*:/g, '$1"$2":')
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, (_, inner) => JSON.stringify(inner.replace(/\\'/g, "'")));
      parsed = JSON.parse(normalized);
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.apiKey || !parsed.projectId) {
      throw new Error('Config needs apiKey and projectId');
    }
    return parsed;
  }

  /** Check whether a student has a custom fee override for YYYY-MM. */
  function hasMonthOverride(state, student, month) {
    const ov = state.feeOverrides && state.feeOverrides[student.id];
    return !!(ov && Object.prototype.hasOwnProperty.call(ov, month));
  }

  /** Get expected monthly fee for a student in YYYY-MM (respecting overrides). */
  function getMonthExpectedFee(state, student, month) {
    const ov = state.feeOverrides && state.feeOverrides[student.id];
    if (ov && Object.prototype.hasOwnProperty.call(ov, month)) {
      return Math.max(0, Number(ov[month]) || 0);
    }
    return Math.max(0, Number(student.monthlyFee) || 0);
  }

  /** Compute fee summary for one student in one YYYY-MM month. */
  function getFeeSummary(state, student, month, curMonth = currentMonthStr()) {
    const fees = Array.isArray(state.fees) ? state.fees : [];
    const payments = fees.filter(f => f.studentId === student.id && f.month === month);
    const paid = payments.reduce((sum, f) => sum + (Number(f.amount) || 0), 0);
    const overridden = hasMonthOverride(state, student, month);
    const beforeAdm = !!(student.admissionMonth && month < student.admissionMonth && paid === 0 && !overridden);
    const isFuture = month > curMonth && paid === 0 && !overridden;
    const total = beforeAdm ? 0 : getMonthExpectedFee(state, student, month);
    const isWaived = overridden && total === 0 && paid === 0;
    const balance = Math.max(0, total - paid);
    let status = 'Unpaid';
    if (beforeAdm) status = 'N/A';
    else if (isWaived) status = 'Waived';
    else if (total === 0 || paid >= total) status = 'Paid';
    else if (paid > 0) status = 'Partial';
    else if (isFuture) status = 'Upcoming';
    return { total, paid, balance, status, payments, isFuture, beforeAdm, isWaived, overridden };
  }

  /** Build a 12-month ledger for a student for a given calendar year. */
  function getStudentYearLedger(state, student, year, curMonth = currentMonthStr()) {
    const months = [];
    let expected = 0;
    let paid = 0;
    let due = 0;
    let paidMonths = 0;
    let dueMonths = 0;
    for (let m = 1; m <= 12; m++) {
      const monthStr = `${year}-${pad(m)}`;
      const fs = getFeeSummary(state, student, monthStr, curMonth);
      const countsAsDue = !fs.beforeAdm && !fs.isWaived && (monthStr <= curMonth || fs.paid > 0 || fs.overridden);
      if (countsAsDue) {
        expected += fs.total;
        paid += fs.paid;
        due += fs.balance;
        if (fs.status === 'Paid') paidMonths++;
        else if (fs.balance > 0) dueMonths++;
      }
      months.push({ monthStr, label: SHORT_MONTHS[m - 1], ...fs, countsAsDue });
    }
    return { year, months, expected, paid, due, paidMonths, dueMonths };
  }

  /**
   * Compute all outstanding dues up to `curMonth` starting from admission month,
   * earliest payment month, or Jan of current year (capped at 60 months for safety).
   */
  function getDues(state, student, curMonth = currentMonthStr()) {
    const fees = Array.isArray(state.fees) ? state.fees : [];
    const paidMonths = fees
      .filter(f => f.studentId === student.id && typeof f.month === 'string')
      .map(f => f.month)
      .sort();
    const overrideMonths = Object.keys((state.feeOverrides && state.feeOverrides[student.id]) || {}).sort();
    const jan = `${curMonth.slice(0, 4)}-01`;
    const earliestCandidates = [jan];
    if (paidMonths[0] && paidMonths[0] < jan) earliestCandidates.push(paidMonths[0]);
    if (overrideMonths[0] && overrideMonths[0] < jan) earliestCandidates.push(overrideMonths[0]);
    const start = student.admissionMonth || earliestCandidates.sort()[0];

    let [y, m] = curMonth.split('-').map(Number);
    const months = [];
    for (let i = 0; i < 60; i++) {
      const key = `${y}-${pad(m)}`;
      if (key < start && !(state.feeOverrides?.[student.id]?.[key] > 0)) break;
      const balance = getFeeSummary(state, student, key, curMonth).balance;
      if (balance > 0) months.unshift({ month: key, balance });
      if (--m === 0) { m = 12; y--; }
    }
    return { months, total: months.reduce((t, x) => t + x.balance, 0) };
  }

  /** Compute monthly fee register rows for accounting. */
  function registerRows(state, month) {
    const sum = list => list.reduce((t, f) => t + (Number(f.amount) || 0), 0);
    const fees = Array.isArray(state.fees) ? state.fees : [];
    const students = Array.isArray(state.students) ? state.students : [];
    return students
      .filter(s => !s.admissionMonth || s.admissionMonth <= month)
      .map(s => {
        const pays = fees.filter(f => f.studentId === s.id);
        const first = pays.map(f => f.month).filter(Boolean).sort()[0];
        const jan = `${month.slice(0, 4)}-01`;
        let [y, m] = (s.admissionMonth || (first && first < jan ? first : jan)).split('-').map(Number);
        let expected = 0;
        let guard = 0;
        for (let key = `${y}-${pad(m)}`; key < month && guard < 120; key = `${y}-${pad(m)}`, guard++) {
          expected += getMonthExpectedFee(state, s, key);
          if (++m > 12) { m = 1; y++; }
        }
        const dues = expected - sum(pays.filter(f => f.date && f.date < `${month}-01`));
        const current = getMonthExpectedFee(state, s, month);
        const now = pays.filter(f => (f.date || '').startsWith(month));
        const uniq = list => [...new Set(list.filter(Boolean))].join(', ');
        const paid = sum(now);
        const dateLabels = uniq(now.map(f => {
          const d = String(f.date || '');
          return d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : d;
        }));
        return {
          id: s.id,
          name: s.name,
          cls: s.className,
          dues,
          current,
          total: dues + current,
          paid,
          date: dateLabels,
          receipt: uniq(now.map(f => f.receiptNo)),
          remaining: dues + current - paid
        };
      });
  }

  /** Compute income/expenditure summary for a given YYYY-MM month. */
  function hisabData(state, month, curMonth = currentMonthStr()) {
    const sum = (list, key = 'amount') => list.reduce((t, x) => t + (Number(x[key]) || 0), 0);
    const fees = Array.isArray(state.fees) ? state.fees : [];
    const students = Array.isArray(state.students) ? state.students : [];
    const cash = Array.isArray(state.cash) ? state.cash : [];
    const rows = new Map();

    fees.filter(f => (f.date || '').startsWith(month)).forEach(f => {
      const k = `${f.date}|${f.receiptNo || f.id}|${f.studentId}`;
      const r = rows.get(k) || {
        date: f.date || '',
        receiptNo: String(f.receiptNo || '-'),
        name: students.find(s => s.id === f.studentId)?.name || '(deleted)',
        amount: 0
      };
      r.amount += Number(f.amount) || 0;
      rows.set(k, r);
    });

    const receipts = [...rows.values()].sort(
      (a, b) => a.date.localeCompare(b.date) || a.receiptNo.localeCompare(b.receiptNo, undefined, { numeric: true })
    );
    const inMonth = cash
      .filter(c => (c.date || '').startsWith(month))
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const before = d => !!d && d < `${month}-01`;
    const opening =
      sum(fees.filter(f => before(f.date))) +
      sum(cash.filter(c => before(c.date) && c.type === 'income')) -
      sum(cash.filter(c => before(c.date) && c.type === 'expense'));
    const fee = sum(receipts);
    const other = sum(inMonth.filter(c => c.type === 'income'));
    const expense = sum(inMonth.filter(c => c.type === 'expense'));

    let expected = 0;
    let forMonth = 0;
    let pending = 0;
    let old = 0;
    students.forEach(s => {
      const f = getFeeSummary(state, s, month, curMonth);
      expected += f.total;
      forMonth += f.paid;
      pending += f.balance;
      old += sum(getDues(state, s, curMonth).months.filter(x => x.month < month), 'balance');
    });

    return {
      receipts,
      inMonth,
      opening,
      fee,
      other,
      expense,
      closing: opening + fee + other - expense,
      expected,
      forMonth,
      pending,
      old
    };
  }

  return {
    SHORT_MONTHS,
    pad,
    todayStr,
    currentMonthStr,
    prevMonthStr,
    formatDateNice,
    formatMonthNice,
    uid,
    esc,
    safeUrl,
    formatMoney,
    formatCompactAmount,
    normalizeWA,
    normalizeSMS,
    isValidPKMobile,
    initials,
    csvCell,
    parseFirebaseConfig,
    hasMonthOverride,
    getMonthExpectedFee,
    getFeeSummary,
    getStudentYearLedger,
    getDues,
    registerRows,
    hisabData
  };
});
