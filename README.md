# School Manager App (Forever PWA + Cloud Sync)

Yeh app aap ke school ke liye banayi gayi hai taa ke:
1. **Forever use ho sake** (Mobile par real app ki tarah install ho, **offline** bhi chale).
2. **App delete hone ya phone gum hone par bhi data lost NA ho** (**IndexedDB + Firebase Free Cloud Sync + JSON/CSV Backup**).
3. **Students, Hazri (Attendance), Absent SMS/WhatsApp, Fees & Receipts, aur WhatsApp Groups** sab ek hi jagah manage hon.

---

## Step 1: Free Forever Hosting (2 Minutes)
Sab se aasan tareeka (bina coding ke):
1. [app.netlify.com/drop](https://app.netlify.com/drop) kholein (ya **GitHub Pages** / **Cloudflare Pages** use karein).
2. `school-manager-app` folder ko drag & drop kar dein (ya zip extract karke upload karein).
3. Aap ko ek permanent HTTPS link mil jayega (jaise `https://my-school-manager.netlify.app`).

### Mobile par Real App Install Karein
- **Android (Chrome):** Link kholein → menu (`⋮`) → **Install app / Add to Home screen**.
- **iPhone (Safari):** Link kholein → **Share** icon → **Add to Home Screen**.

---

## Step 2: Cloud Sync On Karein (Data NEVER Lost!)
Is se aap ka saara data Google ke **Firebase Free Tier** cloud mein automatically save hota rahega. Phone reset ho ya app delete ho — bas dobara login karein aur 100% data wapas aa jayega.

1. [console.firebase.google.com](https://console.firebase.google.com) par jayein aur **Create a project** karein (free).
2. Left menu → **Build → Authentication → Get started** → **Email/Password** enable karein.
3. Left menu → **Build → Firestore Database → Create database** (Production mode select karein).
4. Firestore → **Rules** tab mein yeh paste karke **Publish** karein (taa ke sirf aap ka account apna data dekh sake):
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId}/{document=**} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```
5. Project Settings (gear icon) → **Your apps → Web (`</>`)** → app register karein aur jo `firebaseConfig` JSON mile usay copy karein (keys ko double-quotes `"apiKey": "..."` mein rakhein).
6. Apni **School Manager App** kholein → top bar mein **`Local` / Cloud button** tap karein → JSON paste karein → apna **School Email & Password** daal kar **Create Account** dabayein!

---

## Step 3: Extra Backup Safety (Har Hafte)
App ke **Cloud Sync & Backup** modal se aap:
- **Full Backup (JSON)** download karke Google Drive mein rakh sakte hain.
- **Students CSV** aur **Fees CSV** Excel/Google Sheets mein khol sakte hain.
- **Save Quick Summary to My WhatsApp** se daily fee & student count apne WhatsApp par save kar sakte hain.

---

## Step 4 (Optional): 100% Automatic Absent SMS / WhatsApp Server
Default mode mein **1-tap WhatsApp & SMS** bilkul free kaam karta hai.
Agar aap chahte hain ke button dabate hi *background* mein sab absent parents ko khud message chala jaye:
1. `backend/` folder ko **Render / Railway / apne PC** par deploy karein (`npm start`).
2. `.env.example` ki values environment variables mein set karein:
   - `SEND_MODE=dry-run` (pehle testing ke liye)
   - `SEND_MODE=whatsapp` (Meta WhatsApp Business Cloud API)
   - `SEND_MODE=twilio-sms` (Twilio SMS)
3. App ke **Cloud Sync & Backup → 3. Auto WhatsApp / SMS Server** mein apna server URL aur `API_SECRET_KEY` save karein.
