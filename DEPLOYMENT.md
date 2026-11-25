# iTask – To-do List Software: Deployment & Configuration Guide

## 1. Firebase Configuration & Security Rules

- **Provisioned Project ID**: `gen-lang-client-0663669169`
- **Firestore Database ID**: `ai-studio-70ea2851-36e8-4b2a-9788-49957a34380e`
- **Client Config**: Stored in `firebase-applet-config.json` (public web config only; no server private keys).
- **Authentication Providers**:
  - **Google Sign-In**: Enabled automatically via Firebase provisioning.
  - **Email & Password Sign-In** (optional): Enable in Firebase Console → *Authentication* → *Sign-in method* → *Email/Password*.
- **Firestore Security Rules**:
  - Defined in `firestore.rules` (audited with `@firebase/eslint-plugin-security-rules` and verified by `firestore.rules.test.ts`).
  - Enforces workspace-level membership isolation (`/workspaces/{workspaceId}/members/{uid}`), strict PII separation (`/users/{uid}/private/profile`), verified email requirement, bounded arrays/strings, server-enforced timestamps (`request.time`), and append-only task activity logs.
  - Re-deploy rules anytime via Firebase CLI: `firebase deploy --only firestore:rules`.

## 2. Environment Variables (Server-Side Only)

Configure these variables in your Cloud Run / hosting Secrets panel (see `.env.example`):

- `APP_URL`: Public HTTPS URL of your deployed iTask instance.
- `VAPID_PUBLIC_KEY`: Base64 URL-safe VAPID public key for Web Push.
- `VAPID_PRIVATE_KEY`: Base64 URL-safe VAPID private key (kept strictly server-side).
- `VAPID_SUBJECT`: Contact URI (e.g., `mailto:notifications@yourdomain.com`).

Generate a permanent production VAPID keypair once using:

```bash
npx web-push generate-vapid-keys
```

## 3. Push Notification & Reminder Processing Setup

1. Open **Reminders** in iTask and click **Enable Push Notifications**.
2. Grant browser / OS notification permission.
3. The PWA Service Worker (`src/sw.ts`) registers with `PushManager` using the server's public VAPID key and stores the subscription via `POST /api/push/subscribe`.
4. Scheduled and recurring task reminders sync to `POST /api/reminders/schedule` with a unique `dedupeKey` to prevent duplicate delivery.
5. Clicking notification actions (**Mark Completed**, **Snooze 10m**, **Snooze 1h**, **Open Task**) invokes `/api/push/action` and synchronizes task state when the app opens or is running in the background.

## 4. Production Build & Cloud Run Deployment

```bash
npm install
npm run build
NODE_ENV=production npm start
```

- Always serve iTask over **HTTPS** in production so Service Workers, Web Push, and standalone PWA installation work across Android Chrome, desktop Chrome/Edge, and iOS Safari.
