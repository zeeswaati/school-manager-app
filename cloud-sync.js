/**
 * Durable storage & optional Firebase Cloud Sync + Backend Auto-SMS/WhatsApp connector.
 *
 * 1. Primary local storage: IndexedDB ("school_manager_db") so records survive reloads,
 *    browser restarts, and offline use (mirrored to localStorage as extra safety).
 * 2. Cloud Sync (optional, recommended for FOREVER zero-data-loss):
 *    Connect your own free Firebase project (Auth + Firestore). Whenever you delete
 *    the app or change phones, just log in and all data comes right back.
 * 3. Optional Auto-Send Backend: Connect the included ./backend Node.js server to
 *    send absent SMS/WhatsApp automatically in the background.
 */
window.SchoolStorage = (() => {
  const DB_NAME = 'school_manager_db';
  const STORE_NAME = 'kv';
  const STATE_KEY = 'app_state_v2';
  const META_KEY = 'sync_meta_v2';
  const LS_BACKUP_KEY = 'school_manager_ls_mirror_v2';
  const FB_SDK_VER = '10.12.5';

  const CONFIG = { apiKey: "AIzaSyANRMMbA7CS5iUtGAHFDBaI3PHaisO-KMY", authDomain: "alsuffa-school.firebaseapp.com", projectId: "alsuffa-school", storageBucket: "alsuffa-school.firebasestorage.app", messagingSenderId: "993231463996", appId: "1:993231463996:web:2f524369b4a0ffcd864539" };
  let dbPromise = null;
  let fbApp = null;
  let fbAuth = null;
  let fbDb = null;
  let fbMods = null;
  let syncListeners = [];
  let status = {
    mode: 'local', // 'local' | 'syncing' | 'synced' | 'offline' | 'error'
    userEmail: '',
    uid: '',
    lastSyncedAt: null,
    lastError: ''
  };

  function emitStatus() {
    syncListeners.forEach((fn) => {
      try { fn({ ...status }); } catch (e) {}
    });
  }

  function onStatusChange(fn) {
    syncListeners.push(fn);
    fn({ ...status });
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function idbGet(key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbSet(key, val) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(val, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async function loadLocalState() {
    try {
      const fromIdb = await idbGet(STATE_KEY);
      if (fromIdb && typeof fromIdb === 'object') return fromIdb;
    } catch (e) {}
    try {
      const raw = localStorage.getItem(LS_BACKUP_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    // Migrate from v1 standalone artifact if present
    try {
      const v1 = localStorage.getItem('school_manager_pk_v1');
      if (v1) return JSON.parse(v1);
    } catch (e) {}
    return null;
  }

  async function saveLocalState(stateObj) {
    const snapshot = { ...stateObj, updatedAt: Date.now() };
    try { await idbSet(STATE_KEY, snapshot); } catch (e) {}
    try { localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(snapshot)); } catch (e) {}
    return snapshot;
  }

  async function loadMeta() {
    try {
      const m = await idbGet(META_KEY);
      if (m && typeof m === 'object') return m;
    } catch (e) {}
    try {
      const raw = localStorage.getItem(META_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {
      firebaseConfig: null,
      backendUrl: '',
      backendApiKey: '',
      lastBackupAt: null,
      changesSinceBackup: 0,
      lastSyncedAt: null
    };
  }

  async function saveMeta(meta) {
    try { await idbSet(META_KEY, meta); } catch (e) {}
    try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {}
  }

  // Ask browser for persistent storage so Android/Chrome avoids auto-clearing IndexedDB
  async function requestPersistentStorage() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        const already = await navigator.storage.persisted();
        if (already) return true;
        return await navigator.storage.persist();
      }
    } catch (e) {}
    return false;
  }

  // Dynamic Firebase loader (only hits network when user configures Firebase!)
  async function ensureFirebase(config) {
    if (!config || !config.apiKey || !config.projectId) {
      throw new Error('Firebase config missing apiKey or projectId');
    }
    if (fbApp && fbAuth && fbDb && fbMods) {
      return { app: fbApp, auth: fbAuth, db: fbDb, mods: fbMods };
    }
    const base = `https://www.gstatic.com/firebasejs/${FB_SDK_VER}`;
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${base}/firebase-app.js`),
      import(`${base}/firebase-auth.js`),
      import(`${base}/firebase-firestore.js`)
    ]);
    fbMods = { ...appMod, ...authMod, ...fsMod };
    fbApp = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(config);
    fbAuth = authMod.getAuth(fbApp);
    fbDb = fsMod.getFirestore(fbApp);
    return { app: fbApp, auth: fbAuth, db: fbDb, mods: fbMods };
  }

  // Username/password login: har user ka apna Firebase account
  const mail = (u) => `${u}@alsuffa-school.app`;
  const dataRef = () => fbMods.doc(fbDb, 'school', 'data');

  async function staffLogin(username, password) {
    await signIn(CONFIG, mail(username), password);
    return pullFromCloud();
  }

  async function claimOwner(username, password) {
    const { auth, db, mods } = await ensureFirebase(CONFIG);
    let cred;
    try { cred = await mods.createUserWithEmailAndPassword(auth, mail(username), password); }
    catch (e) { cred = await mods.signInWithEmailAndPassword(auth, mail(username), password); }
    const ref = mods.doc(db, 'school', 'owner');
    const owner = await mods.getDoc(ref);
    if (!owner.exists()) await mods.setDoc(ref, { uid: cred.user.uid });
    else if (owner.data().uid !== cred.user.uid) throw new Error('Another admin already owns this school');
    status = { ...status, uid: cred.user.uid, userEmail: mail(username) };
    return cred.user.uid;
  }

  // Alag app instance, taake admin sign out na ho
  async function createStaff(username, password) {
    const { db, mods } = await ensureFirebase(CONFIG);
    const second = mods.getApps().find((a) => a.name === 'staff') || mods.initializeApp(CONFIG, 'staff');
    const auth = mods.getAuth(second);
    let cred;
    try { cred = await mods.createUserWithEmailAndPassword(auth, mail(username), password); }
    catch (e) { cred = await mods.signInWithEmailAndPassword(auth, mail(username), password); }
    await mods.setDoc(mods.doc(db, 'school', 'owner', 'members', cred.user.uid), { username });
    await mods.signOut(auth);
    return cred.user.uid;
  }

  async function removeStaff(uid) {
    const { db, mods } = await ensureFirebase(CONFIG);
    await mods.deleteDoc(mods.doc(db, 'school', 'owner', 'members', uid));
  }

  async function changeMyPassword(password) {
    await fbMods.updatePassword(fbAuth.currentUser, password);
  }

  async function initCloud(meta, onRemoteData) {
    meta.firebaseConfig = meta.firebaseConfig || CONFIG;
    if (!meta.firebaseConfig) {
      status = { ...status, mode: 'local', userEmail: '', uid: '', lastError: '' };
      emitStatus();
      return;
    }
    if (!navigator.onLine) {
      status = { ...status, mode: 'offline', lastError: 'No internet connection' };
      emitStatus();
      window.addEventListener('online', () => initCloud(meta, onRemoteData), { once: true });
      return;
    }
    try {
      const { auth, mods } = await ensureFirebase(meta.firebaseConfig);
      mods.onAuthStateChanged(auth, async (user) => {
        if (!user) {
          status = { ...status, mode: 'local', userEmail: '', uid: '', lastError: '' };
          emitStatus();
          return;
        }
        status = { ...status, mode: 'syncing', userEmail: user.email || '', uid: user.uid, lastError: '' };
        emitStatus();
        try {
          const remote = await pullFromCloud();
          if (remote && onRemoteData) await onRemoteData(remote);
          // Offline mein ki gayi tabdeeli net aate hi cloud bhejein
          const local = await loadLocalState();
          if (local && !local.isDemo && (!remote || local.updatedAt > (remote.updatedAt || 0) + 2000)) await pushToCloud(local);
          const ref = dataRef();
          mods.onSnapshot(ref, (snap) => {
            if (snap.exists() && !snap.metadata.hasPendingWrites && onRemoteData) onRemoteData(snap.data());
          }, () => {});
          status = {
            ...status,
            mode: 'synced',
            lastSyncedAt: Date.now(),
            lastError: ''
          };
          emitStatus();
        } catch (err) {
          status = { ...status, mode: 'error', lastError: err.message || 'Cloud sync failed' };
          emitStatus();
        }
      });
    } catch (err) {
      status = { ...status, mode: 'error', lastError: err.message || 'Could not load Firebase' };
      window.addEventListener('online', () => initCloud(meta, onRemoteData), { once: true });
      emitStatus();
    }
  }

  async function signUp(config, email, password) {
    const { auth, mods } = await ensureFirebase(config);
    const cred = await mods.createUserWithEmailAndPassword(auth, email, password);
    status = { ...status, mode: 'synced', userEmail: cred.user.email || '', uid: cred.user.uid, lastError: '' };
    emitStatus();
    return cred.user;
  }

  async function signIn(config, email, password) {
    const { auth, mods } = await ensureFirebase(config);
    const cred = await mods.signInWithEmailAndPassword(auth, email, password);
    status = { ...status, mode: 'synced', userEmail: cred.user.email || '', uid: cred.user.uid, lastError: '' };
    emitStatus();
    return cred.user;
  }

  async function signOutCloud() {
    if (fbAuth && fbMods) {
      await fbMods.signOut(fbAuth);
    }
    status = { ...status, mode: 'local', userEmail: '', uid: '', lastError: '' };
    emitStatus();
  }

  async function pushToCloud(stateObj) {
    if (!fbAuth || !fbAuth.currentUser || !fbDb || !fbMods) {
      return { ok: false, reason: 'not-signed-in' };
    }
    pending = true;
    if (!navigator.onLine) {
      status = { ...status, mode: 'offline' };
      emitStatus();
      return { ok: false, reason: 'offline' };
    }
    status = { ...status, mode: 'syncing', lastError: '' };
    emitStatus();
    try {
      const ref = dataRef();
      const payload = {
        ...stateObj,
        updatedAt: Date.now(),
        syncedAt: new Date().toISOString()
      };
      await fbMods.setDoc(ref, payload);
      pending = false;
      status = { ...status, mode: 'synced', lastSyncedAt: Date.now(), lastError: '' };
      emitStatus();
      return { ok: true };
    } catch (err) {
      status = { ...status, mode: 'error', lastError: err.message || 'Push failed' };
      emitStatus();
      return { ok: false, reason: err.message };
    }
  }

  // Jo upload reh gaya ho, khud dobara bhejein
  let pending = false;
  async function retry() {
    if (!pending || !navigator.onLine || document.hidden) return;
    const local = await loadLocalState();
    if (local) await pushToCloud(local);
  }
  setInterval(retry, 20000);
  window.addEventListener('online', retry);
  document.addEventListener('visibilitychange', retry);

  async function pullFromCloud() {
    if (!fbAuth || !fbAuth.currentUser || !fbDb || !fbMods) return null;
    const ref = dataRef();
    const snap = await fbMods.getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data();
  }

  // Optional backend API call for 100% automatic absent SMS/WhatsApp
  async function sendViaBackend(meta, endpoint, body) {
    const base = String(meta.backendUrl || '').replace(/\/+$/, '');
    if (!base) throw new Error('Backend server URL not configured');
    const res = await fetch(`${base}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(meta.backendApiKey ? { 'x-api-key': meta.backendApiKey } : {})
      },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Server error (${res.status})`);
    return data;
  }

  async function checkBackendHealth(meta) {
    const base = String(meta.backendUrl || '').replace(/\/+$/, '');
    if (!base) throw new Error('Enter backend server URL first');
    const res = await fetch(`${base}/health`, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function getStatus() { return { ...status }; }

  return {
    loadLocalState,
    saveLocalState,
    loadMeta,
    saveMeta,
    requestPersistentStorage,
    initCloud,
    signUp,
    signIn,
    signOutCloud,
    pushToCloud,
    pullFromCloud,
    staffLogin,
    claimOwner,
    createStaff,
    removeStaff,
    changeMyPassword,
    sendViaBackend,
    checkBackendHealth,
    onStatusChange,
    getStatus
  };
})();
