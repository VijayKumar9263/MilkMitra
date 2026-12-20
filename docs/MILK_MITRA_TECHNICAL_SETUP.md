# Milk Mitra — Technical Architecture & Firebase Setup Guide

## 1. Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend Framework** | React 19, TypeScript, Vite 6 |
| **Styling & Icons** | Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React |
| **Routing & Forms** | React Router v7 (`createBrowserRouter`), React Hook Form, Zod |
| **Client Utilities** | `date-fns`, `jspdf` (PDF generation), `qrcode` (UPI QR), `vite-plugin-pwa` |
| **Backend / BaaS** | Firebase Authentication (Email/Password), Cloud Firestore, Firestore Security Rules, Firebase App Check (optional reCAPTCHA v3), Firebase Hosting |
| **Testing** | Vitest, `@firebase/rules-unit-testing` (Firebase Emulator Suite) |

> **Spark Plan Compatibility:** All PDF generation, UPI QR rendering, CSV exports, and billing calculations run on the client side or directly against Firestore. No Cloud Functions, paid WhatsApp/SMS APIs, or Blaze billing are required.

---

## 2. Folder Structure

```text
MilkMitra/
├── docs/
│   ├── MILK_MITRA_USE_CASES.md
│   └── MILK_MITRA_TECHNICAL_SETUP.md
├── public/
│   └── icons/
│       ├── Background_image.png
│       ├── MilkMitra_Cow_Mascot.png
│       └── MilkMitra_Logo.png
├── src/
│   ├── components/
│   │   ├── layout/          # VendorLayout (bottom nav + desktop sidebar), AdminLayout
│   │   ├── ui/              # ConfirmDialog, EmptyState, OfflineBanner, Skeleton
│   │   ├── BrandLogo.tsx
│   │   └── FirebaseSetupScreen.tsx
│   ├── contexts/
│   │   ├── AuthContext.tsx
│   │   └── ToastContext.tsx
│   ├── lib/
│   │   └── firebase.ts      # Firebase app, Auth, Firestore persistent cache, App Check, Emulator hook
│   ├── pages/
│   │   ├── admin/           # AdminOverviewPage, AdminVendorsPage, AdminAuditLogsPage, AdminSettingsPage
│   │   ├── auth/            # AuthPage
│   │   └── vendor/          # Dashboard, Onboarding, DailyEntries, Customers, CustomerDetail,
│   │                        # MilkTypes, Bills, BillDetail, Payments, Reports, Profile, BillingSettings, Help, More
│   ├── services/
│   │   ├── adminService.ts
│   │   ├── billingService.ts
│   │   ├── customerService.ts
│   │   ├── entryService.ts
│   │   └── vendorService.ts
│   ├── types/
│   │   └── index.ts         # Domain TypeScript interfaces
│   ├── utils/
│   │   ├── billingEngine.ts # Pure billing & rate resolution logic
│   │   ├── dates.ts         # Calendar/custom cycle date helpers
│   │   ├── money.ts         # Integer paise & ml formatting/math
│   │   ├── pdfGenerator.ts  # Multi-page A4 jsPDF invoice + embedded UPI QR
│   │   ├── sharing.ts       # wa.me & sms: URL builders + phone validation
│   │   └── upi.ts           # UPI URI & local QR data URL generator
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── tests/
│   ├── billingEngine.test.ts
│   ├── firestore.rules.test.ts
│   ├── moneyAndDates.test.ts
│   └── upiAndSharing.test.ts
├── .env.example
├── firebase.json
├── firestore.indexes.json
├── firestore.rules
├── package.json
├── vite.config.ts
└── vitest.config.ts
```

---

## 3. Firestore Database Schema

All vendor business data is isolated under `vendors/{vendorId}` (where `vendorId == ownerUid` in the MVP):

- `vendors/{vendorId}` — `ownerUid`, `businessName`, `ownerName`, `mobileNumber`, `email`, `address`, `upiId`, `upiPayeeName`, `status` (`active` | `suspended`), `onboardingCompleted`, `createdAt`, `updatedAt`
- `vendors/{vendorId}/milkTypes/{milkTypeId}` — `vendorId`, `name`, `defaultRatePaise`, `isActive`
- `vendors/{vendorId}/customers/{customerId}` — `vendorId`, `name`, `mobileNumber`, `whatsappNumber`, `address`, `defaultMilkTypeId`, `defaultQuantityMl`, `ratePaisePerLitre`, `subscriptions[]`, `joiningDate`, `notes`, `isActive`
- `vendors/{vendorId}/customerRates/{rateId}` — `vendorId`, `customerId`, `milkTypeId`, `milkTypeName`, `ratePaisePerLitre`, `effectiveFrom` (`YYYY-MM-DD`)
- `vendors/{vendorId}/milkEntries/{date__customerId__milkTypeId}` — deterministic ID; stores `quantityMl`, `ratePaisePerLitre` (snapshot), `amountPaise`, `date`
- `vendors/{vendorId}/billingSettings/default` — `cycleType` (`calendar_month` | `custom_day`), `cycleStartDay` (1–28), `billPrefix`, `dueDays`, `defaultNotes`
- `vendors/{vendorId}/bills/{billId}` — deterministic initial ID `${periodKey}__${customerId}`; stores `milkSummaries[]`, `dailyItems[]`, integer paise totals, `status`, `revision`, `revisionOfBillId`, `revisedToBillId`
- `vendors/{vendorId}/payments/{paymentId}` — strictly positive `amountPaise`, `paymentDate`, `method`, optional `billId`, `reference`
- `vendors/{vendorId}/auditLogs/{logId}` — append-only vendor audit trail
- `platformAdmins/{uid}` — server-provisioned Super Admin records (`active: true`, `email`, `name`)
- `platformAuditLogs/{logId}` — append-only Super Admin audit logs
- `platformSettings/public` — global support info and registration toggle

---

## 4. Multi-Tenant Security & Super Admin Provisioning

Security is enforced in `firestore.rules`:
- **No permissive rules:** Unauthenticated reads/writes are denied everywhere.
- **Tenant Isolation:** `isVendorOwner(vendorId)` verifies `request.auth.uid == vendorId`. Vendor A cannot read or write any document under Vendor B.
- **Suspended Vendor Enforcement:** `isActiveVendor(vendorId)` checks `vendors/{vendorId}.status == 'active'`. Vendors cannot change their own `status` field.
- **Immutable Ledger:** `delete` is denied on `bills`, `payments`, `auditLogs`, and `platformAuditLogs`. Payments reject `amountPaise <= 0`.
- **Super Admin Provisioning (Zero Client Privilege Escalation):**
  - `platformAdmins/{uid}` has `allow create, update, delete: if false;` in `firestore.rules`.
  - Vendors cannot include `isAdmin` or `platformAdmin` fields in `vendors/{vendorId}`.
  - **To provision a Super Admin securely:**
    1. Create the admin user in **Firebase Console → Authentication → Users** (copy their `UID`).
    2. In **Firebase Console → Firestore Database**, manually create document `platformAdmins/<ADMIN_UID>` with fields:
       - `email`: `"admin@milkmitra.in"`
       - `name`: `"Platform Admin"`
       - `active`: `true`
       - `createdAt`: `"<ISO timestamp>"`
    3. *(Optional / Production Recommended)*: Use Firebase Admin SDK in a trusted local/server script to set custom claim `{ platformAdmin: true }` on the user's Auth token.

---

## 5. Step-by-Step Firebase Project Setup

### Step 1: Create Firebase Project (Free Spark Plan)
1. Visit [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project**, name it `Milk Mitra` (or similar), and keep it on the **Spark (No-cost)** plan.

### Step 2: Register Web App & Obtain Credentials
1. In the Firebase Console, open your project.
2. Navigate to:
   **Firebase Console → Project Settings → General → Your Apps → Add App (`</>` Web)**
3. Register the app with nickname **Milk Mitra Web** (you may also check Firebase Hosting).
4. Copy the config values shown under **SDK Setup and Configuration → Config**.

### Step 3: Configure Local Environment Variables
Copy `.env.example` to `.env.local` (never commit `.env.local`) and fill in the exact values from Step 2:

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_RECAPTCHA_SITE_KEY=
VITE_USE_FIREBASE_EMULATORS=false
```

### Step 4: Enable Authentication Provider
1. Go to **Build → Authentication → Sign-in method**.
2. Enable **Email/Password**.
> **Note on Phone + Password Auth:** Vendors sign up and sign in using only their **10-digit Mobile Number + Password**. Under the hood, [authPhone.ts](../src/utils/authPhone.ts) deterministically maps the mobile number to `${mobile10}@phone.milkmitra.app` using Firebase's secure Email/Password provider (zero SMS OTP costs, zero plaintext passwords in Firestore). Platform Super Admins sign in via **Platform Admin / Email Login** using their provisioned email.

### Step 5: Create Cloud Firestore Database
1. Go to **Build → Firestore Database → Create database**.
2. Choose **Start in production mode** and select an India region (e.g., `asia-south1` Mumbai).

### Step 6: Deploy Security Rules & Composite Indexes
Login with Firebase CLI and link your project:
```bash
firebase login
firebase use --add
firebase deploy --only firestore:rules,firestore:indexes
```

### Step 7: Optional App Check Setup
1. Register a **reCAPTCHA v3** site key in Google Cloud / reCAPTCHA Admin Console for your hosting domains (`localhost`, `PROJECT_ID.web.app`, and custom domain).
2. In **Firebase Console → Build → App Check → Apps**, register your Web app with reCAPTCHA v3.
3. Add the site key to `VITE_FIREBASE_RECAPTCHA_SITE_KEY` in `.env.local` before building.

---

## 6. Local Development, Testing & Production Build

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Run unit tests (money, dates, billing engine, UPI QR, WhatsApp/SMS)
npm test

# Run Firestore Security Rules tests against local Firebase Emulator Suite
firebase emulators:exec --only firestore "set RUN_FIRESTORE_RULES_TESTS=true&& npm run test:rules"
# (On PowerShell:)
# $env:RUN_FIRESTORE_RULES_TESTS="true"; firebase emulators:exec --only firestore "npm run test:rules"

# Typecheck & production build
npm run build

# Lint
npm run lint
```

---

## 7. Firebase Hosting Deployment & Custom Domain Mapping

### Deploy to `https://PROJECT_ID.web.app`
```bash
npm run build
firebase deploy --only hosting
```

### Connect a Custom Domain (e.g. `https://app.milkmitra.in`)
1. In **Firebase Console → Hosting → Add custom domain**, enter `app.milkmitra.in`.
2. Firebase will show domain ownership TXT verification records and A/CNAME DNS records exact to your project.
3. Add those exact DNS records at your domain registrar (do not guess IP addresses).
4. Wait for DNS propagation and automatic SSL certificate provisioning by Firebase Hosting.
5. Add the custom domain to **Authentication → Settings → Authorized domains** (and reCAPTCHA v3 allowed domains if App Check is enabled).

---

## 8. Free Spark Plan Limitations & Future Scaling

1. **No Unattended Background Cron Jobs:** Firebase Hosting serves static assets only; scheduled automatic end-of-month bill generation without opening the app requires Firebase Cloud Functions / Cloud Scheduler (Blaze plan). In the free MVP, Milk Mitra detects due cycles when the vendor opens the dashboard and provides a manual one-tap Generate button.
2. **Manual WhatsApp & SMS Sharing:** Uses `wa.me` and `sms:` links with no automated delivery or file auto-attachment. Official WhatsApp Business API or SMS gateways can be integrated later with explicit cost approval.
3. **Manual Payment Confirmation:** UPI QR codes cannot auto-verify bank settlement without a payment gateway webhook.
4. **Offline Behavior:** Static app shell is cached via PWA (`vite-plugin-pwa`) and Firestore persistence is enabled, while an offline banner warns the vendor to reconnect to sync new writes reliably. Sensitive customer/billing REST payloads are not cached in Workbox runtime caches.
5. **Multi-Staff Extensibility:** Current rules map `vendorId == request.auth.uid`. Staff sub-accounts can be added later via a `staffUids` map on `vendors/{vendorId}` and a `hasVendorAccess(vendorId)` helper in `firestore.rules`.
