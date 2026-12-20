# Milk Mitra — Product Use Cases & Functional Specification

**Product Name:** Milk Mitra  
**Tagline:** *"Doodh ka hisab, ab aur bhi aasan !"*  
**Target Audience:** Independent Indian milk vendors / local dairies and Platform Super Admins.

---

## 1. Product Overview

Milk Mitra is a multi-tenant, mobile-first web & installable PWA application built to replace paper registers for independent milk vendors in India. Every registered vendor operates inside an isolated tenant workspace (`vendors/{vendorId}`) to manage customers, milk varieties, monthly calendar milk deliveries (Combined or Day & Night), historical customer rates, monthly bills, PDF invoices, UPI/custom QR payments, WhatsApp/SMS sharing, and payment tracking.

Customers do not need to register or install an app; vendors generate bills and share summaries, PDFs, or public view/download links directly with customers.

---

## 2. User Roles & Permissions

| Role | Access Path | Capabilities | Provisioning |
| :--- | :--- | :--- | :--- |
| **Milk Vendor (Business Owner)** | `/login` → `/onboarding` → `/dashboard` | Full management of own business profile, owner photo, UPI ID or custom QR image, milk types, customers, monthly calendar entries, bills, PDFs, payments, and reports. | Public self-registration via Phone Number + Password (mapped over Firebase Email/Password Auth). Isolated to `vendors/{uid}` by Firestore Security Rules. |
| **Platform Super Admin** | `/login` → `/admin` | Platform-wide vendor metrics, customer/bill counts, vendor search, vendor activation/suspension, platform audit logs, and platform settings. | **Never publicly registerable.** Provisioned server-side via Firebase Custom Claims (`platformAdmin: true`) or a protected `platformAdmins/{uid}` document created via Firebase Console / Admin SDK. |
| **End Customer** | `/bill/:shareToken` (public link) | Views and downloads their shared bill PDF and scans the vendor's UPI/custom QR without logging in. | Read-only single-bill access via unguessable `shareToken` in `publicBills/{shareToken}` (`list: false`). |

---

## 3. Vendor Signup & Onboarding Flow

1. Vendor opens `/login` and taps **Sign Up with Phone**.
2. Vendor provides:
   - Dairy / Business Name (`*`)
   - Owner Name (`*`)
   - 10-digit Indian Mobile / WhatsApp Number (`*`)
   - Password (minimum 6 characters, `*`)
3. **Phone + Password Mapping (Spark Plan):** Firebase Phone Auth is OTP-based, so Milk Mitra deterministically maps the validated 10-digit mobile number to `${mobile10}@phone.milkmitra.app` inside Firebase Email/Password Auth while keeping the vendor's mobile number on `vendors/{uid}`. Passwords are never stored in Firestore. Platform Super Admins sign in via **Platform Admin Login** using their provisioned email.
4. On registration, `createVendorProfile()` writes `vendors/{uid}` first (`status: 'active'`, `onboardingCompleted: false`) and initializes `billingSettings/default` and starter milk types (**Cow Milk** ₹60/L, **Buffalo Milk** ₹75/L).
5. Vendor completes the quick 2-step optional onboarding (`/onboarding`):
   - Step 1: Business Address (optional)
   - Step 2: UPI ID & Payee Name (optional)
   - Billing cycle is not asked during signup; monthly calendar billing (1st to end of month) is used by default and adjustable anytime in **Billing Settings**.

---

## 4. Vendor Dashboard (`/dashboard`)

Clean, minimal home screen containing only:
- **Today's Milk Collection** hero card (total ₹ value and litres delivered today).
- **3 Summary Cards:** Active Customers, This Month (₹ & litres), and Total Outstanding (₹).
- **4 Quick Action Cards:** Add Milk Entry, Generate Bills, Add Customer, Collect Payments.
- **3-Step Starter Guide** (shown only when `0` customers exist) and **Due Monthly Bills Banner** when the previous completed month has unbilled entries.

---

## 5. Customer Management (`/customers`, `/customers/:customerId`)

- **Clean Customer Cards:** Displays customer avatar, name, Day & Night icon (if twice daily), WhatsApp number, advance credit badge (if any), and a **1-tap Active / Inactive status toggle** (with confirmation dialog) so vendors can pause customers who stop taking milk for 1–2 months without deleting history.
- **Customer Form Fields:**
  - Customer Name (`*`)
  - Single **WhatsApp Number** (`*` — used for both WhatsApp and SMS sharing)
  - Address
  - **Delivery Schedule Toggle:** `Combined (Once Daily)` vs `Day & Night (Separate shifts)` (`entryMode`)
  - Milk Subscriptions & Custom Rates (`*`), with optional Night default quantity when `Day & Night` is selected
  - Joining Date (`*`) and Notes
- **Customer Detail Page:** Shows subscriptions, current/historical rates, daily milk entries, bills, payments, outstanding balance, advance credit balance, and safe deactivation (`deleteCustomerIfNoHistory`).

---

## 6. Monthly Calendar Milk Register (`/entries`)

- **Top Header:** Compact Month & Year selector (`< December 2026 >`) with native month picker, **Hold** button, and searchable **Customer Switcher** bottom sheet.
- **Confirmed Month Summary:** Displays Confirmed Qty (L), Confirmed Bill (₹), and Confirmed Days (`saved / total days in month`).
- **7-Column Monthly Calendar Grid:**
  - Pre-fills each active day (from joining date up to today) visually with the customer's default quantity (or `<Sun />` Day + `<Moon />` Night icons if `Day & Night` schedule is active).
  - **1-Tap Confirm Defaults:** Saves all unrecorded active days up to today with the customer's default rate & quantity in one atomic batch.
  - **Tap Any Date to Edit + Dynamic Reason Chips:** Modifying a date's quantity prompts for a reason with context-aware quick suggestions:
    - *Less milk* (`Less milk needed today`, `Half quantity requested`, etc.)
    - *Zero / Skip* (`Out of station`, `Delivery paused / Hold`, `House locked`, etc.)
    - *Extra milk* (`Guests at home`, `Festival / Puja`, `Making sweets / curd`, etc.)
  - **Hold Delivery Range (`Hold` button):** Select a `From Date`, `To Date`, and `Reason` to automatically mark `0 L` (Not Delivered) across the entire date range for that customer.
- **Auto-Sync with Bills:** Updating any entry on a month that already has an active bill automatically recalculates and updates that bill.

---

## 7. Monthly Billing, PDF Invoices, UPI/Custom QR & Sharing (`/bills`, `/bills/:billId`)

- **Monthly Billing Flow:** Vendor picks a **Bill Month** (1st to last day of the chosen month, handling 28/29 Feb leap years and 30/31 day months) and selects one or multiple customers to preview and generate bills (no draft checkbox or manual revise step required).
- **Meaningful Bill Numbers:** Pattern `<PREFIX>-<YYYYMM>-<CUST3>-<ID2>` (e.g., `MM-202612-RAH-4A`).
- **Symmetrical PDF Invoice (`jsPDF`):**
  - Header with Milk Mitra **Cow Mascot** logo and slogan.
  - Clean Period & Generated Date strip (without status clutter).
  - Equal-height symmetrical Price Breakdown (left) and Payment QR Card (right — uses uploaded custom QR image or auto-generated UPI QR).
  - Date-wise Milk Delivery Ledger showing `(Day)` / `(Night)` shifts and any change reasons.
- **Real-Time PDF Preview:** Opens an in-app PDF Preview modal (desktop PDF iframe + guaranteed mobile visual invoice sheet) with Download, WhatsApp, and SMS actions.
- **WhatsApp & SMS Sharing:**
  - **WhatsApp:** Shares the generated PDF file + short formatted bill summary via Web Share API on mobile (or downloads PDF + opens `https://wa.me/` with summary & bill link on desktop fallback).
  - **SMS:** Publishes a single-bill public view/download link (`/bill/:shareToken`) and opens the native `sms:` composer with the bill summary and clickable PDF link.

---

## 8. Business Profile, Photo & Custom Payment QR (`/profile`)

- Upload **Owner Profile Photo** (displayed in the top navbar avatar) compressed client-side.
- Configure **Payment QR Settings** with a clear **`OR`** choice:
  - **Option 1:** Auto-generate UPI QR via **UPI ID (VPA)** & Payee Name.
  - **Option 2:** Upload your own **Custom Payment QR Image** (PhonePe/GPay/Paytm screenshot).

---

## 9. Payments & Advance Credit Carry-Forward (`/payments`, Bill Cards, Bill Detail)

- **Payment Received** button on every unpaid/partial Bill Card and inside Bill Detail:
  - Choose **Online (UPI)** or **By Cash** and enter **Amount Received (₹)**.
  - **Excess Cash / Advance Carry-Forward:** If the customer pays more than the due amount (e.g., ₹4,000 for a ₹3,890 bill), the vendor can save the extra ₹110 as **Advance Credit** (`advanceCreditPaise`), which is automatically deducted from next month's bill (`Less Advance Credit`), or mark it as change returned.
- Rejects zero/negative payments in both UI and Firestore Security Rules.

---

## 10. Reports & Super Admin (`/reports`, `/admin`)

- **Reports (`/reports`):** Date-range filtered Milk Type collection, Customer-wise consumption, Daily collection, Billed/Collected/Unpaid totals, and CSV exports.
- **Platform Super Admin (`/admin`):** Total/Active/Suspended vendors, customer/bill counts, vendor search, vendor suspension/activation, platform audit logs, and platform settings.
