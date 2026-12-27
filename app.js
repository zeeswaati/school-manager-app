(() => {
  const store = window.SchoolStorage;

  function pad(n) { return String(n).padStart(2, '0'); }
  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function currentMonthStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }
  function formatDateNice(s) {
    if (!s) return '';
    const p = s.split('-').map(Number);
    if (p.length !== 3) return s;
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('en-PK', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
  }
  function formatMonthNice(s) {
    if (!s) return '';
    const p = s.split('-').map(Number);
    if (p.length !== 2) return s;
    return new Date(p[0], p[1] - 1, 1).toLocaleDateString('en-PK', { month: 'long', year: 'numeric' });
  }
  function timeAgo(ts) {
    if (!ts) return 'Never';
    const diffMin = Math.floor((Date.now() - ts) / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return `${Math.floor(diffHr / 24)}d ago`;
  }
  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }
  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
  function formatMoney(n, cur = 'Rs.') {
    return `${cur} ${(Math.round(Number(n) || 0)).toLocaleString('en-PK')}`;
  }
  function normalizeWA(phone, code = '92') {
    let d = String(phone || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('0') && d.length >= 10) d = code + d.slice(1);
    else if (d.length === 10 && d.startsWith('3')) d = code + d;
    return d;
  }
  function normalizeSMS(phone) {
    return String(phone || '').replace(/[^\d+]/g, '');
  }
  function waUrl(phone, text) {
    const num = normalizeWA(phone, state.settings.countryCode || '92');
    const msg = encodeURIComponent(text || '');
    return num ? `https://wa.me/${num}?text=${msg}` : `https://wa.me/?text=${msg}`;
  }
  function smsUrl(phone, text) {
    return `sms:${normalizeSMS(phone)}?body=${encodeURIComponent(text || '')}`;
  }
  function initials(name) {
    const parts = String(name || '?').trim().split(/\s+/);
    return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
  }
  function csvCell(v) {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 300);
  }

  function defaultTemplates() {
    return [
      {
        id: 'tpl_absent',
        name: 'Absent Alert (Non-Attendance)',
        category: 'absent',
        body: 'Dear {parent},\nThis is to inform you that {student} ({class}) is absent from school today ({date}). Kindly share the reason.\nThank you,\n{school}'
      },
      {
        id: 'tpl_fee_remind',
        name: 'Fee Reminder',
        category: 'fee',
        body: 'Dear {parent},\nFee reminder: the {month} fee of {amount} for {student} ({class}) is outstanding. Kindly pay at your earliest.\nThank you,\n{school}'
      },
      {
        id: 'tpl_fee_paid',
        name: 'Fee Paid Receipt',
        category: 'receipt',
        body: 'Dear {parent},\nWe have received the {month} fee of {amount} for {student} ({class}) on {date}.\nThank you,\n{school}'
      },
      {
        id: 'tpl_holiday',
        name: 'Holiday Notice (Chutti)',
        category: 'group',
        body: 'Dear Parents,\nThe school will remain closed on {date} and will reopen on the next working day.\nThank you,\n{school}'
      },
      {
        id: 'tpl_ptm',
        name: 'Parent Meeting (PTM)',
        category: 'group',
        body: 'Dear Parents,\nThe Parent-Teacher Meeting for {class} will be held on {date} at 9:00 AM. Your attendance is requested.\nThank you,\n{school}'
      }
    ];
  }

  function buildDemoState() {
    const today = todayStr();
    const month = currentMonthStr();
    return {
      isDemo: true,
      updatedAt: Date.now(),
      settings: {
        schoolName: 'Al-Suffah International Public School',
        schoolPhone: '0300-0000000',
        countryCode: '92',
        currency: 'Rs.',
        theme: 'auto',
        absentTemplateId: 'tpl_absent',
        feeReminderTemplateId: 'tpl_fee_remind',
        feeReceiptTemplateId: 'tpl_fee_paid'
      },
      students: [
        { id: 's1', rollNo: '101', name: 'Ahmed Raza', className: 'Class 1', parentName: 'Muhammad Raza', phone: '03001234561', monthlyFee: 3500, notes: 'Morning bus route A' },
        { id: 's2', rollNo: '102', name: 'Ayesha Fatima', className: 'Class 1', parentName: 'Tariq Mahmood', phone: '03211234562', monthlyFee: 3500, notes: '' },
        { id: 's3', rollNo: '103', name: 'Bilal Hassan', className: 'Class 1', parentName: 'Kamran Hassan', phone: '03331234563', monthlyFee: 3500, notes: 'Sibling discount' },
        { id: 's4', rollNo: '201', name: 'Zainab Noor', className: 'Class 2', parentName: 'Sajid Ali', phone: '03451234564', monthlyFee: 4000, notes: '' },
        { id: 's5', rollNo: '202', name: 'Usman Siddiqui', className: 'Class 2', parentName: 'Imran Siddiqui', phone: '03011234565', monthlyFee: 4000, notes: '' },
        { id: 's6', rollNo: '203', name: 'Hina Malik', className: 'Class 2', parentName: 'Nadeem Malik', phone: '03121234566', monthlyFee: 4000, notes: '' },
        { id: 's7', rollNo: '501', name: 'Hamza Sheikh', className: 'Class 5', parentName: 'Faisal Sheikh', phone: '03021234567', monthlyFee: 5000, notes: '' },
        { id: 's8', rollNo: '502', name: 'Maryam Iqbal', className: 'Class 5', parentName: 'Asif Iqbal', phone: '03221234568', monthlyFee: 5000, notes: '' }
      ],
      attendance: {
        [today]: { s1: 'P', s2: 'P', s3: 'A', s4: 'P', s5: 'L', s6: 'A', s7: 'P', s8: 'P' }
      },
      absentAlertsSent: {},
      fees: [
        { id: 'f1', studentId: 's1', month, amount: 3500, date: today, method: 'Cash', note: 'Receipt #1001' },
        { id: 'f2', studentId: 's2', month, amount: 3500, date: today, method: 'JazzCash', note: 'TID 88321' },
        { id: 'f3', studentId: 's4', month, amount: 2000, date: today, method: 'Easypaisa', note: 'Half paid' },
        { id: 'f4', studentId: 's7', month, amount: 5000, date: today, method: 'Bank Transfer', note: 'Meezan' },
        { id: 'f5', studentId: 's1', month: prevMonthStr(month, 1), amount: 3500, date: `${prevMonthStr(month, 1)}-05`, method: 'Cash', note: '' },
        { id: 'f6', studentId: 's2', month: prevMonthStr(month, 1), amount: 3500, date: `${prevMonthStr(month, 1)}-06`, method: 'JazzCash', note: '' },
        { id: 'f7', studentId: 's3', month: prevMonthStr(month, 1), amount: 3500, date: `${prevMonthStr(month, 1)}-10`, method: 'Cash', note: '' },
        { id: 'f8', studentId: 's7', month: prevMonthStr(month, 1), amount: 5000, date: `${prevMonthStr(month, 1)}-04`, method: 'Bank Transfer', note: '' }
      ],
      feeOverrides: {},
      groups: [
        { id: 'g1', name: 'All Parents Notice Group', className: 'All Classes', inviteLink: '', description: 'School-wide holidays & urgent updates' },
        { id: 'g2', name: 'Class 1 Parents Group', className: 'Class 1', inviteLink: '', description: 'Homework & Class 1 updates' },
        { id: 'g3', name: 'Class 2 Parents Group', className: 'Class 2', inviteLink: '', description: 'Homework & Class 2 updates' },
        { id: 'g4', name: 'Class 5 Parents Group', className: 'Class 5', inviteLink: '', description: 'Test schedule & Class 5 updates' }
      ],
      templates: defaultTemplates(),
      messageLogs: []
    };
  }

  function prevMonthStr(monthStr, back = 1) {
    const [y, m] = String(monthStr || currentMonthStr()).split('-').map(Number);
    const d = new Date(y, m - 1 - back, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }

  function normalizeState(raw) {
    const def = buildDemoState();
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.students)) return def;
    return {
      ...def,
      ...raw,
      settings: { ...def.settings, ...(raw.settings || {}) },
      templates: Array.isArray(raw.templates) && raw.templates.length ? raw.templates : defaultTemplates(),
      absentAlertsSent: raw.absentAlertsSent || {},
      feeOverrides: raw.feeOverrides && typeof raw.feeOverrides === 'object' ? raw.feeOverrides : {},
      messageLogs: Array.isArray(raw.messageLogs) ? raw.messageLogs : []
    };
  }

  let state = buildDemoState();
  let meta = {
    firebaseConfig: null,
    backendUrl: '',
    backendApiKey: '',
    lastBackupAt: null,
    changesSinceBackup: 0,
    lastSyncedAt: null
  };
  let deferredInstallPrompt = null;
  let syncTimer = null;

  const ui = {
    tab: ['home', 'students', 'attendance', 'fees', 'whatsapp'].includes(location.hash.slice(1))
      ? location.hash.slice(1) : 'home',
    studentSearch: '',
    studentClassFilter: 'All',
    attDate: todayStr(),
    attClassFilter: 'All',
    feeViewMode: 'ledger',
    feeYear: new Date().getFullYear(),
    feeMonth: currentMonthStr(),
    feeClassFilter: 'All',
    feeStatusFilter: 'All',
    feeSearch: '',
    studentDetailYear: new Date().getFullYear(),
    waSubTab: 'send',
    waTargetType: 'group',
    waSelectedStudentId: '',
    waSelectedClass: 'All',
    waSelectedGroupId: '',
    waSelectedTemplateId: '',
    waMessage: ''
  };

  function applyTheme() {
    const t = state.settings.theme || 'auto';
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
  }

  async function saveState(trackBackupChange = true) {
    state = await store.saveLocalState(state);
    if (trackBackupChange) {
      meta.changesSinceBackup = (meta.changesSinceBackup || 0) + 1;
      await store.saveMeta(meta);
    }
    // Debounced auto-push to Firebase if signed in
    if (store.getStatus().uid) {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(async () => {
        const res = await store.pushToCloud(state);
        if (res.ok) {
          meta.lastSyncedAt = Date.now();
          meta.changesSinceBackup = 0;
          await store.saveMeta(meta);
          updateChrome();
        }
      }, 900);
    }
    updateChrome();
  }

  function getClasses() {
    const set = new Set();
    state.students.forEach(s => s.className && set.add(s.className.trim()));
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }

  function getTemplate(id, fallbackCat) {
    let tpl = state.templates.find(t => t.id === id);
    if (!tpl && fallbackCat) tpl = state.templates.find(t => t.category === fallbackCat);
    return tpl || state.templates[0] || { body: '{school}: Message for {student} ({parent}).' };
  }

  function fillTemplate(body, vars = {}) {
    const map = {
      '{school}': state.settings.schoolName || 'School',
      '{date}': formatDateNice(vars.date || ui.attDate || todayStr()),
      '{month}': formatMonthNice(vars.month || ui.feeMonth || currentMonthStr()),
      '{student}': vars.student || 'Student',
      '{parent}': vars.parent || 'Parent',
      '{class}': vars.className || '',
      '{amount}': vars.amount != null ? formatMoney(vars.amount, state.settings.currency) : ''
    };
    return String(body || '').replace(/\{school\}|\{date\}|\{month\}|\{student\}|\{parent\}|\{class\}|\{amount\}/g, m => map[m] ?? m);
  }

  const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function getMonthExpectedFee(student, month) {
    const ov = state.feeOverrides && state.feeOverrides[student.id];
    if (ov && Object.prototype.hasOwnProperty.call(ov, month)) {
      return Math.max(0, Number(ov[month]) || 0);
    }
    return Math.max(0, Number(student.monthlyFee) || 0);
  }

  function hasMonthOverride(student, month) {
    const ov = state.feeOverrides && state.feeOverrides[student.id];
    return !!(ov && Object.prototype.hasOwnProperty.call(ov, month));
  }

  function getFeeSummary(student, month) {
    const payments = state.fees.filter(f => f.studentId === student.id && f.month === month);
    const paid = payments.reduce((sum, f) => sum + (Number(f.amount) || 0), 0);
    const overridden = hasMonthOverride(student, month);
    const beforeAdm = !!(student.admissionMonth && month < student.admissionMonth && paid === 0 && !overridden);
    const isFuture = month > currentMonthStr() && paid === 0 && !overridden;
    const total = beforeAdm ? 0 : getMonthExpectedFee(student, month);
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

  function getStudentYearLedger(student, year) {
    const months = [];
    let expected = 0, paid = 0, due = 0, paidMonths = 0, dueMonths = 0;
    const cur = currentMonthStr();
    for (let m = 1; m <= 12; m++) {
      const monthStr = `${year}-${pad(m)}`;
      const fs = getFeeSummary(student, monthStr);
      const countsAsDue = !fs.beforeAdm && !fs.isWaived && (monthStr <= cur || fs.paid > 0 || fs.overridden);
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

  function formatCompactAmount(n) {
    const v = Math.round(Number(n) || 0);
    if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
    return String(v);
  }

  function renderMonthGridHTML(student, year, dataAttr = 'data-open-month') {
    const ledger = getStudentYearLedger(student, year);
    const cur = currentMonthStr();
    const grid = ledger.months.map(item => {
      let cls = 'future';
      let sub = '—';
      if (item.beforeAdm) { cls = 'waived'; sub = 'N/A'; }
      else if (item.isWaived) { cls = 'waived'; sub = 'Off'; }
      else if (item.status === 'Paid') { cls = 'paid'; sub = item.paid > 0 ? `✓ ${formatCompactAmount(item.paid)}` : '✓'; }
      else if (item.status === 'Partial') { cls = 'partial'; sub = `${formatCompactAmount(item.paid)}/${formatCompactAmount(item.total)}`; }
      else if (item.status === 'Unpaid') { cls = 'unpaid'; sub = `Due ${formatCompactAmount(item.balance)}`; }
      else { cls = 'future'; sub = formatCompactAmount(item.total); }
      const isCur = item.monthStr === cur ? ' current-month' : '';
      return `
        <button type="button" ${dataAttr}="${student.id}|${item.monthStr}" class="month-cell ${cls}${isCur}" title="${esc(formatMonthNice(item.monthStr))}: ${esc(item.status)}">
          <span class="m-name">${item.label}</span>
          <span class="m-val">${esc(sub)}</span>
        </button>
      `;
    }).join('');
    return { ledger, html: `<div class="month-grid">${grid}</div>` };
  }

  function exportMonthWiseFeesCSV(year) {
    const header = ['RollNo', 'Student', 'Class', 'Parent', 'Phone', 'MonthlyFee', ...SHORT_MONTHS.map(m => `${m}-${year}`), 'YearPaid', 'YearDue'];
    const lines = [header.join(',')];
    state.students.forEach(s => {
      const ledger = getStudentYearLedger(s, year);
      const monthCols = ledger.months.map(item => {
        if (item.beforeAdm) return 'N/A';
        if (item.isWaived) return 'Waived';
        if (item.status === 'Paid') return `Paid (${item.paid})`;
        if (item.status === 'Partial') return `Partial (${item.paid}/${item.total})`;
        if (item.status === 'Upcoming') return 'Upcoming';
        return `Unpaid (${item.balance})`;
      });
      lines.push([s.rollNo, s.name, s.className, s.parentName, s.phone, s.monthlyFee, ...monthCols, ledger.paid, ledger.due].map(csvCell).join(','));
    });
    downloadFile(`fees_monthwise_${year}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
    toast(`Downloaded fees_monthwise_${year}.csv`, 'success');
  }

  function getTodayAbsent(dateStr = ui.attDate, classFilter = 'All') {
    const dayMap = state.attendance[dateStr] || {};
    return state.students.filter(s => (classFilter === 'All' || s.className === classFilter) && dayMap[s.id] === 'A');
  }

  function isAbsentAlertSent(dateStr, studentId) {
    return !!(state.absentAlertsSent[dateStr] && state.absentAlertsSent[dateStr][studentId]);
  }

  function markAbsentAlertSent(dateStr, studentId, channel) {
    if (!state.absentAlertsSent[dateStr]) state.absentAlertsSent[dateStr] = {};
    state.absentAlertsSent[dateStr][studentId] = {
      channel,
      time: new Date().toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })
    };
    const st = state.students.find(x => x.id === studentId);
    addLog(`Absent Alert (${channel})`, st ? `${st.name} (${st.className})` : studentId, channel);
    saveState();
  }

  function addLog(title, recipient, channel = 'WhatsApp') {
    state.messageLogs.unshift({
      id: uid('log'),
      title,
      recipient,
      channel,
      at: `${todayStr()} ${new Date().toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })}`
    });
    if (state.messageLogs.length > 50) state.messageLogs.length = 50;
  }

  function toast(msg, type = 'info') {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="tdot"></span><span>${esc(msg)}</span>`;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s';
      setTimeout(() => el.remove(), 220);
    }, 2500);
  }

  async function copyText(text, label = 'Copied to clipboard') {
    try {
      await navigator.clipboard.writeText(text);
      toast(label, 'success');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { document.execCommand('copy'); toast(label, 'success'); }
      catch (err) { toast('Copy failed', 'error'); }
      ta.remove();
    }
  }

  const ico = {
    plus: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
    search: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
    wa: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>`,
    sms: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
    call: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
    copy: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
    close: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
    check: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    edit: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
    trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0 1-1 2-2 2h4c1 0 2 1 2 2v2"/></svg>`,
    ext: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>`,
    receipt: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h4"/></svg>`,
    cloud: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
    download: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
    send: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`
  };

  function openModal(html, onBind) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="modal-sheet">${html}</div>`;
    root.classList.remove('hidden');
    root.onclick = (e) => { if (e.target === root) closeModal(); };
    if (onBind) onBind(root);
  }
  function closeModal() {
    const root = document.getElementById('modal-root');
    root.classList.add('hidden');
    root.innerHTML = '';
  }

  function updateChrome() {
    document.getElementById('header-school-name').textContent = state.settings.schoolName || 'School Manager';
    document.getElementById('demo-badge').classList.toggle('hidden', !state.isDemo);
    document.getElementById('header-subtitle').textContent = formatDateNice(todayStr());

    const st = store.getStatus();
    const pill = document.getElementById('btn-sync-status');
    const lbl = document.getElementById('sync-label');
    pill.className = 'sync-pill';
    if (st.mode === 'synced') { pill.classList.add('synced'); lbl.textContent = 'Synced'; }
    else if (st.mode === 'syncing') { lbl.textContent = 'Syncing…'; }
    else if (st.mode === 'offline') { pill.classList.add('warn'); lbl.textContent = 'Offline'; }
    else if (st.mode === 'error') { pill.classList.add('err'); lbl.textContent = 'Sync Err'; }
    else {
      if ((meta.changesSinceBackup || 0) >= 3) pill.classList.add('warn');
      lbl.textContent = 'Local';
    }

    const absCount = getTodayAbsent(todayStr(), 'All').length;
    const alertBtn = document.getElementById('btn-header-alerts');
    alertBtn.classList.toggle('hidden', absCount === 0);
    document.getElementById('header-absent-count').textContent = absCount;

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === ui.tab);
    });
  }

  function switchTab(tab) {
    ui.tab = tab;
    history.replaceState(null, '', `#${tab}`);
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderHome(container) {
    const today = todayStr();
    const dayMap = state.attendance[today] || {};
    const totalStudents = state.students.length;
    let present = 0, absent = 0, leave = 0, unmarked = 0;
    state.students.forEach(s => {
      const v = dayMap[s.id];
      if (v === 'P') present++;
      else if (v === 'A') absent++;
      else if (v === 'L') leave++;
      else unmarked++;
    });
    const month = currentMonthStr();
    let expected = 0, collected = 0;
    state.students.forEach(s => {
      const fs = getFeeSummary(s, month);
      expected += fs.total;
      collected += Math.min(fs.paid, fs.total);
    });
    const pending = Math.max(0, expected - collected);
    const pct = totalStudents ? Math.round((present / totalStudents) * 100) : 0;
    const absentStudents = getTodayAbsent(today, 'All');
    const unsentAbsent = absentStudents.filter(s => !isAbsentAlertSent(today, s.id));
    const recentFees = [...state.fees].slice(-4).reverse();
    const st = store.getStatus();
    const needsBackup = st.mode !== 'synced' && (!meta.lastBackupAt || (Date.now() - meta.lastBackupAt) > 3 * 86400000 || (meta.changesSinceBackup || 0) >= 5);

    container.innerHTML = `
      ${deferredInstallPrompt ? `
        <div class="install-banner">
          <div class="min-w-0">
            <div class="text-sm font-bold">Mobile App Install Karein</div>
            <div class="text-xs muted">Install on your home screen for quick access, even offline.</div>
          </div>
          <button id="btn-install-pwa" class="btn btn-primary btn-sm">Install</button>
        </div>
      ` : ''}

      ${needsBackup ? `
        <div class="card warn-outline row-between">
          <div class="min-w-0">
            <div class="text-sm font-bold text-warning">Secure Your Data</div>
            <div class="text-xs muted">Data is stored only on this device. Enable Cloud Sync or save a backup to prevent loss.</div>
          </div>
          <button id="btn-open-cloud-banner" class="btn btn-warn-soft btn-sm">${ico.cloud} Protect</button>
        </div>
      ` : st.mode === 'synced' ? `
        <div class="card success-outline row-between">
          <div class="row min-w-0">
            <span class="badge badge-success">${ico.cloud} Cloud Safe</span>
            <span class="text-xs muted truncate">${esc(st.userEmail)} · ${timeAgo(st.lastSyncedAt || meta.lastSyncedAt)}</span>
          </div>
          <button id="btn-open-cloud-banner" class="btn btn-outline btn-sm">Manage</button>
        </div>
      ` : ''}

      <div class="grid-2">
        <button data-goto="students" class="stat-card">
          <div class="text-xs muted font-semi">Total Students</div>
          <div class="stat-val tabular">${totalStudents}</div>
          <div class="text-xs muted">${getClasses().length} classes</div>
        </button>
        <button data-goto="attendance" class="stat-card">
          <div class="text-xs muted font-semi">Present Today</div>
          <div class="stat-val text-success tabular">${present}</div>
          <div class="text-xs muted">${pct}%${unmarked ? ` · ${unmarked} left` : ''}</div>
        </button>
        <button data-goto="attendance" class="stat-card">
          <div class="text-xs muted font-semi">Absent Today</div>
          <div class="stat-val text-danger tabular">${absent}</div>
          <div class="text-xs muted">${leave} on leave</div>
        </button>
        <button data-goto="fees" class="stat-card">
          <div class="text-xs muted font-semi">Pending Fee</div>
          <div class="stat-val money text-warning tabular truncate">${esc(formatMoney(pending, state.settings.currency))}</div>
          <div class="text-xs muted truncate">Got ${esc(formatMoney(collected, state.settings.currency))}</div>
        </button>
      </div>

      <div class="grid-4">
        <button id="qa-attendance" class="btn btn-primary">${ico.check} Mark Attendance</button>
        <button id="qa-add-student" class="btn btn-outline">${ico.plus} Add Student</button>
        <button id="qa-collect-fee" class="btn btn-outline">${ico.receipt} Collect Fee</button>
        <button id="qa-wa-group" class="btn btn-wa-soft">${ico.wa} Group Msg</button>
      </div>

      ${absentStudents.length ? `
        <div class="card danger-outline stack-md">
          <div class="row-between">
            <div>
              <h2 class="h3">Absent Students SMS / WhatsApp</h2>
              <div class="text-xs muted">${absentStudents.length} absent today · ${unsentAbsent.length} alert(s) pending</div>
            </div>
            <button id="home-send-absent-queue" class="btn btn-danger-soft btn-sm">Send Alerts</button>
          </div>
          <div class="stack-sm">
            ${absentStudents.slice(0, 4).map(s => {
              const sent = isAbsentAlertSent(today, s.id);
              const msg = fillTemplate(getTemplate(state.settings.absentTemplateId, 'absent').body, { student: s.name, parent: s.parentName, className: s.className, date: today });
              return `
                <div class="sub-row">
                  <div class="min-w-0">
                    <div class="text-xs font-bold truncate">${esc(s.name)} ${sent ? `<span class="badge badge-success">Sent</span>` : ''}</div>
                    <div class="text-xs muted truncate">${esc(s.className)} · ${esc(s.parentName)}</div>
                  </div>
                  <div class="row">
                    <a href="${waUrl(s.phone, msg)}" target="_blank" rel="noopener noreferrer" data-absent-send="${s.id}" data-ch="WhatsApp" class="btn btn-wa-soft btn-sm">${ico.wa} WA</a>
                    <a href="${smsUrl(s.phone, msg)}" data-absent-send="${s.id}" data-ch="SMS" class="btn btn-primary-soft btn-sm">${ico.sms} SMS</a>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : `
        <div class="card row-between">
          <div>
            <h2 class="h3">No Absent Students Today</h2>
            <p class="text-xs muted" style="margin:2px 0 0">Absence alerts are ready to send once attendance is marked.</p>
          </div>
          <button data-goto="attendance" class="btn btn-outline btn-sm">Open Attendance</button>
        </div>
      `}

      <div class="card stack-sm">
        <div class="row-between text-xs">
          <span class="font-bold">Today's Attendance Summary</span>
          <span class="muted tabular">${present + absent + leave}/${totalStudents} marked</span>
        </div>
        <div class="progress">
          ${totalStudents ? `
            <div style="width:${(present / totalStudents) * 100}%; background:var(--success)"></div>
            <div style="width:${(leave / totalStudents) * 100}%; background:var(--warning)"></div>
            <div style="width:${(absent / totalStudents) * 100}%; background:var(--danger)"></div>
          ` : ''}
        </div>
        <div class="row-wrap text-xs muted">
          <span>Present: <strong class="text-success">${present}</strong></span>
          <span>Leave: <strong class="text-warning">${leave}</strong></span>
          <span>Absent: <strong class="text-danger">${absent}</strong></span>
          <span>Unmarked: <strong>${unmarked}</strong></span>
        </div>
      </div>

      <div class="card stack-sm">
        <div class="row-between">
          <h2 class="h3">Recent Fee Payments</h2>
          <button data-goto="fees" class="text-xs font-semi text-primary">View All</button>
        </div>
        ${recentFees.length ? `
          <div class="divider-list">
            ${recentFees.map(f => {
              const s = state.students.find(x => x.id === f.studentId);
              return `
                <div class="row-between" style="padding:8px 0">
                  <div class="min-w-0">
                    <div class="text-xs font-bold truncate">${esc(s ? s.name : 'Student')}</div>
                    <div class="text-xs muted">${esc(s ? s.className : '')} · ${esc(f.method)} · ${esc(f.date)}</div>
                  </div>
                  <span class="text-xs font-bold text-success tabular">${esc(formatMoney(f.amount, state.settings.currency))}</span>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="text-xs muted">No payments recorded yet.</div>`}
      </div>
    `;

    const instBtn = document.getElementById('btn-install-pwa');
    if (instBtn) instBtn.onclick = async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      render();
    };
    const cloudBanner = document.getElementById('btn-open-cloud-banner');
    if (cloudBanner) cloudBanner.onclick = () => openCloudModal();
    container.querySelectorAll('[data-goto]').forEach(el => el.onclick = () => switchTab(el.dataset.goto));
    document.getElementById('qa-attendance').onclick = () => switchTab('attendance');
    document.getElementById('qa-add-student').onclick = () => openStudentForm();
    document.getElementById('qa-collect-fee').onclick = () => switchTab('fees');
    document.getElementById('qa-wa-group').onclick = () => { ui.waSubTab = 'send'; ui.waTargetType = 'group'; switchTab('whatsapp'); };
    const qBtn = document.getElementById('home-send-absent-queue');
    if (qBtn) qBtn.onclick = () => openAbsentQueue(today, 'All');
    container.querySelectorAll('[data-absent-send]').forEach(a => a.addEventListener('click', () => {
      markAbsentAlertSent(today, a.dataset.absentSend, a.dataset.ch);
      setTimeout(render, 200);
    }));
  }

  function renderStudents(container) {
    const classes = ['All', ...getClasses()];
    const q = ui.studentSearch.trim().toLowerCase();
    const filtered = state.students.filter(s => {
      if (ui.studentClassFilter !== 'All' && s.className !== ui.studentClassFilter) return false;
      if (!q) return true;
      return [s.name, s.rollNo, s.parentName, s.phone, s.className].some(v => String(v || '').toLowerCase().includes(q));
    });

    container.innerHTML = `
      <div class="row-between">
        <div>
          <h2 class="h2">Student Records</h2>
          <div class="text-xs muted">${state.students.length} total students</div>
        </div>
        <button id="btn-add-student" class="btn btn-primary btn-sm">${ico.plus} Add Student</button>
      </div>

      <div class="search-wrap">
        ${ico.search}
        <input id="student-search" class="input" type="search" value="${esc(ui.studentSearch)}" placeholder="Search name, roll no, parent, phone..." />
      </div>

      <div class="chip-bar">
        ${classes.map(c => `<button data-class-chip="${esc(c)}" class="chip ${ui.studentClassFilter === c ? 'active' : ''}">${esc(c)}</button>`).join('')}
      </div>

      <div class="stack-sm">
        ${filtered.length ? filtered.map(s => {
          const fs = getFeeSummary(s, currentMonthStr());
          const bc = fs.status === 'Paid' ? 'badge-success' : fs.status === 'Partial' ? 'badge-warning' : 'badge-danger';
          return `
            <div class="card row-between">
              <button data-view-student="${s.id}" class="row flex-1 min-w-0" style="text-align:left">
                <div class="avatar">${esc(initials(s.name))}</div>
                <div class="min-w-0">
                  <div class="row-wrap" style="gap:5px">
                    <span class="text-sm font-bold truncate">${esc(s.name)}</span>
                    <span class="badge badge-neutral">#${esc(s.rollNo)}</span>
                  </div>
                  <div class="text-xs muted truncate">${esc(s.className)} · ${esc(s.parentName)} · ${esc(s.phone)}</div>
                  <div class="row-wrap" style="gap:6px; margin-top:4px">
                    <span class="badge ${bc}">Fee: ${fs.status}</span>
                    <span class="text-xs muted">${esc(formatMoney(s.monthlyFee, state.settings.currency))}/mo</span>
                  </div>
                </div>
              </button>
              <div class="stack-sm" style="gap:5px">
                <a href="${waUrl(s.phone, `Assalam-o-Alaikum ${s.parentName},\n`)}" target="_blank" rel="noopener noreferrer" class="icon-btn" style="background:var(--wa-soft);color:var(--success);border-color:transparent" title="WhatsApp">${ico.wa}</a>
                <a href="${smsUrl(s.phone, '')}" class="icon-btn" style="background:var(--primary-soft);color:var(--primary);border-color:transparent" title="SMS">${ico.sms}</a>
              </div>
            </div>
          `;
        }).join('') : `<div class="card empty-state">No students found. Tap <strong>Add Student</strong> to add records.</div>`}
      </div>
    `;

    document.getElementById('btn-add-student').onclick = () => openStudentForm();
    document.getElementById('student-search').oninput = (e) => {
      ui.studentSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderStudents(container);
      const next = document.getElementById('student-search');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    };
    container.querySelectorAll('[data-class-chip]').forEach(btn => btn.onclick = () => {
      ui.studentClassFilter = btn.dataset.classChip;
      renderStudents(container);
    });
    container.querySelectorAll('[data-view-student]').forEach(btn => btn.onclick = () => openStudentDetail(btn.dataset.viewStudent));
  }

  function renderAttendance(container) {
    const classes = ['All', ...getClasses()];
    const dayMap = state.attendance[ui.attDate] || {};
    const list = state.students.filter(s => ui.attClassFilter === 'All' || s.className === ui.attClassFilter);
    let p = 0, a = 0, l = 0;
    list.forEach(s => {
      if (dayMap[s.id] === 'P') p++;
      else if (dayMap[s.id] === 'A') a++;
      else if (dayMap[s.id] === 'L') l++;
    });
    const absentList = list.filter(s => dayMap[s.id] === 'A');
    const hasBackend = !!meta.backendUrl;

    container.innerHTML = `
      <div class="row-between">
        <div>
          <h2 class="h2">Daily Attendance</h2>
          <div class="text-xs muted">${formatDateNice(ui.attDate)}</div>
        </div>
        <button id="btn-mark-all-p" class="btn btn-wa-soft btn-sm">All Present</button>
      </div>

      <div class="grid-2">
        <label class="field">
          <span class="field-label">Date</span>
          <input id="att-date" class="input" type="date" value="${esc(ui.attDate)}" />
        </label>
        <label class="field">
          <span class="field-label">Class</span>
          <select id="att-class" class="select">
            ${classes.map(c => `<option value="${esc(c)}" ${ui.attClassFilter === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </label>
      </div>

      <div class="row-wrap">
        <span class="badge badge-success">Present: ${p}</span>
        <span class="badge badge-danger">Absent: ${a}</span>
        <span class="badge badge-warning">Leave: ${l}</span>
        <span class="badge badge-neutral">Total: ${list.length}</span>
      </div>

      ${absentList.length ? `
        <div class="card danger-outline stack-sm">
          <div class="text-xs font-bold text-danger">${absentList.length} Absent Student(s) — Alert Ready</div>
          <div class="row-wrap">
            ${hasBackend ? `<button id="btn-auto-backend" class="btn btn-danger btn-sm flex-1">${ico.send} Auto-Send All (Server)</button>` : ''}
            <button id="btn-absent-queue" class="btn btn-danger-soft btn-sm flex-1">${ico.sms} Send SMS / WA Queue</button>
            <button id="btn-copy-absent-summary" class="btn btn-outline btn-sm">${ico.copy} Group Summary</button>
          </div>
        </div>
      ` : ''}

      <div class="stack-sm">
        ${list.length ? list.map(s => {
          const st = dayMap[s.id] || '';
          const sent = isAbsentAlertSent(ui.attDate, s.id);
          const msg = fillTemplate(getTemplate(state.settings.absentTemplateId, 'absent').body, { student: s.name, parent: s.parentName, className: s.className, date: ui.attDate });
          return `
            <div class="card">
              <div class="row-between">
                <div class="min-w-0">
                  <div class="text-sm font-bold truncate">${esc(s.name)} <span class="muted text-xs">#${esc(s.rollNo)}</span></div>
                  <div class="text-xs muted truncate">${esc(s.className)} · ${esc(s.parentName)}</div>
                </div>
                <div class="att-btns">
                  <button data-mark="${s.id}" data-val="P" class="att-btn P ${st === 'P' ? 'active' : ''}">P</button>
                  <button data-mark="${s.id}" data-val="A" class="att-btn A ${st === 'A' ? 'active' : ''}">A</button>
                  <button data-mark="${s.id}" data-val="L" class="att-btn L ${st === 'L' ? 'active' : ''}">L</button>
                </div>
              </div>
              ${st === 'A' ? `
                <div class="sep-top row-between">
                  <span class="text-xs ${sent ? 'text-success font-semi' : 'text-danger'}">
                    ${sent ? `Alert sent (${esc(state.absentAlertsSent[ui.attDate][s.id].channel)} ${esc(state.absentAlertsSent[ui.attDate][s.id].time)})` : 'Parent alert not sent'}
                  </span>
                  <div class="row" style="gap:5px">
                    <a href="${waUrl(s.phone, msg)}" target="_blank" rel="noopener noreferrer" data-att-send="${s.id}" data-ch="WhatsApp" class="btn btn-wa-soft btn-sm">${ico.wa} WA</a>
                    <a href="${smsUrl(s.phone, msg)}" data-att-send="${s.id}" data-ch="SMS" class="btn btn-primary-soft btn-sm">${ico.sms} SMS</a>
                    <button data-copy-absent="${s.id}" class="btn btn-outline btn-sm">${ico.copy}</button>
                  </div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('') : `<div class="card empty-state">No students in this class.</div>`}
      </div>
    `;

    document.getElementById('att-date').onchange = (e) => { ui.attDate = e.target.value || todayStr(); render(); };
    document.getElementById('att-class').onchange = (e) => { ui.attClassFilter = e.target.value; renderAttendance(container); };
    document.getElementById('btn-mark-all-p').onclick = () => {
      if (!state.attendance[ui.attDate]) state.attendance[ui.attDate] = {};
      list.forEach(s => { state.attendance[ui.attDate][s.id] = 'P'; });
      saveState();
      toast(`Marked ${list.length} Present`, 'success');
      render();
    };
    container.querySelectorAll('[data-mark]').forEach(btn => btn.onclick = () => {
      if (!state.attendance[ui.attDate]) state.attendance[ui.attDate] = {};
      state.attendance[ui.attDate][btn.dataset.mark] = btn.dataset.val;
      saveState();
      render();
    });
    container.querySelectorAll('[data-att-send]').forEach(a => a.addEventListener('click', () => {
      markAbsentAlertSent(ui.attDate, a.dataset.attSend, a.dataset.ch);
      setTimeout(render, 200);
    }));
    container.querySelectorAll('[data-copy-absent]').forEach(b => b.onclick = () => {
      const s = state.students.find(x => x.id === b.dataset.copyAbsent);
      if (!s) return;
      copyText(fillTemplate(getTemplate(state.settings.absentTemplateId, 'absent').body, { student: s.name, parent: s.parentName, className: s.className, date: ui.attDate }), 'Absent message copied');
    });
    const qBtn = document.getElementById('btn-absent-queue');
    if (qBtn) qBtn.onclick = () => openAbsentQueue(ui.attDate, ui.attClassFilter);
    const sumBtn = document.getElementById('btn-copy-absent-summary');
    if (sumBtn) sumBtn.onclick = () => {
      const lines = absentList.map((s, i) => `${i + 1}. ${s.name} (${s.className}) - ${s.parentName}`);
      copyText(`*Absent Students List*\n${state.settings.schoolName}\nDate: ${formatDateNice(ui.attDate)}\n\n${lines.join('\n')}\n\nTotal Absent: ${absentList.length}`, 'Copied for WhatsApp Group');
    };
    const autoBtn = document.getElementById('btn-auto-backend');
    if (autoBtn) autoBtn.onclick = async () => {
      const tpl = getTemplate(state.settings.absentTemplateId, 'absent').body;
      const messages = absentList.map(s => ({
        studentId: s.id,
        studentName: s.name,
        phone: normalizeWA(s.phone, state.settings.countryCode || '92'),
        rawPhone: s.phone,
        text: fillTemplate(tpl, { student: s.name, parent: s.parentName, className: s.className, date: ui.attDate })
      }));
      autoBtn.disabled = true;
      autoBtn.textContent = 'Sending…';
      try {
        const res = await store.sendViaBackend(meta, '/api/send-absent', { school: state.settings.schoolName, date: ui.attDate, messages });
        (res.results || []).forEach(r => { if (r.ok) markAbsentAlertSent(ui.attDate, r.studentId, r.channel || 'Auto'); });
        toast(`Sent ${res.sent || 0} / ${messages.length} auto alert(s)`, 'success');
      } catch (err) {
        toast(`Backend error: ${err.message}`, 'error');
      }
      render();
    };
  }

  function renderFees(container) {
    const classes = ['All', ...getClasses()];
    const classStudents = state.students.filter(s => ui.feeClassFilter === 'All' || s.className === ui.feeClassFilter);
    const q = (ui.feeSearch || '').trim().toLowerCase();
    const matchSearch = (s) => !q || [s.name, s.rollNo, s.parentName, s.phone, s.className].some(v => String(v || '').toLowerCase().includes(q));

    if (ui.feeViewMode === 'ledger') {
      let yExpected = 0, yPaid = 0, yDue = 0;
      const ledgerCards = classStudents.filter(matchSearch).map(s => {
        const { ledger, html } = renderMonthGridHTML(s, ui.feeYear, 'data-open-month');
        yExpected += ledger.expected;
        yPaid += ledger.paid;
        yDue += ledger.due;
        return { student: s, ledger, html };
      });
      const yPct = yExpected ? Math.round((Math.min(yPaid, yExpected) / yExpected) * 100) : 0;

      container.innerHTML = `
        <div class="row-between">
          <div>
            <h2 class="h2">Fee Record (Month-Wise)</h2>
            <div class="text-xs muted">Monthly record for every student</div>
          </div>
          <button id="btn-export-monthwise" class="btn btn-outline btn-sm">${ico.download} CSV</button>
        </div>

        <div class="seg-tabs-2">
          <button data-fee-view="ledger" class="seg-btn active">Month-Wise Ledger</button>
          <button data-fee-view="monthly" class="seg-btn">Single Month</button>
        </div>

        <div class="year-bar">
          <button id="btn-year-prev" class="btn btn-outline btn-sm">◀</button>
          <span class="year-label">${ui.feeYear} Fee Ledger</span>
          <button id="btn-year-next" class="btn btn-outline btn-sm">▶</button>
        </div>

        <div class="grid-2">
          <div class="search-wrap">
            ${ico.search}
            <input id="fee-search" class="input" type="search" value="${esc(ui.feeSearch)}" placeholder="Search student..." />
          </div>
          <select id="fee-class" class="select">
            ${classes.map(c => `<option value="${esc(c)}" ${ui.feeClassFilter === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </div>

        <div class="card stack-sm">
          <div class="grid-3" style="text-align:center">
            <div><div class="text-xs muted">${ui.feeYear} Expected</div><div class="text-sm font-bold tabular">${esc(formatMoney(yExpected, state.settings.currency))}</div></div>
            <div><div class="text-xs muted">Collected</div><div class="text-sm font-bold text-success tabular">${esc(formatMoney(yPaid, state.settings.currency))}</div></div>
            <div><div class="text-xs muted">Total Due</div><div class="text-sm font-bold text-danger tabular">${esc(formatMoney(yDue, state.settings.currency))}</div></div>
          </div>
          <div class="progress"><div style="width:${yPct}%; background:var(--success)"></div></div>
          <div class="row-wrap text-xs muted" style="justify-content:space-between">
            <span>Tap a month to record or edit a fee</span>
            <span>${yPct}% collected</span>
          </div>
        </div>

        <div class="stack-sm">
          ${ledgerCards.length ? ledgerCards.map(({ student: s, ledger, html }) => `
            <div class="card stack-sm">
              <div class="row-between">
                <button data-view-student-fee="${s.id}" class="min-w-0" style="text-align:left">
                  <div class="text-sm font-bold truncate">${esc(s.name)} <span class="text-xs muted">#${esc(s.rollNo)} · ${esc(s.className)}</span></div>
                  <div class="text-xs muted truncate">${esc(s.parentName)} · ${esc(formatMoney(s.monthlyFee, state.settings.currency))}/mo</div>
                </button>
                <div style="text-align:right;flex-shrink:0">
                  ${ledger.due > 0
                    ? `<span class="badge badge-danger">Due ${esc(formatMoney(ledger.due, state.settings.currency))}</span>`
                    : `<span class="badge badge-success">Clear ✓</span>`}
                  <div class="text-xs muted" style="margin-top:2px">${ledger.paidMonths} Paid${ledger.dueMonths ? ` · ${ledger.dueMonths} Due` : ''}</div>
                </div>
              </div>
              ${html}
            </div>
          `).join('') : `<div class="card empty-state">No students match this filter.</div>`}
        </div>
      `;

      container.querySelectorAll('[data-fee-view]').forEach(b => b.onclick = () => { ui.feeViewMode = b.dataset.feeView; renderFees(container); });
      document.getElementById('btn-year-prev').onclick = () => { ui.feeYear -= 1; renderFees(container); };
      document.getElementById('btn-year-next').onclick = () => { ui.feeYear += 1; renderFees(container); };
      document.getElementById('btn-export-monthwise').onclick = () => exportMonthWiseFeesCSV(ui.feeYear);
      document.getElementById('fee-class').onchange = (e) => { ui.feeClassFilter = e.target.value; renderFees(container); };
      document.getElementById('fee-search').oninput = (e) => {
        ui.feeSearch = e.target.value;
        const pos = e.target.selectionStart;
        renderFees(container);
        const next = document.getElementById('fee-search');
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      };
      container.querySelectorAll('[data-open-month]').forEach(btn => {
        btn.onclick = () => {
          const [sid, m] = btn.dataset.openMonth.split('|');
          openFeeModal(sid, m);
        };
      });
      container.querySelectorAll('[data-view-student-fee]').forEach(btn => {
        btn.onclick = () => openStudentDetail(btn.dataset.viewStudentFee);
      });
      return;
    }

    // Single-Month Collection View
    let expected = 0, collected = 0;
    const rows = classStudents.map(s => {
      const fs = getFeeSummary(s, ui.feeMonth);
      expected += fs.total;
      collected += Math.min(fs.paid, fs.total);
      return { student: s, ...fs };
    });
    const pending = Math.max(0, expected - collected);
    const pct = expected ? Math.round((collected / expected) * 100) : 0;
    const filtered = rows.filter(r => {
      if (ui.feeStatusFilter === 'All') return true;
      if (ui.feeStatusFilter === 'Unpaid') return r.status === 'Unpaid';
      if (ui.feeStatusFilter === 'Partial') return r.status === 'Partial';
      if (ui.feeStatusFilter === 'Paid') return r.status === 'Paid';
      return true;
    });
    const pendingRows = rows.filter(r => r.balance > 0);

    container.innerHTML = `
      <div class="row-between">
        <div>
          <h2 class="h2">Fee Record (Mahana Fee)</h2>
          <div class="text-xs muted">${formatMonthNice(ui.feeMonth)}</div>
        </div>
        ${pendingRows.length ? `<button id="btn-remind-all" class="btn btn-warn-soft btn-sm">Remind (${pendingRows.length})</button>` : ''}
      </div>

      <div class="seg-tabs-2">
        <button data-fee-view="ledger" class="seg-btn">Month-Wise Ledger</button>
        <button data-fee-view="monthly" class="seg-btn active">Single Month</button>
      </div>

      <div class="grid-2">
        <label class="field">
          <span class="field-label">Month</span>
          <input id="fee-month" class="input" type="month" value="${esc(ui.feeMonth)}" />
        </label>
        <label class="field">
          <span class="field-label">Class</span>
          <select id="fee-class" class="select">
            ${classes.map(c => `<option value="${esc(c)}" ${ui.feeClassFilter === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </label>
      </div>

      <div class="card stack-sm">
        <div class="grid-3" style="text-align:center">
          <div><div class="text-xs muted">Expected</div><div class="text-sm font-bold tabular">${esc(formatMoney(expected, state.settings.currency))}</div></div>
          <div><div class="text-xs muted">Collected</div><div class="text-sm font-bold text-success tabular">${esc(formatMoney(collected, state.settings.currency))}</div></div>
          <div><div class="text-xs muted">Pending</div><div class="text-sm font-bold text-danger tabular">${esc(formatMoney(pending, state.settings.currency))}</div></div>
        </div>
        <div class="progress"><div style="width:${pct}%; background:var(--success)"></div></div>
        <div class="text-xs muted" style="text-align:right">${pct}% collected</div>
      </div>

      <div class="chip-bar">
        ${['All', 'Unpaid', 'Partial', 'Paid'].map(st => `<button data-fee-status="${st}" class="chip ${ui.feeStatusFilter === st ? 'active' : ''}">${st}</button>`).join('')}
      </div>

      <div class="stack-sm">
        ${filtered.length ? filtered.map(({ student: s, total, paid, balance, status }) => {
          const bc = status === 'Paid' ? 'badge-success' : status === 'Partial' ? 'badge-warning' : status === 'Waived' || status === 'N/A' ? 'badge-neutral' : 'badge-danger';
          const remMsg = reminderText(s);
          const yearDue = getStudentYearLedger(s, Number(ui.feeMonth.slice(0, 4)) || ui.feeYear).due;
          return `
            <div class="card">
              <div class="row-between">
                <div class="min-w-0">
                  <div class="text-sm font-bold truncate">${esc(s.name)} <span class="text-xs muted">(${esc(s.className)})</span></div>
                  <div class="text-xs muted">${esc(s.parentName)} · ${esc(s.phone)}</div>
                </div>
                <span class="badge ${bc}">${status}</span>
              </div>
              <div class="text-xs muted" style="margin-top:6px">
                Fee: <strong style="color:var(--text)">${esc(formatMoney(total, state.settings.currency))}</strong>
                · Paid: <strong class="text-success">${esc(formatMoney(paid, state.settings.currency))}</strong>
                ${balance > 0 ? ` · Due: <strong class="text-danger">${esc(formatMoney(balance, state.settings.currency))}</strong>` : ''}
                ${yearDue > balance ? ` · <span class="text-danger">Total Year Due: ${esc(formatMoney(yearDue, state.settings.currency))}</span>` : ''}
              </div>
              <div class="sep-top row-wrap">
                ${balance > 0 ? `
                  <button data-collect="${s.id}" class="btn btn-primary btn-sm">Manage / Collect</button>
                  <a href="${waUrl(s.phone, remMsg)}" target="_blank" rel="noopener noreferrer" data-fee-rem="${s.id}" data-ch="WhatsApp" class="btn btn-wa-soft btn-sm">${ico.wa} Remind</a>
                  <a href="${smsUrl(s.phone, remMsg)}" data-fee-rem="${s.id}" data-ch="SMS" class="btn btn-outline btn-sm">${ico.sms} SMS</a>
                ` : `
                  <button data-receipt="${s.id}" class="btn btn-wa-soft btn-sm">${ico.receipt} Receipt</button>
                  <button data-collect="${s.id}" class="btn btn-outline btn-sm">Edit Month</button>
                `}
                ${paid > 0 && balance > 0 ? `<button data-receipt="${s.id}" class="btn btn-outline btn-sm">${ico.receipt} Receipt</button>` : ''}
                <button data-view-ledger="${s.id}" class="btn btn-outline btn-sm">Full Record</button>
              </div>
            </div>
          `;
        }).join('') : `<div class="card empty-state">No records match this filter.</div>`}
      </div>
    `;

    container.querySelectorAll('[data-fee-view]').forEach(b => b.onclick = () => { ui.feeViewMode = b.dataset.feeView; renderFees(container); });
    document.getElementById('fee-month').onchange = (e) => { ui.feeMonth = e.target.value || currentMonthStr(); renderFees(container); };
    document.getElementById('fee-class').onchange = (e) => { ui.feeClassFilter = e.target.value; renderFees(container); };
    container.querySelectorAll('[data-fee-status]').forEach(b => b.onclick = () => { ui.feeStatusFilter = b.dataset.feeStatus; renderFees(container); });
    container.querySelectorAll('[data-collect]').forEach(b => b.onclick = () => openFeeModal(b.dataset.collect, ui.feeMonth));
    container.querySelectorAll('[data-receipt]').forEach(b => b.onclick = () => openReceiptModal(b.dataset.receipt, ui.feeMonth));
    container.querySelectorAll('[data-view-ledger]').forEach(b => b.onclick = () => openStudentDetail(b.dataset.viewLedger));
    container.querySelectorAll('[data-fee-rem]').forEach(a => a.addEventListener('click', () => {
      const s = state.students.find(x => x.id === a.dataset.feeRem);
      addLog(`Fee Reminder (${a.dataset.ch})`, s ? `${s.name} (${ui.feeMonth})` : '', a.dataset.ch);
      saveState(false);
    }));
    const rAll = document.getElementById('btn-remind-all');
    if (rAll) rAll.onclick = () => openFeeReminderQueue(pendingRows);
  }


  function renderWhatsApp(container) {
    if (!ui.waSelectedGroupId && state.groups.length) ui.waSelectedGroupId = state.groups[0].id;
    if (!ui.waSelectedStudentId && state.students.length) ui.waSelectedStudentId = state.students[0].id;
    if (!ui.waMessage && state.templates.length) {
      const def = state.templates.find(t => t.category === 'group') || state.templates[0];
      ui.waMessage = def.body;
      ui.waSelectedTemplateId = def.id;
    }
    const classes = ['All', ...getClasses()];
    let recipients = [];
    if (ui.waTargetType === 'single') {
      const s = state.students.find(x => x.id === ui.waSelectedStudentId);
      if (s) recipients = [s];
    } else if (ui.waTargetType === 'class') {
      recipients = state.students.filter(s => ui.waSelectedClass === 'All' || s.className === ui.waSelectedClass);
    } else if (ui.waTargetType === 'absent') {
      recipients = getTodayAbsent(todayStr(), 'All');
    } else if (ui.waTargetType === 'pending') {
      recipients = state.students.filter(s => getFeeSummary(s, currentMonthStr()).balance > 0);
    }
    const grp = state.groups.find(g => g.id === ui.waSelectedGroupId);
    const sample = recipients[0] || state.students[0] || { name: 'Student Name', parentName: 'Parent', className: 'Class 1', monthlyFee: 3500 };
    const preview = fillTemplate(ui.waMessage, {
      student: sample.name,
      parent: sample.parentName,
      className: ui.waTargetType === 'group' && grp ? grp.className : sample.className,
      amount: getFeeSummary(sample, currentMonthStr()).balance || sample.monthlyFee,
      month: currentMonthStr(),
      date: todayStr()
    });

    container.innerHTML = `
      <div>
        <h2 class="h2">WhatsApp & Groups</h2>
        <div class="text-xs muted">Send announcements to parents and WhatsApp groups</div>
      </div>

      <div class="seg-tabs">
        ${[['send', 'Send Msg'], ['groups', `Groups (${state.groups.length})`], ['templates', 'Templates']].map(([id, lbl]) => `
          <button data-wa-sub="${id}" class="seg-btn ${ui.waSubTab === id ? 'active' : ''}">${lbl}</button>
        `).join('')}
      </div>

      ${ui.waSubTab === 'send' ? `
        <div class="card stack-md">
          <label class="field">
            <span class="field-label">Kise Message Bhejna Hai?</span>
            <select id="wa-target-type" class="select">
              <option value="group" ${ui.waTargetType === 'group' ? 'selected' : ''}>WhatsApp Group (Copy & Open)</option>
              <option value="single" ${ui.waTargetType === 'single' ? 'selected' : ''}>Single Parent</option>
              <option value="class" ${ui.waTargetType === 'class' ? 'selected' : ''}>Whole Class Parents (Queue)</option>
              <option value="absent" ${ui.waTargetType === 'absent' ? 'selected' : ''}>Absent Students Today (${getTodayAbsent(todayStr(), 'All').length})</option>
              <option value="pending" ${ui.waTargetType === 'pending' ? 'selected' : ''}>Pending Fee Parents (${state.students.filter(s => getFeeSummary(s, currentMonthStr()).balance > 0).length})</option>
            </select>
          </label>

          ${ui.waTargetType === 'group' ? `
            <label class="field">
              <span class="field-label">Select Group</span>
              <select id="wa-group-select" class="select">
                ${state.groups.length ? state.groups.map(g => `<option value="${g.id}" ${ui.waSelectedGroupId === g.id ? 'selected' : ''}>${esc(g.name)} (${esc(g.className)})</option>`).join('') : `<option value="">No groups yet</option>`}
              </select>
            </label>
          ` : ui.waTargetType === 'single' ? `
            <label class="field">
              <span class="field-label">Select Student / Parent</span>
              <select id="wa-student-select" class="select">
                ${state.students.map(s => `<option value="${s.id}" ${ui.waSelectedStudentId === s.id ? 'selected' : ''}>${esc(s.name)} — ${esc(s.parentName)} (${esc(s.phone)})</option>`).join('')}
              </select>
            </label>
          ` : ui.waTargetType === 'class' ? `
            <label class="field">
              <span class="field-label">Select Class</span>
              <select id="wa-class-select" class="select">
                ${classes.map(c => `<option value="${esc(c)}" ${ui.waSelectedClass === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              </select>
            </label>
          ` : ''}

          <label class="field">
            <span class="field-label">Template (Optional)</span>
            <select id="wa-template-select" class="select">
              <option value="">— Custom message —</option>
              ${state.templates.map(t => `<option value="${t.id}" ${ui.waSelectedTemplateId === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
            </select>
          </label>

          <div class="field">
            <span class="field-label">Message</span>
            <textarea id="wa-message-box" class="textarea" rows="5" placeholder="Write your message...">${esc(ui.waMessage)}</textarea>
            <div class="row-wrap" style="gap:5px; margin-top:4px">
              ${['{student}', '{parent}', '{class}', '{date}', '{month}', '{amount}', '{school}'].map(tok => `<button type="button" data-insert-tok="${tok}" class="token-chip">${tok}</button>`).join('')}
            </div>
          </div>

          <div class="stack-sm">
            <span class="field-label">Preview ${ui.waTargetType === 'group' && grp ? `(${esc(grp.name)})` : recipients.length ? `(for ${esc(sample.name)})` : ''}</span>
            <pre id="wa-preview" class="preview-box">${esc(preview)}</pre>
          </div>

          ${ui.waTargetType === 'group' ? `
            <div class="row-wrap">
              <button id="wa-group-copy-open" class="btn btn-wa flex-1">${ico.wa} Copy & Open ${grp?.inviteLink ? 'Group Link' : 'WhatsApp'}</button>
              <button id="wa-copy-only" class="btn btn-outline">${ico.copy} Copy</button>
            </div>
            <div class="text-xs muted">WhatsApp does not allow pre-filled group messages. This button copies the text and opens the group.</div>
          ` : ui.waTargetType === 'single' && recipients[0] ? `
            <div class="grid-3">
              <a id="wa-single-open" href="${waUrl(recipients[0].phone, preview)}" target="_blank" rel="noopener noreferrer" class="btn btn-wa btn-sm">${ico.wa} WhatsApp</a>
              <a id="sms-single-open" href="${smsUrl(recipients[0].phone, preview)}" class="btn btn-primary btn-sm">${ico.sms} SMS</a>
              <button id="wa-copy-only" class="btn btn-outline btn-sm">${ico.copy} Copy</button>
            </div>
          ` : `
            <div class="row-wrap">
              <button id="wa-start-queue" class="btn btn-primary flex-1" ${recipients.length ? '' : 'disabled'}>${ico.wa} Start Queue (${recipients.length})</button>
              <button id="wa-copy-numbers" class="btn btn-outline">${ico.copy} Numbers</button>
            </div>
          `}
        </div>

        <div class="card stack-sm">
          <div class="row-between">
            <h3 class="h3">Recent Sent Log</h3>
            ${state.messageLogs.length ? `<button id="btn-clear-logs" class="text-xs muted">Clear</button>` : ''}
          </div>
          ${state.messageLogs.length ? `
            <div class="divider-list">
              ${state.messageLogs.slice(0, 12).map(l => `
                <div class="row-between" style="padding:7px 0">
                  <div class="min-w-0">
                    <div class="text-xs font-bold truncate">${esc(l.title)}</div>
                    <div class="text-xs muted truncate">${esc(l.recipient)}</div>
                  </div>
                  <span class="text-xs muted">${esc(l.at.split(' ')[1] || l.at)}</span>
                </div>
              `).join('')}
            </div>
          ` : `<div class="text-xs muted">No messages sent from this app yet.</div>`}
        </div>
      ` : ui.waSubTab === 'groups' ? `
        <div class="row-between">
          <span class="text-xs muted">Saved school & class groups</span>
          <button id="btn-add-group" class="btn btn-primary btn-sm">${ico.plus} Add Group</button>
        </div>
        <div class="stack-sm">
          ${state.groups.length ? state.groups.map(g => `
            <div class="card stack-sm">
              <div class="row-between">
                <div class="min-w-0">
                  <div class="text-sm font-bold truncate">${esc(g.name)}</div>
                  <div class="text-xs muted">${esc(g.className)}${g.description ? ` · ${esc(g.description)}` : ''}</div>
                </div>
                <div class="row" style="gap:5px">
                  <button data-edit-group="${g.id}" class="icon-btn" style="width:32px;height:32px">${ico.edit}</button>
                  <button data-del-group="${g.id}" class="icon-btn" style="width:32px;height:32px;color:var(--danger);background:var(--danger-soft);border-color:transparent">${ico.trash}</button>
                </div>
              </div>
              <div class="row-wrap">
                <button data-msg-group="${g.id}" class="btn btn-wa-soft btn-sm">${ico.wa} Message Group</button>
                ${g.inviteLink ? `<a href="${esc(g.inviteLink)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">${ico.ext} Open Link</a>` : ''}
              </div>
            </div>
          `).join('') : `<div class="card empty-state">No groups saved yet.</div>`}
        </div>
      ` : `
        <div class="row-between">
          <span class="text-xs muted">Editable SMS & WhatsApp templates</span>
          <button id="btn-add-tpl" class="btn btn-primary btn-sm">${ico.plus} Add Template</button>
        </div>
        <div class="stack-sm">
          ${state.templates.map(t => `
            <div class="card stack-sm">
              <div class="row-between">
                <div>
                  <div class="text-sm font-bold">${esc(t.name)}</div>
                  <span class="badge badge-neutral">${esc(t.category || 'custom')}</span>
                </div>
                <div class="row" style="gap:5px">
                  <button data-edit-tpl="${t.id}" class="icon-btn" style="width:32px;height:32px">${ico.edit}</button>
                  <button data-del-tpl="${t.id}" class="icon-btn" style="width:32px;height:32px;color:var(--danger);background:var(--danger-soft);border-color:transparent">${ico.trash}</button>
                </div>
              </div>
              <pre class="preview-box muted">${esc(t.body)}</pre>
              <div><button data-use-tpl="${t.id}" class="btn btn-primary-soft btn-sm">Use Template</button></div>
            </div>
          `).join('')}
        </div>
      `}
    `;

    container.querySelectorAll('[data-wa-sub]').forEach(b => b.onclick = () => { ui.waSubTab = b.dataset.waSub; renderWhatsApp(container); });

    if (ui.waSubTab === 'send') {
      document.getElementById('wa-target-type').onchange = (e) => { ui.waTargetType = e.target.value; renderWhatsApp(container); };
      const gs = document.getElementById('wa-group-select'); if (gs) gs.onchange = (e) => { ui.waSelectedGroupId = e.target.value; renderWhatsApp(container); };
      const ss = document.getElementById('wa-student-select'); if (ss) ss.onchange = (e) => { ui.waSelectedStudentId = e.target.value; renderWhatsApp(container); };
      const cs = document.getElementById('wa-class-select'); if (cs) cs.onchange = (e) => { ui.waSelectedClass = e.target.value; renderWhatsApp(container); };
      document.getElementById('wa-template-select').onchange = (e) => {
        ui.waSelectedTemplateId = e.target.value;
        const t = state.templates.find(x => x.id === e.target.value);
        if (t) ui.waMessage = t.body;
        renderWhatsApp(container);
      };
      document.getElementById('wa-message-box').oninput = (e) => {
        ui.waMessage = e.target.value;
        const nextPrev = fillTemplate(ui.waMessage, {
          student: sample.name,
          parent: sample.parentName,
          className: ui.waTargetType === 'group' && grp ? grp.className : sample.className,
          amount: getFeeSummary(sample, currentMonthStr()).balance || sample.monthlyFee,
          month: currentMonthStr(),
          date: todayStr()
        });
        document.getElementById('wa-preview').textContent = nextPrev;
        const so = document.getElementById('wa-single-open'); if (so && recipients[0]) so.href = waUrl(recipients[0].phone, nextPrev);
        const mo = document.getElementById('sms-single-open'); if (mo && recipients[0]) mo.href = smsUrl(recipients[0].phone, nextPrev);
      };
      container.querySelectorAll('[data-insert-tok]').forEach(b => b.onclick = () => {
        ui.waMessage = (ui.waMessage || '') + b.dataset.insertTok;
        renderWhatsApp(container);
      });
      const cp = document.getElementById('wa-copy-only'); if (cp) cp.onclick = () => copyText(preview, 'Message copied');
      const gb = document.getElementById('wa-group-copy-open');
      if (gb) gb.onclick = async () => {
        await copyText(preview, 'Copied! Paste inside WhatsApp Group');
        addLog('Group Broadcast', grp ? grp.name : 'WhatsApp Group', 'WhatsApp');
        saveState(false);
        window.open(grp?.inviteLink || 'https://wa.me/', '_blank', 'noopener,noreferrer');
      };
      const so = document.getElementById('wa-single-open'); if (so) so.addEventListener('click', () => { addLog('Parent Message', recipients[0].name, 'WhatsApp'); saveState(false); });
      const mo = document.getElementById('sms-single-open'); if (mo) mo.addEventListener('click', () => { addLog('Parent Message', recipients[0].name, 'SMS'); saveState(false); });
      const qb = document.getElementById('wa-start-queue');
      if (qb) qb.onclick = () => {
        const items = recipients.map(s => ({
          studentId: s.id, name: s.name, className: s.className, parentName: s.parentName, phone: s.phone,
          text: fillTemplate(ui.waMessage, { student: s.name, parent: s.parentName, className: s.className, date: todayStr(), month: currentMonthStr(), amount: getFeeSummary(s, currentMonthStr()).balance || s.monthlyFee }),
          sent: false
        }));
        openQueueModal('Broadcast Queue', items, ui.waTargetType === 'absent' ? todayStr() : null);
      };
      const cn = document.getElementById('wa-copy-numbers'); if (cn) cn.onclick = () => copyText(recipients.map(s => s.phone).filter(Boolean).join(', '), `Copied ${recipients.length} number(s)`);
      const cl = document.getElementById('btn-clear-logs'); if (cl) cl.onclick = () => { state.messageLogs = []; saveState(false); renderWhatsApp(container); };
    } else if (ui.waSubTab === 'groups') {
      document.getElementById('btn-add-group').onclick = () => openGroupForm();
      container.querySelectorAll('[data-edit-group]').forEach(b => b.onclick = () => openGroupForm(b.dataset.editGroup));
      container.querySelectorAll('[data-del-group]').forEach(b => b.onclick = () => { state.groups = state.groups.filter(g => g.id !== b.dataset.delGroup); saveState(); toast('Group deleted'); renderWhatsApp(container); });
      container.querySelectorAll('[data-msg-group]').forEach(b => b.onclick = () => { ui.waSelectedGroupId = b.dataset.msgGroup; ui.waTargetType = 'group'; ui.waSubTab = 'send'; renderWhatsApp(container); });
    } else {
      document.getElementById('btn-add-tpl').onclick = () => openTemplateForm();
      container.querySelectorAll('[data-edit-tpl]').forEach(b => b.onclick = () => openTemplateForm(b.dataset.editTpl));
      container.querySelectorAll('[data-del-tpl]').forEach(b => b.onclick = () => {
        if (state.templates.length <= 1) return toast('Keep at least 1 template', 'error');
        state.templates = state.templates.filter(t => t.id !== b.dataset.delTpl); saveState(); toast('Template deleted'); renderWhatsApp(container);
      });
      container.querySelectorAll('[data-use-tpl]').forEach(b => b.onclick = () => {
        const t = state.templates.find(x => x.id === b.dataset.useTpl); if (!t) return;
        ui.waSelectedTemplateId = t.id; ui.waMessage = t.body; ui.waSubTab = 'send'; renderWhatsApp(container);
      });
    }
  }

  // ---- Modals ----
  function openStudentForm(studentId = null) {
    const s = studentId ? state.students.find(x => x.id === studentId) : null;
    openModal(`
      <div class="modal-head">
        <h3 class="h3">${s ? 'Edit Student' : 'Add New Student'}</h3>
        <button data-close class="icon-btn" style="width:32px;height:32px">${ico.close}</button>
      </div>
      <form id="student-form" class="modal-body">
        <div class="grid-2">
          <label class="field"><span class="field-label">Student Name *</span><input required class="input" name="name" value="${esc(s?.name || '')}" placeholder="Ali Hassan" /></label>
          <label class="field"><span class="field-label">Roll No *</span><input required class="input" name="rollNo" value="${esc(s?.rollNo || '')}" placeholder="104" /></label>
        </div>
        <div class="grid-2">
          <label class="field"><span class="field-label">Class *</span><input required class="input" name="className" list="cls-list" value="${esc(s?.className || '')}" placeholder="Class 1" /><datalist id="cls-list">${['Nursery', 'Prep', ...getClasses(), 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'].filter((v, i, a) => a.indexOf(v) === i).map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
          <label class="field"><span class="field-label">Monthly Fee (${esc(state.settings.currency)}) *</span><input required class="input" type="number" min="0" name="monthlyFee" value="${esc(s?.monthlyFee ?? 3500)}" /></label>
        </div>
        <div class="grid-2">
          <label class="field"><span class="field-label">Parent / Guardian *</span><input required class="input" name="parentName" value="${esc(s?.parentName || '')}" /></label>
          <label class="field"><span class="field-label">WhatsApp / Phone *</span><input required class="input" name="phone" value="${esc(s?.phone || '')}" placeholder="03001234567" /></label>
        </div>
        <div class="grid-2">
          <label class="field"><span class="field-label">Admission Month (Optional)</span><input class="input" type="month" name="admissionMonth" value="${esc(s?.admissionMonth || '')}" /></label>
          <label class="field"><span class="field-label">Notes (Optional)</span><input class="input" name="notes" value="${esc(s?.notes || '')}" placeholder="Bus route, discount..." /></label>
        </div>
        <div class="grid-2" style="margin-top:4px">
          <button type="button" data-close class="btn btn-outline">Cancel</button>
          <button type="submit" class="btn btn-primary">${s ? 'Save Changes' : 'Add Student'}</button>
        </div>
      </form>
    `, (root) => {
      root.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
      root.querySelector('#student-form').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const data = {
          id: s?.id || uid('s'),
          name: fd.get('name').trim(),
          rollNo: fd.get('rollNo').trim(),
          className: fd.get('className').trim(),
          monthlyFee: Math.max(0, Number(fd.get('monthlyFee')) || 0),
          parentName: fd.get('parentName').trim(),
          phone: fd.get('phone').trim(),
          admissionMonth: String(fd.get('admissionMonth') || '').trim(),
          notes: fd.get('notes').trim()
        };
        if (s) {
          const idx = state.students.findIndex(x => x.id === s.id);
          if (idx >= 0) state.students[idx] = data;
          toast('Student updated', 'success');
        } else {
          state.students.push(data);
          toast('Student added', 'success');
        }
        saveState();
        closeModal();
        render();
      };
    });
  }

  function openStudentDetail(studentId, year = ui.studentDetailYear || ui.feeYear) {
    const s = state.students.find(x => x.id === studentId);
    if (!s) return;
    ui.studentDetailYear = year;
    const fees = state.fees.filter(f => f.studentId === s.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    let pCnt = 0, aCnt = 0, lCnt = 0;
    Object.values(state.attendance).forEach(d => { if (d[s.id] === 'P') pCnt++; else if (d[s.id] === 'A') aCnt++; else if (d[s.id] === 'L') lCnt++; });
    const fs = getFeeSummary(s, currentMonthStr());
    const { ledger, html: monthGridHtml } = renderMonthGridHTML(s, year, 'data-sd-month');
    openModal(`
      <div class="modal-head">
        <div class="min-w-0">
          <h3 class="h3 truncate">${esc(s.name)}</h3>
          <div class="text-xs muted">Roll #${esc(s.rollNo)} · ${esc(s.className)}</div>
        </div>
        <button data-close class="icon-btn" style="width:32px;height:32px">${ico.close}</button>
      </div>
      <div class="modal-body">
        <div class="grid-3">
          <a href="${waUrl(s.phone, `Assalam-o-Alaikum ${s.parentName},\nRegarding ${s.name} (${s.className}) — ${state.settings.schoolName}`)}" target="_blank" rel="noopener noreferrer" class="btn btn-wa-soft btn-sm">${ico.wa} WhatsApp</a>
          <a href="${smsUrl(s.phone, '')}" class="btn btn-primary-soft btn-sm">${ico.sms} SMS</a>
          <a href="tel:${esc(normalizeSMS(s.phone))}" class="btn btn-outline btn-sm">${ico.call} Call</a>
        </div>
        <div class="receipt-box">
          <div><span class="muted">Parent:</span> <strong>${esc(s.parentName)}</strong></div>
          <div><span class="muted">Phone:</span> <strong>${esc(s.phone)}</strong></div>
          <div><span class="muted">Monthly Fee:</span> <strong>${esc(formatMoney(s.monthlyFee, state.settings.currency))}</strong> (${fs.status} this month)</div>
          ${s.admissionMonth ? `<div><span class="muted">Admission Month:</span> <strong>${esc(formatMonthNice(s.admissionMonth))}</strong></div>` : ''}
          ${s.notes ? `<div><span class="muted">Notes:</span> ${esc(s.notes)}</div>` : ''}
        </div>
        <div class="grid-3" style="text-align:center">
          <div class="sub-row" style="flex-direction:column;gap:2px"><strong class="text-success" style="font-size:18px">${pCnt}</strong><span class="text-xs muted">Present</span></div>
          <div class="sub-row" style="flex-direction:column;gap:2px"><strong class="text-danger" style="font-size:18px">${aCnt}</strong><span class="text-xs muted">Absent</span></div>
          <div class="sub-row" style="flex-direction:column;gap:2px"><strong class="text-warning" style="font-size:18px">${lCnt}</strong><span class="text-xs muted">Leave</span></div>
        </div>

        <!-- Month-Wise Fee Record -->
        <div class="stack-sm">
          <div class="row-between">
            <h4 class="h3">Month-Wise Fee Record</h4>
            <div class="row" style="gap:5px">
              <button type="button" id="sd-year-prev" class="btn btn-outline btn-sm" style="padding:3px 8px">◀</button>
              <span class="text-xs font-bold tabular">${year}</span>
              <button type="button" id="sd-year-next" class="btn btn-outline btn-sm" style="padding:3px 8px">▶</button>
            </div>
          </div>
          <div class="sub-row text-xs">
            <span>Paid: <strong class="text-success">${esc(formatMoney(ledger.paid, state.settings.currency))}</strong></span>
            <span>Due: <strong class="${ledger.due > 0 ? 'text-danger' : 'text-success'}">${esc(formatMoney(ledger.due, state.settings.currency))}</strong></span>
            <span>${ledger.paidMonths} Paid</span>
          </div>
          ${monthGridHtml}
          <div class="text-xs muted">Tap a month to collect, send a receipt or edit.</div>
        </div>

        <div class="stack-sm">
          <div class="row-between">
            <h4 class="h3">All Payments History</h4>
            <button id="sd-collect" class="text-xs font-bold text-primary">+ Record Fee</button>
          </div>
          ${fees.length ? `<div class="receipt-box divider-list">${fees.map(f => `<div class="row-between" style="padding:5px 0"><div><div class="font-bold text-xs">${esc(formatMonthNice(f.month))}</div><div class="text-xs muted">${esc(f.date)} · ${esc(f.method)}${f.note ? ` · ${esc(f.note)}` : ''}</div></div><strong class="text-success text-xs">${esc(formatMoney(f.amount, state.settings.currency))}</strong></div>`).join('')}</div>` : `<div class="text-xs muted">No payments recorded yet.</div>`}
        </div>
        <div class="grid-2 sep-top">
          <button id="sd-edit" class="btn btn-outline">${ico.edit} Edit</button>
          <button id="sd-delete" class="btn btn-danger-soft">${ico.trash} Delete</button>
        </div>
      </div>
    `, (root) => {
      root.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
      root.querySelector('#sd-year-prev').onclick = () => openStudentDetail(s.id, year - 1);
      root.querySelector('#sd-year-next').onclick = () => openStudentDetail(s.id, year + 1);
      root.querySelectorAll('[data-sd-month]').forEach(b => {
        b.onclick = () => {
          const [, m] = b.dataset.sdMonth.split('|');
          openFeeModal(s.id, m, () => openStudentDetail(s.id, year));
        };
      });
      root.querySelector('#sd-collect').onclick = () => openFeeModal(s.id, currentMonthStr(), () => openStudentDetail(s.id, year));
      root.querySelector('#sd-edit').onclick = () => openStudentForm(s.id);
      root.querySelector('#sd-delete').onclick = () => openConfirmModal(`Delete ${s.name}?`, 'Student record and fee history will be removed.', () => {
        state.students = state.students.filter(x => x.id !== s.id);
        state.fees = state.fees.filter(f => f.studentId !== s.id);
        if (state.feeOverrides) delete state.feeOverrides[s.id];
        Object.keys(state.attendance).forEach(d => delete state.attendance[d][s.id]);
        saveState(); toast('Student deleted'); closeModal(); render();
      });
    });
  }

  function getDues(student) {
    const now = currentMonthStr();
    const paidMonths = state.fees.filter(f => f.studentId === student.id).map(f => f.month).sort();
    const jan = `${now.slice(0, 4)}-01`;
    const start = student.admissionMonth || (paidMonths[0] && paidMonths[0] < jan ? paidMonths[0] : jan);
    let [y, m] = now.split('-').map(Number);
    const months = [];
    for (let i = 0; i < 12; i++) {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const balance = key >= start || (state.feeOverrides?.[student.id]?.[key] > 0) ? getFeeSummary(student, key).balance : 0;
      if (balance > 0) months.unshift({ month: key, balance });
      if (--m === 0) { m = 12; y--; }
    }
    return { months, total: months.reduce((t, x) => t + x.balance, 0) };
  }

  function duesLines(d) {
    return d.months.map(x => `- ${formatMonthNice(x.month)}: ${formatMoney(x.balance, state.settings.currency)}`).join('\n');
  }

  function money(n) {
    return formatMoney(n, state.settings.currency);
  }

  function reminderText(student) {
    const d = getDues(student);
    const cur = d.months.find(x => x.month === currentMonthStr())?.balance || 0;
    return `Dear ${student.parentName},\n${student.name} (${student.className})\nPrevious Arrears: ${money(d.total - cur)}\nCurrent Month Due: ${money(cur)}\nTotal Outstanding: ${money(d.total)}\n${duesLines(d)}\nKindly clear the dues at your earliest.\n${state.settings.schoolName}`;
  }

  function receiptNo(p) {
    return p?.receiptNo ? String(p.receiptNo) : '-';
  }

  function receiptInfo(student, last) {
    const parts = !last ? [] : last.receiptNo ? state.fees.filter(f => f.studentId === student.id && f.receiptNo === last.receiptNo) : [last];
    const paid = parts.reduce((t, f) => t + (Number(f.amount) || 0), 0);
    if (last?.snap) return { ...last.snap, parts, paid, total: last.snap.previous + last.snap.current, remaining: Math.max(0, last.snap.previous + last.snap.current - paid) };
    const now = currentMonthStr();
    const remaining = getDues(student).total;
    const current = getFeeSummary(student, now).balance + parts.filter(f => f.month === now).reduce((t, f) => t + (Number(f.amount) || 0), 0);
    return { parts, paid, remaining, current, previous: Math.max(0, remaining + paid - current), total: remaining + paid };
  }

  function receiptText(student, last) {
    const i = receiptInfo(student, last);
    return `Dear ${student.parentName},\n${student.name} (${student.className})\nReceipt No: ${receiptNo(last)} (${last?.date || todayStr()})\nPrevious Arrears: ${money(i.previous)}\nCurrent Month Fee: ${money(i.current)}\nTotal Payable: ${money(i.total)}\nAmount Received: ${money(i.paid)}\nBalance: ${money(i.remaining)}\n${i.paid > i.total ? `Advance: ${money(i.paid - i.total)}\n` : ''}Shukriya,\n${state.settings.schoolName}`;
  }

  function payFee(student, month, amount, info) {
    const before = getDues(student);
    const now = currentMonthStr();
    const extra = month > now ? getFeeSummary(student, month).balance : 0;
    const current = (before.months.find(x => x.month === now)?.balance || 0) + extra;
    const snap = { previous: before.total + extra - current, current };
    const due = before.months;
    if (!due.some(x => x.month === month)) due.push({ month, balance: getFeeSummary(student, month).balance });
    due.sort((a, b) => a.month.localeCompare(b.month));
    const parts = [];
    let left = amount;
    for (const x of due) {
      const take = Math.min(left, x.balance);
      if (take > 0) { parts.push({ month: x.month, amount: take }); left -= take; }
    }
    let [y, m] = (month > now ? month : now).split('-').map(Number);
    for (let i = 0; i < 24 && left > 0; i++) {
      if (++m > 12) { m = 1; y++; }
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const take = Math.min(left, getFeeSummary(student, key).balance);
      if (take > 0) { parts.push({ month: key, amount: take }); left -= take; }
    }
    if (left > 0) {
      const own = parts.find(p => p.month === month);
      if (own) own.amount += left; else parts.push({ month, amount: left });
    }
    parts.forEach(p => state.fees.push({ id: uid('f'), studentId: student.id, ...p, ...info, snap }));
  }

  function openFeeModal(studentId, month, onBack = null) {
    const s = state.students.find(x => x.id === studentId);
    if (!s) return;
    const fs = getFeeSummary(s, month);
    const bc = fs.status === 'Paid' ? 'badge-success' : fs.status === 'Partial' ? 'badge-warning' : fs.status === 'Waived' || fs.status === 'N/A' ? 'badge-neutral' : 'badge-danger';
    const remMsg = reminderText(s);

    openModal(`
      <div class="modal-head">
        <div class="min-w-0">
          <h3 class="h3 truncate">${esc(s.name)} — ${esc(formatMonthNice(month))}</h3>
          <div class="text-xs muted">${esc(s.className)} · Roll #${esc(s.rollNo)}</div>
        </div>
        <button data-close class="icon-btn" style="width:32px;height:32px">${ico.close}</button>
      </div>
      <div class="modal-body">
        <div class="sub-row">
          <div class="text-xs">
            Fee: <strong>${esc(formatMoney(fs.total, state.settings.currency))}</strong>
            · Paid: <strong class="text-success">${esc(formatMoney(fs.paid, state.settings.currency))}</strong>
            · Due: <strong class="${fs.balance > 0 ? 'text-danger' : 'text-success'}">${esc(formatMoney(fs.balance, state.settings.currency))}</strong>
          </div>
          <span class="badge ${bc}">${esc(fs.status)}</span>
        </div>

        <!-- Add Payment Form -->
        <div class="text-xs font-bold">Total outstanding: ${esc(money(getDues(s).total))}</div>
        <form id="fee-form" class="stack-sm">
          <label class="field"><span class="field-label">Receipt No *</span><input required class="input" name="receiptNo" /></label>
          <div class="h3" style="font-size:13px">Add Payment (${esc(formatMonthNice(month))})</div>
          <div class="grid-2">
            <label class="field"><span class="field-label">Amount (${esc(state.settings.currency)}) *</span><input required class="input" type="number" min="1" name="amount" value="${fs.balance > 0 ? fs.balance : (fs.total || s.monthlyFee)}" /></label>
            <label class="field"><span class="field-label">Date *</span><input required class="input" type="date" name="date" value="${todayStr()}" /></label>
          </div>
          <div class="grid-2">
            <label class="field"><span class="field-label">Method</span>
              <select class="select" name="method"><option>Cash</option><option>JazzCash</option><option>Easypaisa</option><option>Bank Transfer</option></select>
            </label>
            <label class="field"><span class="field-label">Note / TID</span><input class="input" name="note" placeholder="Optional TID" /></label>
          </div>
          <div class="grid-2">
            ${onBack ? `<button type="button" id="fm-back" class="btn btn-outline">◀ Back</button>` : `<button type="button" data-close class="btn btn-outline">Cancel</button>`}
            <button type="submit" class="btn btn-wa">Save Payment</button>
          </div>
        </form>

        <!-- Existing Payments for this Month -->
        ${fs.payments.length ? `
          <div class="stack-sm sep-top">
            <div class="h3" style="font-size:13px">Saved Payments (${fs.payments.length})</div>
            <div class="receipt-box divider-list">
              ${fs.payments.map(p => `
                <div class="row-between" style="padding:6px 0">
                  <div class="min-w-0">
                    <div class="text-xs font-bold">${esc(formatMoney(p.amount, state.settings.currency))} · ${esc(p.method)}</div>
                    <div class="text-xs muted truncate">${esc(p.date)}${p.note ? ` · ${esc(p.note)}` : ''}</div>
                  </div>
                  <button type="button" data-del-pay="${p.id}" class="icon-btn" style="width:30px;height:30px;color:var(--danger);background:var(--danger-soft);border-color:transparent" title="Delete payment">${ico.trash}</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Quick Actions -->
        <div class="grid-3 sep-top">
          ${fs.paid > 0 ? `<button type="button" id="fm-receipt" class="btn btn-wa-soft btn-sm">${ico.receipt} Receipt</button>` : `<a href="${waUrl(s.phone, remMsg)}" target="_blank" rel="noopener noreferrer" class="btn btn-wa-soft btn-sm">${ico.wa} Remind</a>`}
          <a href="${smsUrl(s.phone, remMsg)}" class="btn btn-primary-soft btn-sm">${ico.sms} SMS</a>
          <button type="button" id="fm-waive" class="btn btn-outline btn-sm">${fs.isWaived ? 'Restore Fee' : 'Waive (Off)'}</button>
        </div>

        <!-- Custom Fee Override for this Month -->
        <div class="stack-sm sep-top">
          <div class="text-xs font-bold muted">Is Mahine Ki Alag Fee (Optional — Exam fee / Discount)</div>
          <div class="row">
            <input id="fm-override-val" class="input flex-1" type="number" min="0" value="${fs.overridden ? fs.total : s.monthlyFee}" />
            <button type="button" id="fm-override-save" class="btn btn-outline btn-sm">Set Fee</button>
            ${fs.overridden ? `<button type="button" id="fm-override-reset" class="btn btn-outline btn-sm">Reset</button>` : ''}
          </div>
        </div>
      </div>
    `, (root) => {
      root.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
      const backBtn = root.querySelector('#fm-back');
      if (backBtn && onBack) backBtn.onclick = onBack;
      root.querySelector('#fee-form').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const rno = String(fd.get('receiptNo')).trim();
        if (!rno) return toast('Enter a receipt number');
        if (state.fees.some(f => String(f.receiptNo) === rno)) return toast('This receipt number already exists');
        const amt = Math.max(1, Number(fd.get('amount')) || 0);
        const wajib = getDues(s).total + (month > currentMonthStr() ? getFeeSummary(s, month).balance : 0);
        if (amt > wajib && !confirm(`Payable is ${money(wajib)}, but you entered ${money(amt)}. ${money(amt - wajib)} will be recorded as advance. Continue?`)) return;
        payFee(s, month, amt, {
          receiptNo: rno,
          date: fd.get('date') || todayStr(),
          method: fd.get('method'),
          note: fd.get('note').trim()
        });
        saveState();
        toast('Payment saved!', 'success');
        render();
        openReceiptModal(s.id, month, rno);
      };
      root.querySelectorAll('[data-del-pay]').forEach(btn => {
        btn.onclick = () => {
          const pid = btn.dataset.delPay;
          state.fees = state.fees.filter(f => f.id !== pid);
          saveState();
          toast('Payment removed');
          render();
          openFeeModal(s.id, month, onBack);
        };
      });
      const rcp = root.querySelector('#fm-receipt');
      if (rcp) rcp.onclick = () => openReceiptModal(s.id, month);
      root.querySelector('#fm-waive').onclick = () => {
        if (!state.feeOverrides) state.feeOverrides = {};
        if (!state.feeOverrides[s.id]) state.feeOverrides[s.id] = {};
        if (fs.isWaived) {
          delete state.feeOverrides[s.id][month];
          toast('Fee restored for this month');
        } else {
          state.feeOverrides[s.id][month] = 0;
          toast('Fee waived (Off) for this month', 'success');
        }
        saveState(); render(); openFeeModal(s.id, month, onBack);
      };
      root.querySelector('#fm-override-save').onclick = () => {
        const val = Math.max(0, Number(root.querySelector('#fm-override-val').value) || 0);
        if (!state.feeOverrides) state.feeOverrides = {};
        if (!state.feeOverrides[s.id]) state.feeOverrides[s.id] = {};
        state.feeOverrides[s.id][month] = val;
        saveState(); toast(`Fee set to ${formatMoney(val, state.settings.currency)}`, 'success'); render(); openFeeModal(s.id, month, onBack);
      };
      const rst = root.querySelector('#fm-override-reset');
      if (rst) rst.onclick = () => {
        if (state.feeOverrides && state.feeOverrides[s.id]) delete state.feeOverrides[s.id][month];
        saveState(); toast('Reset to default monthly fee'); render(); openFeeModal(s.id, month, onBack);
      };
    });
  }


  function openReceiptModal(studentId, month, rno) {
    const s = state.students.find(x => x.id === studentId);
    if (!s) return;
    const payments = state.fees.filter(f => f.studentId === s.id && f.month === month);
    const fs = getFeeSummary(s, month);
    const lastDate = payments[payments.length - 1]?.date || todayStr();
    const last = (rno && state.fees.find(f => f.studentId === s.id && f.receiptNo === rno)) || payments[payments.length - 1];
    const info = receiptInfo(s, last);
    const waMsg = receiptText(s, last);
    openModal(`
      <div class="modal-head no-print">
        <h3 class="h3">Fee Receipt</h3>
        <button data-close class="icon-btn" style="width:32px;height:32px">${ico.close}</button>
      </div>
      <div class="modal-body">
        <div class="receipt-box">
          <div class="receipt-head">
            <div style="font-size:15px;font-weight:800">${esc(state.settings.schoolName)}</div>
            <div class="text-xs muted">Fee Receipt · ${esc(last?.date || todayStr())}</div>
          </div>
          <div class="row-between"><span class="muted">Receipt No</span><strong>${esc(receiptNo(last))}</strong></div>
          <div class="row-between"><span class="muted">Student</span><strong>${esc(s.name)} (#${esc(s.rollNo)})</strong></div>
          <div class="row-between"><span class="muted">Class</span><strong>${esc(s.className)}</strong></div>
          <div class="row-between"><span class="muted">Parent</span><strong>${esc(s.parentName)}</strong></div>
          <div class="row-between"><span class="muted">Monthly Fee</span><strong>${esc(formatMoney(fs.total, state.settings.currency))}</strong></div>
          <div class="row-between"><span class="muted">Previous Arrears</span><strong>${esc(money(info.previous))}</strong></div>
          <div class="row-between"><span class="muted">Current Month Fee</span><strong>${esc(money(info.current))}</strong></div>
          <div class="row-between"><span class="muted">Total Payable</span><strong>${esc(money(info.total))}</strong></div>
          <div class="row-between"><span class="muted">Amount Received</span><strong class="text-success">${esc(money(info.paid))}</strong></div>
          <div class="row-between"><span class="muted">Balance</span><strong class="text-danger">${esc(money(info.remaining))}</strong></div>
          ${info.paid > info.total ? `<div class="row-between"><span class="muted">Advance</span><strong class="text-success">${esc(money(info.paid - info.total))}</strong></div>` : ''}
          <div class="sep-top stack-sm" style="gap:4px"><div class="text-xs muted">Payment allocation:</div>${info.parts.map(p => `<div class="row-between text-xs muted"><span>${esc(formatMonthNice(p.month))} · ${esc(p.method)}</span><span>${esc(money(p.amount))}</span></div>`).join('')}</div>
        </div>
        <div class="grid-3 no-print">
          <a href="${waUrl(s.phone, waMsg)}" target="_blank" rel="noopener noreferrer" class="btn btn-wa btn-sm">${ico.wa} WhatsApp</a>
          <a href="${smsUrl(s.phone, waMsg)}" class="btn btn-primary btn-sm">${ico.sms} SMS</a>
          <button id="rcp-copy" class="btn btn-outline btn-sm">${ico.copy} Copy</button>
          <button id="rcp-print" class="btn btn-outline btn-sm">Print</button>
        </div>
      </div>
    `, (root) => {
      root.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
      root.querySelector('#rcp-copy').onclick = () => copyText(waMsg, 'Receipt copied');
      root.querySelector('#rcp-print').onclick = () => window.print();
    });
  }

  function openAbsentQueue(dateStr, classFilter) {
    const list = getTodayAbsent(dateStr, classFilter);
    if (!list.length) return toast('No absent students found');
    const tpl = getTemplate(state.settings.absentTemplateId, 'absent').body;
    openQueueModal(`Absent Alerts (${formatDateNice(dateStr)})`, list.map(s => ({
      studentId: s.id, name: s.name, className: s.className, parentName: s.parentName, phone: s.phone,
      text: fillTemplate(tpl, { student: s.name, parent: s.parentName, className: s.className, date: dateStr }),
      sent: isAbsentAlertSent(dateStr, s.id)
    })), dateStr);
  }

  function openFeeReminderQueue() {
    const items = state.students.map(st => ({ st, d: getDues(st) })).filter(x => x.d.total > 0)
      .sort((a, b) => b.d.months.length - a.d.months.length)
      .map(({ st }) => ({ studentId: st.id, name: st.name, className: st.className, parentName: st.parentName, phone: st.phone, text: reminderText(st), sent: false }));
    if (!items.length) return toast('No pending fees!');
    openQueueModal('Fee Reminders', items, null);
  }

  function openQueueModal(title, items, absentDate = null) {
    let idx = Math.max(0, items.findIndex(x => !x.sent));
    function draw() {
      const done = items.filter(x => x.sent).length;
      const cur = items[idx];
      openModal(`
        <div class="modal-head">
          <div><h3 class="h3">${esc(title)}</h3><div class="text-xs muted">${done} / ${items.length} done</div></div>
          <button data-close class="icon-btn" style="width:32px;height:32px">${ico.close}</button>
        </div>
        <div class="modal-body">
          <div class="progress"><div style="width:${(done / items.length) * 100}%; background:var(--success)"></div></div>
          <div class="sub-row">
            <div class="min-w-0">
              <div class="text-sm font-bold truncate">${esc(cur.name)} <span class="muted text-xs">(${esc(cur.className)})</span></div>
              <div class="text-xs muted">${esc(cur.parentName)} · ${esc(cur.phone)}</div>
            </div>
            ${cur.sent ? `<span class="badge badge-success">Sent</span>` : ''}
          </div>
          <pre class="preview-box">${esc(cur.text)}</pre>
          <div class="grid-3">
            <a id="q-wa" href="${waUrl(cur.phone, cur.text)}" target="_blank" rel="noopener noreferrer" class="btn btn-wa btn-sm">${ico.wa} WhatsApp</a>
            <a id="q-sms" href="${smsUrl(cur.phone, cur.text)}" class="btn btn-primary btn-sm">${ico.sms} SMS</a>
            <button id="q-copy" class="btn btn-outline btn-sm">${ico.copy} Copy</button>
          </div>
          <div class="row-between sep-top">
            <button id="q-prev" class="btn btn-outline btn-sm" ${idx === 0 ? 'disabled' : ''}>Prev</button>
            <button id="q-mark" class="btn btn-primary-soft btn-sm">${cur.sent ? 'Sent ✓' : 'Mark Sent & Next'}</button>
            <button id="q-next" class="btn btn-outline btn-sm" ${idx >= items.length - 1 ? 'disabled' : ''}>Next</button>
          </div>
        </div>
      `, (root) => {
        root.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { closeModal(); render(); });
        const rec = (ch) => {
          cur.sent = true;
          if (absentDate) markAbsentAlertSent(absentDate, cur.studentId, ch);
          else { addLog(title, `${cur.name} (${ch})`, ch); saveState(false); }
          if (idx < items.length - 1) idx++;
          setTimeout(draw, 150);
        };
        root.querySelector('#q-wa').addEventListener('click', () => rec('WhatsApp'));
        root.querySelector('#q-sms').addEventListener('click', () => rec('SMS'));
        root.querySelector('#q-copy').onclick = () => copyText(cur.text, 'Copied');
        root.querySelector('#q-prev').onclick = () => { if (idx > 0) { idx--; draw(); } };
        root.querySelector('#q-next').onclick = () => { if (idx < items.length - 1) { idx++; draw(); } };
        root.querySelector('#q-mark').onclick = () => rec('Marked');
      });
    }
    draw();
  }

  function openGroupForm(groupId = null) {
    const g = groupId ? state.groups.find(x => x.id === groupId) : null;
    openModal(`
      <div class="modal-head">
        <h3 class="h3">${g ? 'Edit Group' : 'Add WhatsApp Group'}</h3>
        <button data-close class="icon-btn" style="width:32px;height:32px">${ico.close}</button>
      </div>
      <form id="group-form" class="modal-body">
        <label class="field"><span class="field-label">Group Name *</span><input required class="input" name="name" value="${esc(g?.name || '')}" /></label>
        <label class="field"><span class="field-label">Class</span><input class="input" name="className" value="${esc(g?.className || 'All Classes')}" /></label>
        <label class="field"><span class="field-label">Invite Link (Optional)</span><input class="input" type="url" name="inviteLink" value="${esc(g?.inviteLink || '')}" placeholder="https://chat.whatsapp.com/..." /></label>
        <label class="field"><span class="field-label">Description</span><input class="input" name="description" value="${esc(g?.description || '')}" /></label>
        <div class="grid-2"><button type="button" data-close class="btn btn-outline">Cancel</button><button type="submit" class="btn btn-primary">Save</button></div>
      </form>
    `, (root) => {
      root.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
      root.querySelector('#group-form').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const data = { id: g?.id || uid('g'), name: fd.get('name').trim(), className: fd.get('className').trim() || 'All Classes', inviteLink: fd.get('inviteLink').trim(), description: fd.get('description').trim() };
        if (g) { const i = state.groups.findIndex(x => x.id === g.id); if (i >= 0) state.groups[i] = data; } else state.groups.push(data);
        saveState(); toast('Group saved', 'success'); closeModal(); render();
      };
    });
  }

  function openTemplateForm(tplId = null) {
    const t = tplId ? state.templates.find(x => x.id === tplId) : null;
    openModal(`
      <div class="modal-head">
        <h3 class="h3">${t ? 'Edit Template' : 'New Template'}</h3>
        <button data-close class="icon-btn" style="width:32px;height:32px">${ico.close}</button>
      </div>
      <form id="tpl-form" class="modal-body">
        <label class="field"><span class="field-label">Name *</span><input required class="input" name="name" value="${esc(t?.name || '')}" /></label>
        <label class="field"><span class="field-label">Category</span><select class="select" name="category">${['absent', 'fee', 'receipt', 'group', 'custom'].map(c => `<option value="${c}" ${t?.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="field"><span class="field-label">Message *</span><textarea required class="textarea" rows="5" name="body">${esc(t?.body || '')}</textarea></label>
        <div class="text-xs muted">Placeholders: <code>{student}</code> <code>{parent}</code> <code>{class}</code> <code>{date}</code> <code>{month}</code> <code>{amount}</code> <code>{school}</code></div>
        <div class="grid-2"><button type="button" data-close class="btn btn-outline">Cancel</button><button type="submit" class="btn btn-primary">Save</button></div>
      </form>
    `, (root) => {
      root.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
      root.querySelector('#tpl-form').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const data = { id: t?.id || uid('tpl'), name: fd.get('name').trim(), category: fd.get('category'), body: fd.get('body').trim() };
        if (t) { const i = state.templates.findIndex(x => x.id === t.id); if (i >= 0) state.templates[i] = data; } else state.templates.push(data);
        saveState(); toast('Template saved', 'success'); closeModal(); render();
      };
    });
  }

  function openConfirmModal(title, message, onConfirm) {
    openModal(`
      <div class="modal-body">
        <h3 class="h3">${esc(title)}</h3>
        <div class="text-xs muted">${esc(message)}</div>
        <div class="grid-2"><button data-close class="btn btn-outline">Cancel</button><button id="confirm-ok" class="btn btn-danger">Confirm</button></div>
      </div>
    `, (root) => {
      root.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
      root.querySelector('#confirm-ok').onclick = onConfirm;
    });
  }

  // Dedicated Cloud Sync, Forever Backup & Auto-SMS Backend Modal
  function openCloudModal() {
    const st = store.getStatus();
    const cfgStr = meta.firebaseConfig ? JSON.stringify(meta.firebaseConfig, null, 2) : '';
    openModal(`
      <div class="modal-head">
        <div>
          <h3 class="h3">Cloud Sync & Forever Backup</h3>
          <div class="text-xs muted">App delete ho ya phone change — data hamesha safe rahe</div>
        </div>
        <button data-close class="icon-btn" style="width:32px;height:32px">${ico.close}</button>
      </div>
      <div class="modal-body">
        <!-- Status Card -->
        <div class="receipt-box">
          <div class="row-between">
            <span class="font-bold">Protection Status</span>
            <span class="badge ${st.mode === 'synced' ? 'badge-success' : st.mode === 'error' ? 'badge-danger' : 'badge-warning'}">
              ${st.mode === 'synced' ? 'Cloud Synced' : st.mode === 'offline' ? 'Offline' : st.mode === 'error' ? 'Sync Error' : 'Local Only'}
            </span>
          </div>
          <div class="text-xs muted">Local DB: IndexedDB + Mirror (${state.students.length} students, ${state.fees.length} fees)</div>
          <div class="text-xs muted">Last file backup: <strong>${timeAgo(meta.lastBackupAt)}</strong> · Unbacked edits: <strong>${meta.changesSinceBackup || 0}</strong></div>
          ${st.userEmail ? `<div class="text-xs text-success">Signed in: <strong>${esc(st.userEmail)}</strong></div>` : ''}
          ${st.lastError ? `<div class="text-xs text-danger">Error: ${esc(st.lastError)}</div>` : ''}
        </div>

        <!-- 1. Firebase Cloud Sync -->
        <div class="stack-sm">
          <h4 class="h3">1. Firebase Cloud Sync (Free Forever)</h4>
          <p class="text-xs muted" style="margin:0">Create a Firebase project (enable Email/Password and Firestore), then paste the Config JSON:</p>
          ${st.uid ? `
            <div class="grid-3">
              <button id="fb-push" class="btn btn-primary btn-sm">Push Now</button>
              <button id="fb-pull" class="btn btn-outline btn-sm">Pull Cloud</button>
              <button id="fb-logout" class="btn btn-danger-soft btn-sm">Sign Out</button>
            </div>
          ` : `
            <textarea id="fb-config-input" class="textarea" rows="4" placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}' style="font-family:monospace;font-size:12px">${esc(cfgStr || JSON.stringify({ apiKey: "AIzaSyANRMMbA7CS5iUtGAHFDBaI3PHaisO-KMY", authDomain: "alsuffa-school.firebaseapp.com", projectId: "alsuffa-school", storageBucket: "alsuffa-school.firebasestorage.app", messagingSenderId: "993231463996", appId: "1:993231463996:web:2f524369b4a0ffcd864539" }))}</textarea>
            <div class="grid-2">
              <input id="fb-email" class="input" type="email" placeholder="School email" />
              <input id="fb-pass" class="input" type="password" placeholder="Password (6+ chars)" />
            </div>
            <div class="grid-2">
              <button id="fb-signup" class="btn btn-outline btn-sm">Create Account</button>
              <button id="fb-signin" class="btn btn-primary btn-sm">Sign In & Sync</button>
            </div>
          `}
        </div>

        <!-- 2. Offline Backups -->
        <div class="stack-sm sep-top">
          <h4 class="h3">2. Instant Backup & Restore</h4>
          <div class="grid-2">
            <button id="bk-json" class="btn btn-primary-soft btn-sm">${ico.download} Full Backup (JSON)</button>
            <label class="btn btn-outline btn-sm" style="cursor:pointer">
              Restore JSON
              <input id="bk-restore" type="file" accept=".json" class="hidden" />
            </label>
            <button id="bk-students" class="btn btn-outline btn-sm">Students CSV (Excel)</button>
            <button id="bk-fees" class="btn btn-outline btn-sm">Payments CSV</button>
          </div>
          <button id="bk-fees-year" class="btn btn-outline btn-sm">${ico.download} Month-Wise Fees CSV (${ui.feeYear})</button>
          <button id="bk-wa-self" class="btn btn-wa-soft btn-sm">${ico.wa} Save Quick Summary to My WhatsApp</button>
        </div>

        <!-- 3. Optional Auto-Send Backend -->
        <div class="stack-sm sep-top">
          <h4 class="h3">3. Auto WhatsApp / SMS Server (Optional)</h4>
          <p class="text-xs muted" style="margin:0">For automatic sending, deploy the <code>./backend</code> server and enter its URL and API key.</p>
          <input id="be-url" class="input" placeholder="https://your-school-api.onrender.com" value="${esc(meta.backendUrl || '')}" />
          <input id="be-key" class="input" type="password" placeholder="API Secret Key" value="${esc(meta.backendApiKey || '')}" />
          <div class="grid-2">
            <button id="be-test" class="btn btn-outline btn-sm">Test Server</button>
            <button id="be-save" class="btn btn-primary btn-sm">Save Server</button>
          </div>
        </div>
      </div>
    `, (root) => {
      root.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);

      const parseCfg = () => {
        const raw = root.querySelector('#fb-config-input')?.value?.trim() || '';
        if (!raw) throw new Error('Paste Firebase config JSON first');
        // Allow JS object literal OR strict JSON
        const parsed = JSON.parse(raw);
        if (!parsed.apiKey || !parsed.projectId) throw new Error('Config needs apiKey and projectId');
        return parsed;
      };

      const doAuth = async (isSignUp) => {
        try {
          const cfg = parseCfg();
          const email = root.querySelector('#fb-email').value.trim();
          const pass = root.querySelector('#fb-pass').value;
          if (!email || pass.length < 6) return toast('Enter valid email & 6+ char password', 'error');
          meta.firebaseConfig = cfg;
          await store.saveMeta(meta);
          if (isSignUp) {
            await store.signUp(cfg, email, pass);
            await store.pushToCloud(state);
            toast('Account created & synced to cloud!', 'success');
          } else {
            await store.signIn(cfg, email, pass);
            const remote = await store.pullFromCloud();
            if (remote && Array.isArray(remote.students)) {
              openConflictModal(remote);
              return;
            } else {
              await store.pushToCloud(state);
              toast('Signed in & uploaded local data!', 'success');
            }
          }
          closeModal();
          render();
        } catch (err) {
          toast(err.message || 'Auth failed', 'error');
        }
      };

      const su = root.querySelector('#fb-signup'); if (su) su.onclick = () => doAuth(true);
      const si = root.querySelector('#fb-signin'); if (si) si.onclick = () => doAuth(false);

      const pushBtn = root.querySelector('#fb-push');
      if (pushBtn) pushBtn.onclick = async () => {
        const r = await store.pushToCloud(state);
        if (r.ok) { meta.lastSyncedAt = Date.now(); meta.changesSinceBackup = 0; await store.saveMeta(meta); toast('Cloud backup updated!', 'success'); closeModal(); render(); }
        else toast(r.reason || 'Push failed', 'error');
      };
      const pullBtn = root.querySelector('#fb-pull');
      if (pullBtn) pullBtn.onclick = async () => {
        try {
          const remote = await store.pullFromCloud();
          if (!remote) return toast('No cloud data found yet');
          state = normalizeState(remote);
          await store.saveLocalState(state);
          applyTheme();
          toast('Restored from cloud!', 'success');
          closeModal(); render();
        } catch (e) { toast(e.message, 'error'); }
      };
      const loBtn = root.querySelector('#fb-logout');
      if (loBtn) loBtn.onclick = async () => { await store.signOutCloud(); toast('Signed out (local data kept safe)'); closeModal(); render(); };

      root.querySelector('#bk-json').onclick = async () => {
        downloadFile(`school_backup_${todayStr()}.json`, JSON.stringify(state, null, 2), 'application/json');
        meta.lastBackupAt = Date.now(); meta.changesSinceBackup = 0;
        await store.saveMeta(meta);
        toast('Full JSON backup saved!', 'success');
        updateChrome();
      };
      root.querySelector('#bk-restore').onchange = (e) => {
        const f = e.target.files?.[0]; if (!f) return;
        const r = new FileReader();
        r.onload = async () => {
          try {
            const p = JSON.parse(String(r.result));
            if (!Array.isArray(p.students)) throw new Error('Invalid');
            state = normalizeState({ ...p, isDemo: false });
            await saveState(false);
            applyTheme();
            toast('Backup restored successfully!', 'success');
            closeModal(); render();
          } catch (err) { toast('Invalid backup file', 'error'); }
        };
        r.readAsText(f);
      };
      root.querySelector('#bk-students').onclick = () => {
        const lines = [['RollNo', 'Name', 'Class', 'Parent', 'Phone', 'MonthlyFee', 'Notes'].join(',')];
        state.students.forEach(s => lines.push([s.rollNo, s.name, s.className, s.parentName, s.phone, s.monthlyFee, s.notes].map(csvCell).join(',')));
        downloadFile('students.csv', lines.join('\n'), 'text/csv;charset=utf-8');
        toast('Downloaded students.csv', 'success');
      };
      root.querySelector('#bk-fees').onclick = () => {
        const lines = [['Date', 'Month', 'Student', 'Class', 'Amount', 'Method', 'Note'].join(',')];
        state.fees.forEach(f => {
          const s = state.students.find(x => x.id === f.studentId);
          lines.push([f.date, f.month, s?.name || '', s?.className || '', f.amount, f.method, f.note].map(csvCell).join(','));
        });
        downloadFile('fees.csv', lines.join('\n'), 'text/csv;charset=utf-8');
        toast('Downloaded fees.csv', 'success');
      };
      root.querySelector('#bk-fees-year').onclick = () => exportMonthWiseFeesCSV(ui.feeYear);
      root.querySelector('#bk-wa-self').onclick = () => {
        const m = currentMonthStr();
        const col = state.fees.filter(f => f.month === m).reduce((a, b) => a + (Number(b.amount) || 0), 0);
        const msg = `*${state.settings.schoolName} — Backup Summary*\nDate: ${formatDateNice(todayStr())}\nTotal Students: ${state.students.length}\nFees Collected (${formatMonthNice(m)}): ${formatMoney(col, state.settings.currency)}\n\nTip: Also save a JSON backup from Settings to Google Drive.`;
        window.open(waUrl(state.settings.schoolPhone || '', msg), '_blank', 'noopener,noreferrer');
      };
      root.querySelector('#be-save').onclick = async () => {
        meta.backendUrl = root.querySelector('#be-url').value.trim();
        meta.backendApiKey = root.querySelector('#be-key').value.trim();
        await store.saveMeta(meta);
        toast('Server settings saved!', 'success');
        render();
      };
      root.querySelector('#be-test').onclick = async () => {
        try {
          const url = root.querySelector('#be-url').value.trim();
          const info = await store.checkBackendHealth({ backendUrl: url });
          toast(`Server OK (${info.mode || 'connected'})`, 'success');
        } catch (err) { toast(`Server unreachable: ${err.message}`, 'error'); }
      };
    });
  }

  function openConflictModal(remote) {
    openModal(`
      <div class="modal-body">
        <h3 class="h3">Cloud Data Found</h3>
        <p class="text-xs muted" style="margin:0">Cloud: <strong>${remote.students.length}</strong> students. This device: <strong>${state.students.length}</strong> students. Which data should be kept?</p>
        <div class="grid-2">
          <button id="cf-cloud" class="btn btn-primary btn-sm">Use Cloud Data</button>
          <button id="cf-local" class="btn btn-outline btn-sm">Keep This Phone Data</button>
        </div>
      </div>
    `, (root) => {
      root.querySelector('#cf-cloud').onclick = async () => {
        state = normalizeState(remote);
        await store.saveLocalState(state);
        applyTheme();
        toast('Cloud data loaded!', 'success');
        closeModal(); render();
      };
      root.querySelector('#cf-local').onclick = async () => {
        await store.pushToCloud(state);
        toast('Local data uploaded to cloud!', 'success');
        closeModal(); render();
      };
    });
  }

  function openSettingsModal() {
    openModal(`
      <div class="modal-head">
        <h3 class="h3">School Settings</h3>
        <button data-close class="icon-btn" style="width:32px;height:32px">${ico.close}</button>
      </div>
      <div class="modal-body">
        <form id="settings-form" class="stack-sm">
          <label class="field"><span class="field-label">School Name</span><input required class="input" name="schoolName" value="${esc(state.settings.schoolName)}" /></label>
          <div class="grid-2">
            <label class="field"><span class="field-label">School Phone</span><input class="input" name="schoolPhone" value="${esc(state.settings.schoolPhone || '')}" /></label>
            <label class="field"><span class="field-label">Country Code</span><input class="input" name="countryCode" value="${esc(state.settings.countryCode || '92')}" /></label>
          </div>
          <label class="field"><span class="field-label">Theme</span>
            <select class="select" name="theme">
              <option value="auto" ${state.settings.theme === 'auto' ? 'selected' : ''}>Auto (System)</option>
              <option value="light" ${state.settings.theme === 'light' ? 'selected' : ''}>Light</option>
              <option value="dark" ${state.settings.theme === 'dark' ? 'selected' : ''}>Dark</option>
            </select>
          </label>
          <button type="submit" class="btn btn-primary">Save Settings</button>
        </form>

        <div class="sep-top stack-sm">
          <button id="st-open-cloud" class="btn btn-wa-soft">${ico.cloud} Cloud Sync, Backup & Auto-SMS</button>
          <div class="text-xs muted">To install the app: Android Chrome menu (⋮) → <strong>Add to Home screen / Install app</strong>. iPhone Safari → Share → <strong>Add to Home Screen</strong>.</div>
        </div>

        <div class="sep-top stack-sm">
          <h4 class="h3">Data Reset</h4>
          <div class="grid-2">
            <button id="btn-clear-all" class="btn btn-danger-soft btn-sm">Start Fresh (Empty)</button>
            <button id="btn-load-demo" class="btn btn-outline btn-sm">Load Demo Data</button>
          </div>
        </div>
      </div>
    `, (root) => {
      root.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
      root.querySelector('#settings-form').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        state.settings.schoolName = fd.get('schoolName').trim() || 'My School';
        state.settings.schoolPhone = fd.get('schoolPhone').trim();
        state.settings.countryCode = fd.get('countryCode').replace(/\D/g, '') || '92';
        state.settings.theme = fd.get('theme') || 'auto';
        applyTheme();
        saveState();
        toast('Settings saved!', 'success');
        closeModal();
        render();
      };
      root.querySelector('#st-open-cloud').onclick = () => openCloudModal();
      root.querySelector('#btn-clear-all').onclick = () => openConfirmModal('Start Fresh (Empty)?', 'All demo/school records will be cleared. Make sure you downloaded a backup if needed.', () => {
        state.isDemo = false; state.students = []; state.attendance = {}; state.absentAlertsSent = {}; state.fees = []; state.messageLogs = [];
        saveState(); toast('Ready for your school data!', 'success'); closeModal(); render();
      });
      root.querySelector('#btn-load-demo').onclick = () => {
        state = buildDemoState(); saveState(false); applyTheme(); toast('Demo data loaded'); closeModal(); render();
      };
    });
  }

  function render() {
    updateChrome();
    const c = document.getElementById('main-content');
    if (ui.tab === 'home') renderHome(c);
    else if (ui.tab === 'students') renderStudents(c);
    else if (ui.tab === 'attendance') renderAttendance(c);
    else if (ui.tab === 'fees') renderFees(c);
    else if (ui.tab === 'whatsapp') renderWhatsApp(c);
  }

  let smResolve;
  window.SM = {
    ready: new Promise(r => { smResolve = r; }),
    getAuth: () => state.auth,
    setAuth: async a => { state.auth = a; await saveState(); },
    openCloud: () => openCloudModal(),
    apply: async remote => { state = normalizeState(remote); await SchoolStorage.saveLocalState(state); },
    push: () => SchoolStorage.pushToCloud(state)
  };

  async function boot() {
    // Wire nav
    document.querySelectorAll('.nav-btn').forEach(btn => btn.onclick = () => switchTab(btn.dataset.tab));
    document.getElementById('btn-open-settings').onclick = openSettingsModal;
    document.getElementById('btn-sync-status').onclick = openCloudModal;
    document.getElementById('btn-header-alerts').onclick = () => openAbsentQueue(todayStr(), 'All');

    // Load durable state from IndexedDB
    const [saved, savedMeta] = await Promise.all([store.loadLocalState(), store.loadMeta()]);
    if (saved) state = normalizeState(saved);
    const fresh = normalizeState({}).templates || [];
    state.templates = (state.templates || []).map(t => (/Baraye|Itela|wasool|Tashreef/.test(t.body) && fresh.find(f => f.id === t.id)) || t);
    if (state.settings.schoolName === 'Al-Noor Public School') state.settings.schoolName = 'Al-Suffah International Public School';
    if (savedMeta) meta = { ...meta, ...savedMeta };
    applyTheme();
    render();

    // Ask browser for persistent storage
    store.requestPersistentStorage();

    // React to sync status changes
    store.onStatusChange(() => updateChrome());

    // Online/offline listeners
    window.addEventListener('online', () => {
      if (meta.firebaseConfig && store.getStatus().uid) {
        store.pushToCloud(state).then(() => updateChrome());
      }
    });
    window.addEventListener('offline', () => updateChrome());

    // PWA install prompt capture
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (ui.tab === 'home') render();
    });

    // Register Service Worker for offline forever usage
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    // Init Firebase cloud sync
    {
      store.initCloud(meta, (remote) => {
        if (!remote || !Array.isArray(remote.students)) return;
        const remoteTs = Number(remote.updatedAt) || 0;
        const localTs = Number(state.updatedAt) || 0;
        if (remoteTs > localTs + 2000 || (state.isDemo && !remote.isDemo)) {
          state = normalizeState(remote);
          store.saveLocalState(state);
          applyTheme();
          render();
          toast('Synced latest data from cloud', 'success');
        }
      });
    }
  }

  /* ---------- Hisaab: income / expenditure ---------- */
  function hisabData(month) {
    const sum = (list, key = 'amount') => list.reduce((t, x) => t + (Number(x[key]) || 0), 0);
    const cash = state.cash || [];
    const rows = new Map();
    state.fees.filter(f => (f.date || '').startsWith(month)).forEach(f => {
      const k = `${f.date}|${f.receiptNo || f.id}|${f.studentId}`;
      const r = rows.get(k) || { date: f.date, receiptNo: String(f.receiptNo || '-'), name: state.students.find(s => s.id === f.studentId)?.name || '(deleted)', amount: 0 };
      r.amount += Number(f.amount) || 0;
      rows.set(k, r);
    });
    const receipts = [...rows.values()].sort((a, b) => a.date.localeCompare(b.date) || a.receiptNo.localeCompare(b.receiptNo, undefined, { numeric: true }));
    const inMonth = cash.filter(c => c.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
    const before = d => (d || '') < `${month}-01`;
    const opening = sum(state.fees.filter(f => before(f.date))) + sum(cash.filter(c => before(c.date) && c.type === 'income')) - sum(cash.filter(c => before(c.date) && c.type === 'expense'));
    const fee = sum(receipts);
    const other = sum(inMonth.filter(c => c.type === 'income'));
    const expense = sum(inMonth.filter(c => c.type === 'expense'));
    let expected = 0, forMonth = 0, pending = 0, old = 0;
    state.students.forEach(s => {
      const f = getFeeSummary(s, month);
      expected += f.total; forMonth += f.paid; pending += f.balance;
      old += sum(getDues(s).months.filter(x => x.month < month), 'balance');
    });
    return { receipts, inMonth, opening, fee, other, expense, closing: opening + fee + other - expense, expected, forMonth, pending, old };
  }

  function hisabTable(d, canDelete) {
    const list = [
      ...d.receipts.map(r => ({ date: r.date, no: r.receiptNo, detail: r.name, income: r.amount })),
      ...d.inMonth.map(c => ({ date: c.date, detail: c.detail, id: c.id, [c.type === 'income' ? 'income' : 'expense']: c.amount }))
    ].sort((a, b) => a.date.localeCompare(b.date));
    const cell = (v, right) => `<td style="border:1px solid #888;padding:3px 4px;${right ? 'text-align:right;white-space:nowrap' : ''}">${v}</td>`;
    const num = n => n ? esc(Number(n).toLocaleString('en-US')) : '';
    const rows = list.map(x => `<tr>${cell(esc(x.date.slice(8) + '/' + x.date.slice(5, 7)))}${cell(esc(x.no || ''))}${cell(esc(x.detail) + (canDelete && x.id ? ` <button type="button" class="btn btn-outline btn-sm" data-h-del="${esc(x.id)}">✕</button>` : ''))}${cell(num(x.income), true)}${cell(num(x.expense), true)}</tr>`).join('');
    return `<table style="width:100%;border-collapse:collapse;font-size:12px"><tr>${['Date', 'Receipt No', 'Name / Description', 'Income', 'Expense'].map(h => cell(`<b>${h}</b>`)).join('')}</tr>${rows}<tr>${cell('')}${cell('')}${cell('<b>Total</b>')}${cell(`<b>${num(d.fee + d.other) || 0}</b>`, true)}${cell(`<b>${num(d.expense) || 0}</b>`, true)}</tr></table>`;
  }

  function registerRows(month) {
    const sum = list => list.reduce((t, f) => t + (Number(f.amount) || 0), 0);
    return state.students.filter(s => !s.admissionMonth || s.admissionMonth <= month).map(s => {
      const pays = state.fees.filter(f => f.studentId === s.id);
      const first = pays.map(f => f.month).sort()[0];
      const jan = `${month.slice(0, 4)}-01`;
      let [y, m] = (s.admissionMonth || (first && first < jan ? first : jan)).split('-').map(Number);
      let expected = 0;
      for (let key = `${y}-${String(m).padStart(2, '0')}`; key < month; key = `${y}-${String(m).padStart(2, '0')}`) {
        expected += getMonthExpectedFee(s, key);
        if (++m > 12) { m = 1; y++; }
      }
      const dues = expected - sum(pays.filter(f => (f.date || '') < `${month}-01`));
      const current = getMonthExpectedFee(s, month);
      const now = pays.filter(f => (f.date || '').startsWith(month));
      const uniq = list => [...new Set(list.filter(Boolean))].join(', ');
      return { id: s.id, name: s.name, cls: s.className, dues, current, total: dues + current, paid: sum(now),
        date: uniq(now.map(f => `${f.date.slice(8)}/${f.date.slice(5, 7)}`)), receipt: uniq(now.map(f => f.receiptNo)), remaining: dues + current - sum(now) };
    });
  }

  function feeTable(month) {
    const rows = registerRows(month);
    const n = v => Number(v).toLocaleString('en-US');
    const cell = v => `<td style="border:1px solid #888;padding:3px 5px;white-space:nowrap">${v}</td>`;
    const tr = (cols, id) => `<tr${id ? ` data-reg="${esc(id)}"` : ''}>${cols.map(cell).join('')}</tr>`;
    const t = k => n(rows.reduce((x, r) => x + r[k], 0));
    return `<div style="overflow-x:auto;flex-shrink:0"><table style="border-collapse:collapse;font-size:12px;width:100%">${tr(['Name', 'Class', 'Dues', 'Current Fee', 'Total', 'Received', 'Received Date', 'Receipt No', 'Remaining'].map(h => `<b>${h}</b>`))}${rows.map(r => tr([esc(r.name), esc(r.cls), n(r.dues), n(r.current), n(r.total), n(r.paid), r.date, esc(r.receipt), n(r.remaining)], r.id)).join('')}${tr(['<b>Total</b>', '', t('dues'), t('current'), t('total'), t('paid'), '', '', t('remaining')])}</table></div>`;
  }

  function printHisab(month, d, lines) {
    document.getElementById('hisab-print')?.remove();
    const box = document.createElement('div');
    box.id = 'hisab-print';
    box.innerHTML = `<style>#hisab-print{display:none}@media print{@page{size:A4 landscape}body>*:not(#hisab-print){display:none!important}body{background:#fff!important}#hisab-print{display:block;color:#000;background:#fff;padding:8px;font-family:sans-serif}}</style>
      <h2 style="text-align:center;margin:0">${esc(state.settings.schoolName)}</h2>
      <p style="text-align:center">Income and Expenditure Report: ${esc(formatMonthNice(month))}</p>
      <h3>Fee Register</h3>
      ${feeTable(month)}
      <h3>Income and Expenditure</h3>
      ${hisabTable(d, false)}
      <h3>Summary</h3>
      <table style="width:100%;font-size:12px">${lines.map(([a, b]) => `<tr><td>${esc(a)}</td><td style="text-align:right"><b>${esc(money(b))}</b></td></tr>`).join('')}</table>
      <p style="margin-top:40px">Signature: ____________________</p>`;
    document.body.appendChild(box);
    window.print();
  }

  function openHisab(month = currentMonthStr()) {
    const d = hisabData(month);
    const reg = registerRows(month);
    const t = k => reg.reduce((n, r) => n + r[k], 0);
    const lines = [
      ['Total Arrears', t('dues')], ['Current Fee', t('current')], ['Total', t('total')], ['Received', t('paid')], ['Remaining', t('remaining')],
      ['Opening Balance', d.opening], ['Fees Received This Month', d.fee], ['Other income', d.other], ['Expense', d.expense], ['Closing Balance', d.closing]
    ];
    const row = (a, b, extra = '') => `<div class="row-between text-xs" style="gap:8px"><span>${a}</span><span style="white-space:nowrap">${b} ${extra}</span></div>`;
    openModal(`
      <div class="row-between" style="padding:16px 16px 0"><h3>Accounts</h3><button id="h-close" class="icon-btn">✕</button></div>
      <div class="modal-body stack-sm">
        <input id="h-month" type="month" class="input" value="${esc(month)}" />
        <strong>${esc(formatMonthNice(month))} Fee Register</strong>
        <div class="text-xs muted">Scroll sideways. Tap a student to collect fees.</div>
        ${feeTable(month)}
        <strong>Add Expense / Income</strong>
        <form id="h-form" class="stack-sm">
          <select name="type" class="input"><option value="expense">Expense</option><option value="income">Other Income</option></select>
          <input name="date" type="date" class="input" value="${esc(todayStr())}" required />
          <input name="detail" class="input" placeholder="Description (salary, utilities, rent)" required />
          <input name="amount" type="number" min="1" class="input" placeholder="Amount" required />
          <button type="submit" class="btn btn-primary">Save</button>
        </form>
        <strong>Income and Expenditure (date wise)</strong>
        ${hisabTable(d, true)}
        <strong>Month End Summary</strong>
        ${lines.map(([a, b]) => row(esc(a), `<strong>${esc(money(b))}</strong>`)).join('')}
        <button id="h-print" class="btn btn-primary">🖨️ Print Report</button>
        <button id="h-copy" class="btn btn-outline">Copy Report</button>
      </div>`, root => {
      root.querySelector('#h-close').onclick = closeModal;
      root.querySelector('#h-month').onchange = e => openHisab(e.target.value || currentMonthStr());
      root.querySelector('#h-copy').onclick = () => navigator.clipboard.writeText(`${state.settings.schoolName}\nAccounts: ${formatMonthNice(month)}\n` + lines.map(([a, b]) => `${a}: ${money(b)}`).join('\n')).then(() => toast('Report copied'));
      root.querySelectorAll('[data-reg]').forEach(r => r.onclick = () => openFeeModal(r.dataset.reg, month));
      root.querySelector('#h-print').onclick = () => printHisab(month, d, lines);
      root.querySelector('#h-form').onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const entry = { id: uid('c'), type: fd.get('type'), date: fd.get('date'), detail: String(fd.get('detail')).trim(), amount: Number(fd.get('amount')) };
        state.cash = [...(state.cash || []), entry];
        await saveState();
        openHisab(entry.date.slice(0, 7));
      };
      root.querySelectorAll('[data-h-del]').forEach(b => b.onclick = async () => {
        if (!confirm('Delete this entry?')) return;
        state.cash = state.cash.filter(c => c.id !== b.dataset.hDel);
        await saveState();
        openHisab(month);
      });
    });
  }

  function addHisabTab() {
    const last = document.querySelector('.nav-btn[data-tab="whatsapp"]');
    const btn = document.createElement('button');
    btn.className = 'nav-btn';
    btn.innerHTML = '<span style="font-size:18px;line-height:20px">📒</span><span>Accounts</span>';
    btn.onclick = () => openHisab();
    last.parentElement.style.gridTemplateColumns = 'repeat(6, 1fr)';
    last.before(btn);
  }

  boot().then(() => { addHisabTab(); smResolve(); });
})();
