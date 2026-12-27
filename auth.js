/* Login: Admin + Coordinator (data ke saath cloud mein sync) */
(function () {
  const KEY = 'sm_auth_v1', SES = 'sm_session';
  const load = () => structuredClone(SM.getAuth() || JSON.parse(localStorage.getItem(KEY) || 'null') || { users: [] });
  const save = d => SM.setAuth(d);
  const hash = async t => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, '0')).join('');
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const input = (placeholder, type = 'text', value = '') => el('input', { className: 'input', placeholder, type, value, autocapitalize: 'none' });
  const button = (text, onclick, cls = 'btn btn-primary') => el('button', { type: 'button', className: cls, textContent: text, onclick });
  const me = () => load().users.find(u => u.username === sessionStorage.getItem(SES));
  let box;

  function screen(title, ...kids) {
    if (box) box.remove();
    box = el('div', { style: 'position:fixed;inset:0;z-index:9999;overflow:auto;background:#f1f5f9;padding:24px 16px' },
      el('div', { style: 'max-width:380px;margin:auto;display:flex;flex-direction:column;gap:10px;color:#0f172a' }, el('img', { src: './icons/icon-512.png', alt: 'School monogram', style: 'width:140px;height:140px;margin:0 auto;border-radius:50%' }), el('h2', { textContent: title, style: 'text-align:center' }), ...kids));
    document.body.append(box);
  }
  const close = () => { if (box) box.remove(); box = null; };

  function userFields(u = {}) {
    const f = [input('Full Name', 'text', u.name), input('Mobile number (03xxxxxxxxx)', 'tel', u.phone), input('Username', 'text', u.username), input(u.username ? 'New password (blank = keep)' : 'Password (6+)', 'password')];
    f[2].disabled = !!u.username;
    return f;
  }
  async function saveUser(f, role, old) {
    const [name, phone, username, pass] = f.map(i => i.value.trim());
    const d = load();
    if (!name || !username) return alert('Enter name and username');
    if (!/^(\+92|0)3\d{9}$/.test(phone.replace(/[\s-]/g, ''))) return alert('Enter a valid mobile number');
    if ((!old || pass) && pass.length < 6) return alert('Password needs at least 6 characters');
    const id = username.toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(id)) return alert('Username: letters and numbers only, no spaces');
    if (!old && d.users.some(u => u.username === id)) return alert('Username already exists');
    let cloudUid = old?.cloudUid;
    if (d.cloud) {
      try {
        if (!old) cloudUid = await SchoolStorage.createStaff(id, pass);
        else if (pass && old.username !== sessionStorage.getItem(SES)) return alert('To change a coordinator password, remove the user and add a new username');
        else if (pass) await SchoolStorage.changeMyPassword(pass);
      } catch (e) { return alert('Cloud error: ' + e.message); }
    }
    const user = { cloudUid, name, phone, role, username: id, pass: pass ? await hash(pass) : old.pass };
    d.users = d.users.filter(u => u.username !== id).concat(user);
    await save(d);
    return true;
  }

  function connect() {
    close(); SM.openCloud();
    const t = setInterval(() => {
      if (!document.getElementById('modal-root').classList.contains('hidden')) return;
      clearInterval(t); load().users.length ? login() : setup();
    }, 800);
  }

  function setup() {
    const f = userFields();
    screen('Create Admin Account', button('Already have a username? Login', login, 'btn btn-outline'), button('Existing account? Connect to Cloud', connect, 'btn btn-outline'), ...f, button('Save', async () => {
      if (!await saveUser(f, 'admin')) return;
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0]).slice(0, 8);
      const d = load(); d.recovery = await hash(code); await save(d);
      alert('Save this recovery code: ' + code);
      login();
    }));
  }

  async function doLogin(username, password) {
    const id = username.trim().toLowerCase(), pass = password.trim();
    let cloudError;
    if (navigator.onLine) {
      try {
        const data = await SchoolStorage.staffLogin(id, pass);
        if (data?.auth?.users.some(x => x.username === id)) {
          await SM.apply(data);
          sessionStorage.setItem(SES, id);
          return location.reload();
        }
        await SchoolStorage.signOutCloud();
      } catch (e) { cloudError = e; }
    }
    // Offline, ya cloud login abhi enable nahi
    const d = load(), user = d.users.find(x => x.username === id);
    if (!user || user.pass !== await hash(pass) || (d.cloud && navigator.onLine)) return alert(cloudError && !/invalid|credential|password|user-not/i.test(cloudError.message) ? 'Cloud error: ' + cloudError.message : 'Incorrect username or password');
    sessionStorage.setItem(SES, id);
    location.reload();
  }

  async function enableCloud() {
    const d = load(), admin = me();
    const pw = prompt('Enter your admin password');
    if (!pw || await hash(pw.trim()) !== admin.pass) return alert('Incorrect password');
    try {
      admin.cloudUid = await SchoolStorage.claimOwner(admin.username, pw.trim());
      d.users = d.users.map(u => u.username === admin.username ? admin : u);
      for (const c of d.users.filter(u => u.role === 'coordinator')) {
        const p = (prompt(`Set password (6+) for ${c.username}`) || '').trim();
        if (p.length < 6) return alert('Password needs at least 6 characters');
        c.cloudUid = await SchoolStorage.createStaff(c.username, p);
        c.pass = await hash(p);
      }
      d.cloud = true;
      await save(d);
      const r = await SM.push();
      alert(r.ok ? 'Done. Other phones now need only username and password.' : 'Upload failed: ' + r.reason);
    } catch (e) { alert('Cloud error: ' + e.message); }
  }

  function login() {
    const u = input('Username'), p = input('Password', 'password');
    screen('Al-Suffah International Public School', u, p, button('Login', () => doLogin(u.value, p.value)), button('Forgot admin password?', async () => {
      const d = load(), code = prompt('Recovery code'), pass = code && prompt('New password (6+)');
      if (!pass || pass.length < 6 || await hash(code.trim()) !== d.recovery) return alert('Reset failed');
      const a = d.users.find(x => x.role === 'admin');
      a.pass = await hash(pass.trim()); await save(d);
      alert('Password changed. Username: ' + a.username);
    }, 'btn btn-outline'), button('First time on this school? Create admin', () => load().users.length ? alert('Admin already exists') : setup(), 'btn btn-outline'));
  }

  function account() {
    const user = me(), kids = [el('p', { textContent: `${user.name} (${user.role}) — ${user.phone}` })];
    if (user.role === 'admin') {
      if (!load().cloud) kids.push(button('Enable username login on all phones', enableCloud));
      kids.push(button(load().sms ? 'Auto SMS: change gateway login' : 'Set up Auto SMS', async () => {
        const u = prompt('SMS Gateway username (empty = turn off)');
        if (u === null) return;
        const p = u && prompt('SMS Gateway password');
        if (u && !p) return;
        const d = load(); d.sms = u ? { u: u.trim(), p: p.trim() } : null; await save(d); account();
      }));
      kids.push(button('Edit My Profile', () => edit(user)), button('+ Add Coordinator', () => edit()));
      load().users.filter(x => x.role === 'coordinator').forEach(c => kids.push(
        el('strong', { textContent: `${c.name} — ${c.phone} (${c.username})` }),
        button('Edit', () => edit(c), 'btn btn-outline'),
        button('Remove', async () => { if (!confirm('Remove this user?')) return; const d = load(); if (c.cloudUid) { try { await SchoolStorage.removeStaff(c.cloudUid); } catch (e) { return alert('Cloud error: ' + e.message); } } d.users = d.users.filter(x => x.username !== c.username); await save(d); account(); }, 'btn btn-outline')));
    }
    kids.push(button('Logout', async () => { await SchoolStorage.signOutCloud(); sessionStorage.removeItem(SES); location.reload(); }, 'btn btn-outline'), button('Back', close, 'btn btn-outline'));
    screen('Account', ...kids);
  }

  function edit(old) {
    const role = old ? old.role : 'coordinator', f = userFields(old);
    screen(role === 'admin' ? 'Admin' : 'Coordinator', ...f, button('Save', async () => { if (await saveUser(f, role, old)) account(); }), button('Back', account, 'btn btn-outline'));
  }

  // SMS buttons: gateway set ho to messaging app ke baghair bhejein
  document.addEventListener('click', async e => {
    const link = e.target.closest?.('a[href^="sms:"]');
    const sms = link && SM.getAuth()?.sms;
    if (!sms) return;
    e.preventDefault();
    const href = link.getAttribute('href');
    let phone = decodeURIComponent(href.slice(4).split(/[?&;]/)[0]).replace(/[^\d+]/g, '');
    phone = phone.replace(/^0/, '+92').replace(/^92/, '+92');
    const message = decodeURIComponent((href.match(/body=([^&]*)/) || [])[1] || '');
    if (!phone || !message || !confirm(`Send SMS to ${phone}?`)) return;
    try {
      const res = await fetch('https://api.sms-gate.app/3rdparty/v1/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(sms.u + ':' + sms.p) },
        body: JSON.stringify({ message, phoneNumbers: [phone] })
      });
      if (!res.ok) throw new Error('Gateway error ' + res.status);
      alert('SMS handed to the gateway phone for ' + phone);
    } catch (err) { alert('SMS NOT sent: ' + err.message); }
  }, true);

  SM.ready.then(() => {
  // Patti sirf tab jab sync nahi ho rahi
  const bar = el('div', { style: 'display:none;position:fixed;left:0;right:0;bottom:70px;z-index:50;background:#b91c1c;color:#fff;padding:8px;text-align:center;font-size:13px' });
  document.body.append(bar);
  let timer;
  SchoolStorage.onStatusChange(st => {
    clearTimeout(timer);
    if (st.mode === 'synced' || st.mode === 'syncing') { bar.style.display = 'none'; return; }
    timer = setTimeout(() => {
      bar.textContent = st.mode === 'offline' ? 'No internet: changes are not in the cloud yet' : 'NOT SYNCED: log out and log in again with internet on';
      bar.style.display = 'block';
    }, 6000);
  });
  document.querySelector('.header-actions').append(button('👤', account, 'icon-btn'));
  const user = me();
  setInterval(() => { if (sessionStorage.getItem(SES) && !me()) { sessionStorage.removeItem(SES); location.reload(); } }, 3000);
  if (!load().users.length) login();
  else if (!user) login();
  });
})();
