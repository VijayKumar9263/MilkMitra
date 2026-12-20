# Milk Mitra

**"Doodh ka hisab, ab aur bhi aasan !"**

Milk Mitra is a mobile-first, multi-tenant SaaS application built for independent Indian milk vendors to manage customers, daily Day/Night milk deliveries, custom per-customer rates, monthly PDF billing, UPI QR payments, and one-tap WhatsApp/SMS bill sharing — designed to run on the **Firebase Spark (free) tier**.

---

## Key Features

- **Multi-Tenant Vendor Isolation:** Each vendor's data (`customers`, `milkTypes`, `customerRates`, `milkEntries`, `bills`, `payments`, `auditLogs`) is stored under `vendors/{vendorId}` and isolated by strict [`firestore.rules`](./firestore.rules).
- **Phone + Password Onboarding:** Vendors register and sign in using their 10-digit Indian mobile number and password (backed by Firebase Email/Password authentication with zero SMS OTP cost), while Platform Super Admins sign in via a separate email-authenticated admin console (`/admin`).
- **Customer & Rate Management:** Support for Cow, Buffalo, and custom milk types; multiple milk subscriptions per customer; **Combined** (daily) or **Day & Night** delivery schedules; per-customer rates with effective-date rate history; and Active/Inactive status pausing.
- **Monthly Calendar Milk Register:** Interactive calendar grid per customer and month with:
  - 1-tap date editing for past, current, or future dates (including `+/-` steppers, decimals, explicit `0 L` support, and dynamic change reasons).
  - **Bulk** range entry modal (`Last 4 Days`, `1st – Today`, `Full Month`, or custom date range) to record pending days together.
  - **Hold** range modal to mark multi-day `0 L` pauses with reason tracking.
  - 1-tap **Confirm Default Day(s)** batch saving.
- **Monthly Billing & Client-Side PDF Invoices:**
  - Calendar-month billing (`1st – Last Day`), duplicate-bill prevention, and automatic bill syncing when milk entries change.
  - Integer-paise and integer-millilitre arithmetic (`0` floating-point drift).
  - Client-side A4 PDF invoice generation (`jsPDF`) named `<Customer_Name>_<dd_MMMM_yyyy>_Bill.pdf`, with real-time preview, direct download, and print support.
- **UPI QR & WhatsApp / SMS Sharing:**
  - Auto-generated UPI QR codes (`qrcode`) or vendor-uploaded custom QR image.
  - One-tap **WhatsApp** (`https://wa.me/...`) and **SMS** (`sms:...`) bill summaries with a public share link (`/bill/:shareToken?download=1`) where customers can view the full invoice, scan UPI QR, and auto-download/open the PDF.
- **Payments, Reports & PWA:**
  - Online/Cash payment tracking with excess advance credit carry-forward.
  - Date-range, milk-type, and billing reports with CSV export.
  - Installable Android/desktop PWA (`vite-plugin-pwa`) with offline banner.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS 4, React Router 7, React Hook Form, Zod, Lucide React
- **Backend / Platform:** Firebase Authentication, Cloud Firestore, Firestore Security Rules, Firebase Hosting, Firebase App Check (optional)
- **Client Utilities:** `jsPDF`, `qrcode`, `date-fns`, `vite-plugin-pwa`
- **Testing & Linting:** Vitest, `@firebase/rules-unit-testing`, ESLint

---

## Project Structure

```text
├── docs/
│   ├── MILK_MITRA_USE_CASES.md          # Functional spec & workflows
│   └── MILK_MITRA_TECHNICAL_SETUP.md    # Architecture & Firebase setup reference
├── public/                              # PWA icons, mascot assets & static files
├── src/
│   ├── components/                      # Layout shells (VendorLayout, AdminLayout) & shared UI
│   ├── contexts/                        # AuthContext & ToastContext
│   ├── lib/                             # Firebase initialization
│   ├── pages/
│   │   ├── admin/                       # Super Admin dashboard, vendors, logs, settings
│   │   ├── auth/                        # Login, vendor signup & admin login
│   │   ├── public/                      # Public shareable bill view (/bill/:shareToken)
│   │   └── vendor/                      # Dashboard, Entries, Customers, Bills, Payments, Reports, More
│   ├── services/                        # Firestore service modules
│   ├── types/                           # TypeScript domain models
│   └── utils/                           # Billing engine, money/date helpers, PDF, UPI QR, sharing
├── tests/                               # Vitest unit & Firestore security rule tests
├── firestore.rules                      # Multi-tenant Firestore security rules
├── firestore.indexes.json               # Composite Firestore indexes
├── firebase.json                        # Hosting, PWA headers & Emulator config
└── .env.example                         # Environment variable template
```

---

## Configuration & Setup

### 1. Prerequisites
- **Node.js** `18+` (LTS recommended) and **npm**
- **Firebase CLI**:
  ```bash
  npm install -g firebase-tools
  ```
- A free **Firebase Spark Plan** project from [console.firebase.google.com](https://console.firebase.google.com/)

### 2. Install Dependencies
```bash
git clone <your-repo-url>
cd MilkMitra
npm install
```

### 3. Configure Firebase Services
In the Firebase Console for your project:
1. **Authentication → Sign-in method:** Enable **Email/Password** (used for both vendor phone-mapped auth and admin login; Phone OTP is not required).
2. **Firestore Database:** Create a Cloud Firestore database in Production mode.
3. **Project Settings → General → Your Apps:** Register a **Web App** (e.g., `Milk Mitra Web`) and copy the Firebase config values.

### 4. Set Environment Variables
Copy `.env.example` to `.env` (or `.env.local`):
```bash
cp .env.example .env
```
Fill in your Firebase Web App credentials in `.env`:
```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_app_id

# Optional
VITE_FIREBASE_RECAPTCHA_SITE_KEY=
VITE_USE_FIREBASE_EMULATORS=false
```
> **Security Note:** `.env` and `.env.*` (except `.env.example`) are ignored by [`.gitignore`](./.gitignore). Never commit `.env` or service account keys to GitHub.

### 5. Link Firebase Project & Deploy Rules
```bash
firebase login
firebase use --add
firebase deploy --only firestore:rules,firestore:indexes
```

### 6. Provision a Platform Super Admin (Optional)
Super Admin access cannot be self-registered from the UI:
1. Create a user with your admin email & password in **Firebase Console → Authentication → Users** and copy their **User UID**.
2. In **Firestore Database → Data**, create a document at `platformAdmins/<ADMIN_UID>` with:
   ```json
   {
     "uid": "<ADMIN_UID>",
     "email": "admin@yourdomain.com",
     "name": "Platform Admin",
     "active": true
   }
   ```

---

## Local Development, Testing & Deployment

| Task | Command |
| :--- | :--- |
| Start local dev server | `npm run dev` |
| Run unit tests | `npm test` |
| Run Firestore security rule tests *(with emulators)* | `firebase emulators:exec --only firestore "npm run test:rules"` |
| Lint codebase | `npm run lint` |
| Build production bundle (`dist/`) | `npm run build` |
| Deploy rules, indexes & Hosting to Firebase | `firebase deploy --only firestore:rules,firestore:indexes,hosting` |

---

## Additional Documentation

- [Use Cases & Functional Specification](./docs/MILK_MITRA_USE_CASES.md)
- [Technical Architecture & Firebase Setup Guide](./docs/MILK_MITRA_TECHNICAL_SETUP.md)
