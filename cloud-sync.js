/**
 * Durable storage & optional Firebase Cloud Sync + Backend Auto-SMS/WhatsApp connector.
 *
 * 1. Primary local storage: IndexedDB ("school_manager_db") so records survive reloads,
 *    browser restarts, and offline use (mirrored to localStorage as extra safety).
 * 2. Cloud Sync (optional, recommended for zero-data-loss):
 *    Connect your own free Firebase project (Auth + Firestore). Whenever you reinstall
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
  const FETCH_TIMEOUT_MS = 15000;

  const DEFAULT_CONFIG = Object.freeze({
    apiKey: 'AIzaSyANRMMbA7CS5iUtGAHFDBaI3PHaisO-KMY',
    authDomain: 'alsuffa-school.firebaseapp.com',
    projectId: 'alsuffa-school',
    storageBucket: 'alsuffa-school.firebasestorage.app',
    messagingSenderId: '993231463996',
    appId: '1:993231463996:web:2f524369b4a0ffcd864539'
  });

  let dbPromise = null;
  let fbApp = null;
  let fbAuth = null;
  let fbDb = null;
  let fbMods = null;
  let fbInitPromise = null;
  let authUnsub = null;
  let snapUnsub = null;
  let onlineRetryBound = false;
  let pending = false;
  let syncListeners = [];
  let status = {
    mode: 'local', // 'local' | 'syncing' | 'synced' | 'offline' | 'error'
    userEmail: '',
    uid: '',
    lastSyncedAt: null,
    lastError: ''
  };

  function getDefaultConfig() {
    return { ...DEFAULT_CONFIG };
  }

  function emitStatus() {
    syncListeners.forEach((fn) => {
      try { fn({ ...status }); } catch { /* ignore listener errors */ }
    });
  }

  function onStatusChange(fn) {
    if (typeof fn !== 'function') return () => {};
    syncListeners.push(fn);
    fn({ ...status });
    return () => {
      syncListeners = syncListeners.filter((x) => x !== fn);
    };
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
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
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
    } catch { /* fall through to localStorage */ }
    try {
      const raw = localStorage.getItem(LS_BACKUP_KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* ignore corrupt backup */ }
    // Migrate from v1 standalone artifact if present
    try {
      const v1 = localStorage.getItem('school_manager_pk_v1');
      if (v1) return JSON.parse(v1);
    } catch { /* ignore corrupt v1 backup */ }
    return null;
  }

  async function saveLocalState(stateObj, keepTimestamp = false) {
    const snapshot = {
      ...stateObj,
      updatedAt: keepTimestamp && Number.isFinite(stateObj?.updatedAt)
        ? stateObj.updatedAt
        : Date.now()
    };
    let idbOk = false;
    let lsOk = false;
    try {
      await idbSet(STATE_KEY, snapshot);
      idbOk = true;
    } catch (e) {
      console.warn('IndexedDB save failed:', e);
    }
    try {
      localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(snapshot));
      lsOk = true;
    } catch (e) {
      console.warn('localStorage mirror save failed:', e);
    }
    if (!idbOk && !lsOk) {
      status = { ...status, lastError: 'Device storage full or unavailable' };
      emitStatus();
    }
    return snapshot;
  }

  async function loadMeta() {
    const defaults = {
      firebaseConfig: null,
      backendUrl: '',
      backendApiKey: '',
      lastBackupAt: null,
      changesSinceBackup: 0,
      lastSyncedAt: null
    };
    try {
      const m = await idbGet(META_KEY);
      if (m && typeof m === 'object') return { ...defaults, ...m };
    } catch { /* fall through */ }
    try {
      const raw = localStorage.getItem(META_KEY);
      if (raw) return { ...defaults, ...JSON.parse(raw) };
    } catch { /* ignore corrupt meta */ }
    return defaults;
  }

  async function saveMeta(meta) {
    try { await idbSet(META_KEY, meta); } catch { /* ignore */ }
    try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* ignore */ }
  }

  async function requestPersistentStorage() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        const already = await navigator.storage.persisted();
        if (already) return true;
        return await navigator.storage.persist();
      }
    } catch { /* ignore */ }
    return false;
  }

  // Dynamic Firebase loader with concurrency lock (only hits network when needed)
  async function ensureFirebase(config) {
    if (!config || !config.apiKey || !config.projectId) {
      throw new Error('Firebase config missing apiKey or projectId');
    }
    if (fbApp && fbAuth && fbDb && fbMods) {
      return { app: fbApp, auth: fbAuth, db: fbDb, mods: fbMods };
    }
    if (fbInitPromise) return fbInitPromise;

    fbInitPromise = (async () => {
      try {
        const base = `https://www.gstatic.com/firebasejs/${FB_SDK_VER}`;
        const [appMod, authMod, fsMod] = await Promise.all([
          import(`${base}/firebase-app.js`),
          import(`${base}/firebase-auth.js`),
          import(`${base}/firebase-firestore.js`)
        ]);
        const mods = { ...appMod, ...authMod, ...fsMod };
        const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(config);
        const auth = authMod.getAuth(app);
        const db = fsMod.getFirestore(app);
        fbMods = mods;
        fbApp = app;
        fbAuth = auth;
        fbDb = db;
        return { app: fbApp, auth: fbAuth, db: fbDb, mods: fbMods };
      } finally {
        fbInitPromise = null;
      }
    })();

    return fbInitPromise;
  }

  // Username/password login maps each staff member to a Firebase Auth account
  const mail = (u) => `${String(u || '').trim().toLowerCase()}@alsuffa-school.app`;
  const dataRef = () => fbMods.doc(fbDb, 'school', 'data');

  function clearSnapshotListener() {
    if (typeof snapUnsub === 'function') {
      try { snapUnsub(); } catch { /* ignore */ }
      snapUnsub = null;
    }
  }

  async function staffLogin(username, password) {
    await ensureFirebase(DEFAULT_CONFIG);
    status = { ...status, mode: 'syncing', lastError: '' };
    emitStatus();
    try {
      const cred = await fbMods.signInWithEmailAndPassword(fbAuth, mail(username), password);
      status = { ...status, userEmail: cred.user.email || '', uid: cred.user.uid, lastError: '' };
      const remote = await pullFromCloud();
      status = { ...status, mode: 'synced', lastSyncedAt: Date.now(), lastError: '' };
      emitStatus();
      return remote;
    } catch (err) {
      status = { ...status, mode: 'local', userEmail: '', uid: '', lastError: err.message || 'Login failed' };
      emitStatus();
      throw err;
    }
  }

  async function claimOwner(username, password) {
    const { auth, db, mods } = await ensureFirebase(DEFAULT_CONFIG);
    let cred;
    try {
      cred = await mods.createUserWithEmailAndPassword(auth, mail(username), password);
    } catch (createErr) {
      if (createErr?.code === 'auth/email-already-in-use') {
        cred = await mods.signInWithEmailAndPassword(auth, mail(username), password);
      } else {
        throw createErr;
      }
    }
    const ref = mods.doc(db, 'school', 'owner');
    const owner = await mods.getDoc(ref);
    if (!owner.exists()) {
      await mods.setDoc(ref, { uid: cred.user.uid });
    } else if (owner.data().uid !== cred.user.uid) {
      throw new Error('Another admin already owns this school');
    }
    status = { ...status, uid: cred.user.uid, userEmail: mail(username), lastError: '' };
    emitStatus();
    return cred.user.uid;
  }

  // Secondary app instance so creating a coordinator account does not sign out admin
  async function createStaff(username, password) {
    const { db, mods } = await ensureFirebase(DEFAULT_CONFIG);
    const second = mods.getApps().find((a) => a.name === 'staff') || mods.initializeApp(DEFAULT_CONFIG, 'staff');
    const auth = mods.getAuth(second);
    let cred;
    try {
      cred = await mods.createUserWithEmailAndPassword(auth, mail(username), password);
    } catch (createErr) {
      if (createErr?.code === 'auth/email-already-in-use') {
        cred = await mods.signInWithEmailAndPassword(auth, mail(username), password);
      } else {
        throw createErr;
      }
    }
    await mods.setDoc(mods.doc(db, 'school', 'owner', 'members', cred.user.uid), { username });
    await mods.signOut(auth);
    return cred.user.uid;
  }

  async function removeStaff(uid) {
    const { db, mods } = await ensureFirebase(DEFAULT_CONFIG);
    await mods.deleteDoc(mods.doc(db, 'school', 'owner', 'members', uid));
  }

  async function changeMyPassword(password) {
    if (!fbAuth?.currentUser || !fbMods) throw new Error('Not signed in to cloud');
    await fbMods.updatePassword(fbAuth.currentUser, password);
  }

  async function initCloud(meta, onRemoteData) {
    meta.firebaseConfig = meta.firebaseConfig || getDefaultConfig();
    if (!navigator.onLine) {
      status = { ...status, mode: 'offline', lastError: 'No internet connection' };
      emitStatus();
      if (!onlineRetryBound) {
        onlineRetryBound = true;
        window.addEventListener('online', () => {
          onlineRetryBound = false;
          initCloud(meta, onRemoteData);
        }, { once: true });
      }
      return;
    }

    try {
      const { auth, mods } = await ensureFirebase(meta.firebaseConfig);
      if (typeof authUnsub === 'function') {
        authUnsub();
        authUnsub = null;
      }
      clearSnapshotListener();

      authUnsub = mods.onAuthStateChanged(auth, async (user) => {
        clearSnapshotListener();
        if (!user) {
          pending = false;
          status = { ...status, mode: 'local', userEmail: '', uid: '', lastError: '' };
          emitStatus();
          return;
        }
        status = { ...status, mode: 'syncing', userEmail: user.email || '', uid: user.uid, lastError: '' };
        emitStatus();
        try {
          const remote = await pullFromCloud();
          const localBefore = await loadLocalState();
          const remoteTs = Number(remote?.updatedAt) || 0;
          const localTs = Number(localBefore?.updatedAt) || 0;

          if (remote && (!localBefore || localBefore.isDemo || remoteTs > localTs + 2000)) {
            if (onRemoteData) await onRemoteData(remote);
          } else if (localBefore && !localBefore.isDemo && (!remote || localTs > remoteTs + 2000)) {
            await pushToCloud(localBefore);
          }

          snapUnsub = mods.onSnapshot(
            dataRef(),
            (snap) => {
              if (snap.exists() && !snap.metadata.hasPendingWrites && onRemoteData) {
                onRemoteData(snap.data());
              }
            },
            (err) => {
              status = { ...status, mode: 'error', lastError: err?.message || 'Realtime sync interrupted' };
              emitStatus();
            }
          );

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
      if (!onlineRetryBound) {
        onlineRetryBound = true;
        window.addEventListener('online', () => {
          onlineRetryBound = false;
          initCloud(meta, onRemoteData);
        }, { once: true });
      }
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
    clearSnapshotListener();
    pending = false;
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
      const updatedAt = Number(stateObj?.updatedAt) || Date.now();
      const payload = {
        ...stateObj,
        updatedAt,
        syncedAt: new Date().toISOString()
      };
      await fbMods.setDoc(dataRef(), payload);
      pending = false;
      status = { ...status, mode: 'synced', lastSyncedAt: Date.now(), lastError: '' };
      emitStatus();
      return { ok: true, updatedAt };
    } catch (err) {
      status = { ...status, mode: 'error', lastError: err.message || 'Push failed' };
      emitStatus();
      return { ok: false, reason: err.message || 'Push failed' };
    }
  }

  // Automatically retry any pending cloud upload when online and visible
  async function retry() {
    if (!pending || !fbAuth?.currentUser || !navigator.onLine || document.hidden) return;
    const local = await loadLocalState();
    if (local && !local.isDemo) await pushToCloud(local);
  }
  setInterval(retry, 20000);
  window.addEventListener('online', retry);
  document.addEventListener('visibilitychange', retry);

  async function pullFromCloud() {
    if (!fbAuth || !fbAuth.currentUser || !fbDb || !fbMods) return null;
    const snap = await fbMods.getDoc(dataRef());
    if (!snap.exists()) return null;
    return snap.data();
  }

  async function fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error('Request timed out');
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function sendViaBackend(meta, endpoint, body) {
    const base = String(meta.backendUrl || '').replace(/\/+$/, '');
    if (!base) throw new Error('Backend server URL not configured');
    const res = await fetchWithTimeout(`${base}${endpoint}`, {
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
    const res = await fetchWithTimeout(`${base}/health`, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function getStatus() {
    return { ...status };
  }

  return {
    getDefaultConfig,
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
