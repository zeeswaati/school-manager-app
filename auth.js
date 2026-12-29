/**
 * Authentication & Staff Management (Admin + Coordinators).
 * Syncs with school data in IndexedDB / Firebase Cloud.
 * Uses clean in-app UI (no blocking browser alert/prompt/confirm dialogs).
 */
(function () {
  const KEY = 'sm_auth_v1';
  const SES = 'sm_session';

  const deepCopy = (obj) => {
    try {
      return structuredClone(obj);
    } catch {
      return JSON.parse(JSON.stringify(obj));
    }
  };

  function load() {
    try {
      const fromState = window.SM?.getAuth?.();
      if (fromState && typeof fromState === 'object' && Array.isArray(fromState.users)) {
        return deepCopy(fromState);
      }
    } catch { /* fall through */ }
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && typeof raw === 'object' && Array.isArray(raw.users)) {
        return raw;
      }
    } catch { /* ignore corrupt storage */ }
    return { users: [] };
  }

  const save = (d) => window.SM.setAuth(d);

  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function makeSalt() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function hashPassword(password, salt) {
    return salt ? sha256Hex(`${salt}:${password}`) : sha256Hex(password);
  }

  async function verifyPassword(user, password) {
    if (!user || !user.pass) return false;
    const expected = await hashPassword(password, user.passSalt || '');
    return expected === user.pass;
  }

  function generateRecoveryCode() {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(arr[0] % 100000000).padStart(8, '0');
  }

  function isValidMobile(phone) {
    if (window.SMUtils?.isValidPKMobile) return window.SMUtils.isValidPKMobile(phone);
    return /^(\+92|92|0)3\d{9}$/.test(String(phone || '').replace(/[\s-]/g, ''));
  }

  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids.filter(Boolean));
    return node;
  };

  const makeInput = (placeholder, type = 'text', value = '') =>
    el('input', {
      className: 'input',
      placeholder,
      type,
      value: value || '',
      autocapitalize: 'none',
      autocomplete: type === 'password' ? 'current-password' : 'off'
    });

  const makeButton = (text, onclick, cls = 'btn btn-primary') =>
    el('button', { type: 'button', className: cls, textContent: text, onclick });

  const me = () => load().users.find((u) => u.username === sessionStorage.getItem(SES));

  let overlay = null;
  let noticeEl = null;

  function setNotice(msg, type = 'error') {
    if (!noticeEl) return;
    if (!msg) {
      noticeEl.className = 'auth-notice hidden';
      noticeEl.textContent = '';
      return;
    }
    noticeEl.className = `auth-notice ${type}`;
    noticeEl.textContent = msg;
  }

  function close() {
    if (overlay) {
      overlay.remove();
      overlay = null;
      noticeEl = null;
    }
  }

  function screen(title, subtitle, ...kids) {
    close();
    noticeEl = el('div', { className: 'auth-notice hidden', role: 'alert' });
    const card = el(
      'div',
      { className: 'auth-card' },
      el('img', {
        src: './icons/icon-512.png',
        alt: 'School monogram',
        className: 'auth-logo'
      }),
      el('div', { style: 'text-align:center' },
        el('h2', { textContent: title, className: 'h2' }),
        subtitle ? el('p', { textContent: subtitle, className: 'text-xs muted', style: 'margin:4px 0 0' }) : null
      ),
      noticeEl,
      ...kids
    );
    overlay = el('div', { className: 'auth-overlay' }, card);
    document.body.append(overlay);
  }

  function userFields(u = {}) {
    const f = [
      makeInput('Full Name', 'text', u.name),
      makeInput('Mobile number (03xxxxxxxxx)', 'tel', u.phone),
      makeInput('Username (letters/numbers)', 'text', u.username),
      makeInput(u.username ? 'New password (leave blank to keep)' : 'Password (6+ chars)', 'password')
    ];
    f[2].disabled = !!u.username;
    return f;
  }

  async function saveUser(fields, role, old) {
    const [name, phone, username, pass] = fields.map((i) => i.value.trim());
    const d = load();
    if (!name || !username) {
      setNotice('Please enter full name and username.');
      return false;
    }
    if (!isValidMobile(phone)) {
      setNotice('Please enter a valid mobile number (e.g. 03001234567).');
      return false;
    }
    if ((!old || pass) && pass.length < 6) {
      setNotice('Password must be at least 6 characters.');
      return false;
    }
    const id = username.toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(id)) {
      setNotice('Username may only contain letters, numbers, dots, underscores, or hyphens.');
      return false;
    }
    if (!old && d.users.some((u) => u.username === id)) {
      setNotice('This username already exists.');
      return false;
    }

    let cloudUid = old?.cloudUid;
    if (d.cloud) {
      try {
        if (!old) {
          cloudUid = await window.SchoolStorage.createStaff(id, pass);
        } else if (pass && old.username !== sessionStorage.getItem(SES)) {
          setNotice('To change a coordinator password, remove the user and add a new username.');
          return false;
        } else if (pass) {
          await window.SchoolStorage.changeMyPassword(pass);
        }
      } catch (e) {
        setNotice(`Cloud error: ${e.message}`);
        return false;
      }
    }

    const passSalt = pass ? makeSalt() : (old?.passSalt || '');
    const passHash = pass ? await hashPassword(pass, passSalt) : old.pass;
    const user = { cloudUid, name, phone, role, username: id, pass: passHash, passSalt };
    d.users = d.users.filter((u) => u.username !== id).concat(user);
    await save(d);
    return true;
  }

  function connect() {
    close();
    window.SM.openCloud();
    const timer = setInterval(() => {
      const modalRoot = document.getElementById('modal-root');
      if (modalRoot && !modalRoot.classList.contains('hidden')) return;
      clearInterval(timer);
      load().users.length ? login() : setup();
    }, 600);
  }

  function showRecoveryCode(code) {
    screen(
      'Save Your Recovery Code',
      'Keep this code in a safe place to reset the admin password if forgotten.',
      el('div', {
        className: 'auth-recovery-code',
        textContent: code
      }),
      makeButton('I Have Saved It — Go to Login', login)
    );
  }

  function setup() {
    const f = userFields();
    const saveBtn = makeButton('Create Admin Account', async () => {
      setNotice('');
      saveBtn.disabled = true;
      try {
        if (!(await saveUser(f, 'admin'))) return;
        const code = generateRecoveryCode();
        const d = load();
        d.recoverySalt = makeSalt();
        d.recovery = await hashPassword(code, d.recoverySalt);
        await save(d);
        showRecoveryCode(code);
      } finally {
        if (saveBtn.isConnected) saveBtn.disabled = false;
      }
    });

    screen(
      'Create Admin Account',
      'Set up login access for Al-Suffah School Manager.',
      ...f,
      saveBtn,
      makeButton('Already have a username? Login', login, 'btn btn-outline'),
      makeButton('Existing account? Connect to Cloud', connect, 'btn btn-outline')
    );
  }

  async function doLogin(username, password, btn) {
    const id = String(username || '').trim().toLowerCase();
    const pass = String(password || '').trim();
    if (!id || !pass) {
      setNotice('Enter both username and password.');
      return;
    }
    setNotice('');
    if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }

    let cloudError = null;
    try {
      if (navigator.onLine) {
        try {
          const data = await window.SchoolStorage.staffLogin(id, pass);
          if (data?.auth?.users?.some((x) => x.username === id)) {
            await window.SM.apply(data);
            sessionStorage.setItem(SES, id);
            location.reload();
            return;
          }
          await window.SchoolStorage.signOutCloud();
        } catch (e) {
          cloudError = e;
        }
      }

      // Offline fallback or cloud login not enabled yet
      const d = load();
      const user = d.users.find((x) => x.username === id);
      const okLocal = await verifyPassword(user, pass);
      const onlineNonNetworkFailure = d.cloud && navigator.onLine && !/network/i.test(cloudError?.message || '');

      if (!user || !okLocal || onlineNonNetworkFailure) {
        const msg = cloudError && !/invalid|credential|password|user-not/i.test(cloudError.message || '')
          ? `Cloud error: ${cloudError.message}`
          : 'Incorrect username or password.';
        setNotice(msg);
        return;
      }

      // Upgrade legacy unsalted password hash seamlessly on login
      if (!user.passSalt) {
        user.passSalt = makeSalt();
        user.pass = await hashPassword(pass, user.passSalt);
        await save(d);
      }

      sessionStorage.setItem(SES, id);
      location.reload();
    } finally {
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = 'Login'; }
    }
  }

  function showForgotPassword() {
    const codeInput = makeInput('8-digit recovery code');
    const newPassInput = makeInput('New password (6+ chars)', 'password');
    const resetBtn = makeButton('Reset Password', async () => {
      setNotice('');
      const d = load();
      const admin = d.users.find((x) => x.role === 'admin');
      if (!admin || !d.recovery) {
        setNotice('No recovery code is configured for this account.');
        return;
      }
      const code = codeInput.value.trim();
      const pass = newPassInput.value.trim();
      if (pass.length < 6) {
        setNotice('New password must be at least 6 characters.');
        return;
      }
      const entered = await hashPassword(code, d.recoverySalt || '');
      if (entered !== d.recovery) {
        setNotice('Invalid recovery code.');
        return;
      }
      admin.passSalt = makeSalt();
      admin.pass = await hashPassword(pass, admin.passSalt);
      await save(d);
      login(`Password updated for offline login. Username: ${admin.username}${d.cloud ? ' (Note: update cloud password in Firebase Console if online login fails.)' : ''}`, 'success');
    });

    screen(
      'Reset Admin Password',
      'Enter the recovery code generated when the admin account was created.',
      codeInput,
      newPassInput,
      resetBtn,
      makeButton('Back to Login', () => login(), 'btn btn-outline')
    );
  }

  function login(initialMsg = '', msgType = 'info') {
    const u = makeInput('Username');
    const p = makeInput('Password', 'password');
    const submitBtn = makeButton('Login', () => doLogin(u.value, p.value, submitBtn));
    const form = el('form', {
      className: 'stack-sm',
      onsubmit: (e) => {
        e.preventDefault();
        doLogin(u.value, p.value, submitBtn);
      }
    }, u, p, submitBtn);
    submitBtn.type = 'submit';

    screen(
      'Al-Suffah International Public School',
      'Sign in to manage students, attendance, fees, and accounts.',
      form,
      makeButton('Forgot admin password?', showForgotPassword, 'btn btn-outline'),
      !load().users.length
        ? makeButton('First time setup? Create admin account', setup, 'btn btn-outline')
        : null
    );
    if (initialMsg) setNotice(initialMsg, msgType);
    setTimeout(() => u.focus(), 50);
  }

  function showEnableCloudScreen() {
    const d = load();
    const admin = me();
    if (!admin) return login();
    const pwInput = makeInput('Admin password', 'password');
    const coords = d.users.filter((u) => u.role === 'coordinator');
    const coordInputs = coords.map((c) => ({
      user: c,
      input: makeInput(`Set cloud password (6+) for ${c.username}`, 'password')
    }));

    const goBtn = makeButton('Enable Cloud Login', async () => {
      setNotice('');
      const pw = pwInput.value.trim();
      if (!(await verifyPassword(admin, pw))) {
        setNotice('Incorrect admin password.');
        return;
      }
      for (const item of coordInputs) {
        if (item.input.value.trim().length < 6) {
          setNotice(`Password for ${item.user.username} must be at least 6 characters.`);
          return;
        }
      }
      goBtn.disabled = true;
      goBtn.textContent = 'Enabling…';
      try {
        admin.cloudUid = await window.SchoolStorage.claimOwner(admin.username, pw);
        const latest = load();
        latest.users = latest.users.map((u) => (u.username === admin.username ? admin : u));
        for (const item of coordInputs) {
          const p = item.input.value.trim();
          const cUid = await window.SchoolStorage.createStaff(item.user.username, p);
          const salt = makeSalt();
          const hash = await hashPassword(p, salt);
          latest.users = latest.users.map((u) =>
            u.username === item.user.username ? { ...u, cloudUid: cUid, pass: hash, passSalt: salt } : u
          );
        }
        latest.cloud = true;
        await save(latest);
        const r = await window.SM.push();
        if (r.ok) {
          account('Cloud username login enabled on all phones.', 'success');
        } else {
          setNotice(`Account enabled, but data upload failed: ${r.reason || 'unknown error'}`);
        }
      } catch (e) {
        setNotice(`Cloud error: ${e.message}`);
      } finally {
        if (goBtn.isConnected) { goBtn.disabled = false; goBtn.textContent = 'Enable Cloud Login'; }
      }
    });

    screen(
      'Enable Cloud Login',
      'Other phones will only need a username and password to sync automatically.',
      pwInput,
      ...coordInputs.map((x) => el('label', { className: 'field' },
        el('span', { className: 'field-label', textContent: `Coordinator: ${x.user.name} (${x.user.username})` }),
        x.input
      )),
      goBtn,
      makeButton('Back', () => account(), 'btn btn-outline')
    );
  }

  function confirmRemoveCoordinator(c) {
    screen(
      `Remove ${c.name}?`,
      `Username "${c.username}" will no longer be able to access school data.`,
      makeButton('Remove User', async () => {
        setNotice('');
        const d = load();
        if (c.cloudUid) {
          try {
            await window.SchoolStorage.removeStaff(c.cloudUid);
          } catch (e) {
            setNotice(`Cloud error: ${e.message}`);
            return;
          }
        }
        d.users = d.users.filter((x) => x.username !== c.username);
        await save(d);
        account('Coordinator removed.', 'success');
      }, 'btn btn-danger'),
      makeButton('Cancel', () => account(), 'btn btn-outline')
    );
  }

  function account(initialMsg = '', msgType = 'info') {
    const user = me();
    if (!user) return login();

    const d = load();
    const kids = [
      el('div', { className: 'receipt-box' },
        el('div', { className: 'row-between' },
          el('strong', { textContent: user.name }),
          el('span', { className: 'badge badge-neutral', textContent: user.role })
        ),
        el('div', { className: 'text-xs muted', textContent: `Username: ${user.username} · ${user.phone}` })
      )
    ];

    if (user.role === 'admin') {
      if (!d.cloud) {
        kids.push(makeButton('Enable Username Login on All Phones', showEnableCloudScreen));
      }
      kids.push(
        el('div', { className: 'grid-2' },
          makeButton('Edit My Profile', () => edit(user), 'btn btn-outline btn-sm'),
          makeButton('+ Coordinator', () => edit(), 'btn btn-primary btn-sm')
        )
      );
      const coords = d.users.filter((x) => x.role === 'coordinator');
      if (coords.length) {
        kids.push(el('div', { className: 'field-label', textContent: 'Coordinators' }));
        coords.forEach((c) => {
          kids.push(
            el('div', { className: 'sub-row' },
              el('div', { className: 'min-w-0' },
                el('div', { className: 'text-xs font-bold truncate', textContent: c.name }),
                el('div', { className: 'text-xs muted truncate', textContent: `${c.username} · ${c.phone}` })
              ),
              el('div', { className: 'row', style: 'gap:5px' },
                makeButton('Edit', () => edit(c), 'btn btn-outline btn-sm'),
                makeButton('Remove', () => confirmRemoveCoordinator(c), 'btn btn-danger-soft btn-sm')
              )
            )
          );
        });
      }
    }

    kids.push(
      el('div', { className: 'grid-2 sep-top' },
        makeButton('Logout', async () => {
          await window.SchoolStorage.signOutCloud();
          sessionStorage.removeItem(SES);
          location.reload();
        }, 'btn btn-danger-soft'),
        makeButton('Close', close, 'btn btn-outline')
      )
    );

    screen('Account', '', ...kids);
    if (initialMsg) setNotice(initialMsg, msgType);
  }

  function edit(old) {
    const role = old ? old.role : 'coordinator';
    const f = userFields(old);
    const saveBtn = makeButton('Save', async () => {
      setNotice('');
      saveBtn.disabled = true;
      try {
        if (await saveUser(f, role, old)) {
          account(old ? 'Profile updated.' : 'Coordinator added.', 'success');
        }
      } finally {
        if (saveBtn.isConnected) saveBtn.disabled = false;
      }
    });
    screen(
      old ? `Edit ${role === 'admin' ? 'Admin' : 'Coordinator'}` : 'Add Coordinator',
      role === 'coordinator' ? 'Coordinators can record attendance, fees, and messages.' : '',
      ...f,
      saveBtn,
      makeButton('Back', () => account(), 'btn btn-outline')
    );
  }

  window.SM.ready.then(() => {
    // Only show offline/unsynced alert bar when relevant (cloud enabled, offline, or sync error)
    const bar = el('div', { className: 'sync-alert-bar hidden no-print' });
    document.body.append(bar);
    let timer = null;

    window.SchoolStorage.onStatusChange((st) => {
      clearTimeout(timer);
      if (st.mode === 'synced' || st.mode === 'syncing') {
        bar.classList.add('hidden');
        return;
      }
      const cloudEnabled = !!load().cloud;
      if (!cloudEnabled && st.mode !== 'error') {
        bar.classList.add('hidden');
        return;
      }
      timer = setTimeout(() => {
        bar.textContent = st.mode === 'offline'
          ? 'No internet: changes are saved locally and will sync when back online.'
          : st.mode === 'error'
            ? `Sync issue: ${st.lastError || 'Check connection or log in again.'}`
            : 'Not synced: log out and log in again with internet on.';
        bar.classList.remove('hidden');
      }, 6000);
    });

    const headerActions = document.querySelector('.header-actions');
    if (headerActions && !document.getElementById('btn-account')) {
      const acctBtn = el('button', {
        id: 'btn-account',
        type: 'button',
        className: 'icon-btn',
        title: 'Account',
        onclick: () => account()
      });
      acctBtn.setAttribute('aria-label', 'Account');
      acctBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
      headerActions.append(acctBtn);
    }

    setInterval(() => {
      if (sessionStorage.getItem(SES) && !me()) {
        sessionStorage.removeItem(SES);
        location.reload();
      }
    }, 3000);

    if (!load().users.length || !me()) {
      login();
    }
  });
})();
