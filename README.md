# School Manager App (Al-Suffah PWA + Cloud Sync)

Offline-first mobile web app (PWA) for managing school operations in one place:
- **Student Records** — class filters, search, roll-number uniqueness check, admission month tracking
- **Daily Attendance** — Present / Absent / Leave with 1-tap WhatsApp, SMS, and batch alert queue
- **Fee Management** — month-wise ledger, single-month view, partial/advance/split receipts, custom fee overrides & waivers
- **Accounts (Income & Expenditure)** — monthly fee register, other income/expenses, printable landscape report
- **WhatsApp & Parent Groups** — reusable templates, cursor-aware placeholder insertion, safe invite links, broadcast queues
- **Multi-user Auth** — Admin + Coordinator accounts with salted password hashing and optional Firebase Cloud Sync
- **Durable Storage** — IndexedDB + `localStorage` mirror + JSON/CSV backup & restore

---

## Project Structure

```text
├── index.html          # App shell, navigation & script loading order
├── styles.css          # Theme-aware design system (light/dark/print)
├── utils.js            # Shared pure utilities & fee/accounting logic
├── cloud-sync.js       # IndexedDB, Firebase Auth/Firestore sync & backend client
├── app.js              # Views, modals, state & event handling
├── auth.js             # Login, setup, recovery & coordinator management
├── sw.js               # Service worker (stale-while-revalidate + offline fallback)
├── manifest.json       # PWA manifest & icons
├── firestore.rules     # Firestore Security Rules matching cloud-sync.js
├── icons/              # PWA icons (180, 192, 512, maskable 512)
├── backend/            # Optional zero-dependency Node.js auto-SMS/WhatsApp server
│   ├── server.js
│   ├── package.json
│   └── .env.example
├── tests/              # Zero-dependency Node test suite
│   └── app.test.mjs
└── package.json        # Check & test scripts
```

---

## Development & Verification

No build step or `npm install` is required — everything runs directly in the browser and Node.js 18+:

```bash
# Syntax check all JavaScript files
npm run check

# Run automated unit & backend integration tests
npm test
```

Serve locally for browser testing (required for Service Worker & ES modules):

```bash
npx serve .
# or: python3 -m http.server 8080
```

---

## Hosting (Free HTTPS PWA)

Deploy the repository root to **Netlify Drop**, **GitHub Pages**, or **Cloudflare Pages** (no build command needed).

### Install on Mobile
- **Android (Chrome):** Open your HTTPS link → menu (`⋮`) → **Install app / Add to Home screen**.
- **iPhone (Safari):** Open your HTTPS link → **Share** → **Add to Home Screen**.

---

## Firebase Cloud Sync Setup

1. Create a free project at [console.firebase.google.com](https://console.firebase.google.com).
2. Enable **Authentication → Email/Password**.
3. Create a **Firestore Database** in Production mode.
4. Copy the contents of [`firestore.rules`](./firestore.rules) into **Firestore → Rules** and click **Publish**.
   - These rules match the app's actual document paths (`/school/owner`, `/school/owner/members/{uid}`, `/school/data`).
5. Copy your Web App `firebaseConfig` JSON from **Project Settings → Your apps** and paste it in the app's **Cloud Sync & Backup** modal (or update `DEFAULT_CONFIG` in `cloud-sync.js`).

> **Note:** Firebase Web API keys are public project identifiers; real security comes from publishing `firestore.rules`.

---

## Optional Auto-Send Backend (WhatsApp Cloud API / Twilio SMS)

1. Deploy `backend/` to Render, Railway, or a server running Node.js 18+ (`npm start`).
2. Configure environment variables from `backend/.env.example`:
   - `SEND_MODE=dry-run` (safe test logging) | `whatsapp` | `twilio-sms`
   - `API_SECRET_KEY=<strong-random-secret>` (**required** for live sending modes)
   - `CORS_ORIGIN=https://your-pwa-domain.example` (recommended in production)
3. Enter the server URL and API key in the app under **Cloud Sync & Backup → 3. Auto WhatsApp / SMS Server**.

---

## Regular Backups

From **Cloud Sync & Backup**, periodically export:
- **Full Backup (JSON)** (recommended weekly to Google Drive)
- **Students CSV** / **Payments CSV** / **Month-Wise Fees CSV** (for Excel / Google Sheets)
