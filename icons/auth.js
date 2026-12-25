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
    const f = [input('Naam', 'text', u.name), input('Mobile number (03xxxxxxxxx)', 'tel', u.phone), input('Username', 'text', u.username), input(u.username ? 'Naya password (khali = purana)' : 'Password (6+)', 'password')];
    f[2].disabled = !!u.username;
    return f;
  }
  async function saveUser(f, role, old) {
    const [name, phone, username, pass] = f.map(i => i.value.trim());
    const d = load();
    if (!name || !username) return alert('Naam aur username likhein');
    if (!/^(\+92|0)3\d{9}$/.test(phone.replace(/[\s-]/g, ''))) return alert('Sahi mobile number likhein');
    if ((!old || pass) && pass.length < 6) return alert('Password kam az kam 6 characters');
    const id = username.toLowerCase();
    if (!old && d.users.some(u => u.username === id)) return alert('Username pehle se mojood hai');
    const user = { name, phone, role, username: id, pass: pass ? await hash(pass) : old.pass };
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
    screen('Admin account banayein', button('Account pehle se hai? Cloud se connect karein', connect, 'btn btn-outline'), ...f, button('Save', async () => {
      if (!await saveUser(f, 'admin')) return;
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0]).slice(0, 8);
      const d = load(); d.recovery = await hash(code); await save(d);
      alert('Recovery code likh kar mehfooz rakhein: ' + code);
      login();
    }));
  }

  function login() {
    const u = input('Username'), p = input('Password', 'password');
    screen('Alsuffa International Public School', u, p, button('Login', async () => {
      const user = load().users.find(x => x.username === u.value.trim().toLowerCase());
      if (!user || user.pass !== await hash(p.value.trim())) return alert('Username ya password ghalat hai');
      sessionStorage.setItem(SES, user.username);
      location.reload();
    }), button('Admin password bhool gaye?', async () => {
      const d = load(), code = prompt('Recovery code'), pass = code && prompt('Naya password (6+)');
      if (!pass || pass.length < 6 || await hash(code.trim()) !== d.recovery) return alert('Reset nahi hua');
      const a = d.users.find(x => x.role === 'admin');
      a.pass = await hash(pass.trim()); await save(d);
      alert('Password badal gaya. Username: ' + a.username);
    }, 'btn btn-outline'), button('Cloud se connect karein', connect, 'btn btn-outline'));
  }

  function account() {
    const user = me(), kids = [el('p', { textContent: `${user.name} (${user.role}) — ${user.phone}` })];
    if (user.role === 'admin') {
      kids.push(button('Mera naam / number / password badlein', () => edit(user)), button('+ Coordinator add karein', () => edit()));
      load().users.filter(x => x.role === 'coordinator').forEach(c => kids.push(
        el('strong', { textContent: `${c.name} — ${c.phone} (${c.username})` }),
        button('Edit', () => edit(c), 'btn btn-outline'),
        button('Remove', async () => { if (!confirm('Remove karein?')) return; const d = load(); d.users = d.users.filter(x => x.username !== c.username); await save(d); account(); }, 'btn btn-outline')));
    }
    kids.push(button('Logout', () => { sessionStorage.removeItem(SES); location.reload(); }, 'btn btn-outline'), button('Wapas', close, 'btn btn-outline'));
    screen('Account', ...kids);
  }

  function edit(old) {
    const role = old ? old.role : 'coordinator', f = userFields(old);
    screen(role === 'admin' ? 'Admin' : 'Coordinator', ...f, button('Save', async () => { if (await saveUser(f, role, old)) account(); }), button('Wapas', account, 'btn btn-outline'));
  }

  SM.ready.then(() => {
  document.querySelector('.header-actions').append(button('👤', account, 'icon-btn'));
  const user = me();
  setInterval(() => { if (sessionStorage.getItem(SES) && !me()) { sessionStorage.removeItem(SES); location.reload(); } }, 3000);
  if (!load().users.length) setup();
  else if (!user) login();
  else if (user.role !== 'admin') {
    const blocked = '[data-tab="fees"],[data-goto="fees"],#qa-collect-fee,[data-open-month],#btn-open-settings,#btn-sync-status';
    document.head.append(el('style', { textContent: blocked + '{display:none!important}' }));
    document.addEventListener('click', e => { if (e.target.closest(blocked)) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  });
})();
