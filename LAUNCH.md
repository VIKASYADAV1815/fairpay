# Fairpay — Launch checklist (v2)

## A. Supabase (one time, ~20 min)
1. supabase.com → New project. Copy **Project URL** + **anon key** → `.env` (copy `.env.example`).
2. SQL Editor → paste `supabase/migrations/20261128000000_fairpay_v2.sql` → Run.
   (Old v1 tables are renamed `*_v1` and locked; nothing is deleted.)
   Then run, in order: `20261128010000_finish_trip.sql` and `20261128020000_hardening.sql`.
   Then `20261128030000_settle_confirm.sql`. Easiest: paste `supabase/setup_all.sql`, which is
   all four in order. The security files are **required**: without them a group member can change
   a friend's UPI ID or mark their own debt as paid.
   If you ever re-run an earlier file, run the later ones again too.
3. Authentication → Providers: enable **Anonymous sign-ins** (guest accounts) + **Email** (OTP).
   Email template: use `{{ .Token }}` so users get a code.
   Set "Email OTP Length" to 8 (or set `EXPO_PUBLIC_OTP_LENGTH` in `.env` to your value).
   Also enable email change confirmation (used for guest → saved account).
4. (Optional) Google OAuth provider.
5. Database → Extensions: make sure **pg_net** is on (push notifications use it).
6. Receipt scan (optional, needs the hardening SQL for its daily limits): `supabase functions deploy scan-receipt` and
   `supabase secrets set GEMINI_API_KEY=...`, then set `EXPO_PUBLIC_AI_SCAN=1`.

## B. Web pages (invite / pay links)
1. GitHub → repo Settings → Pages → Source: **GitHub Actions**. Then Actions → "Web pages" →
   Run workflow (`.github/workflows/pages.yml` publishes the `web/` folder).
2. Put `https://<github-user>.github.io/fairpay` in `.env` as `EXPO_PUBLIC_WEB_BASE`.
3. Use `<that url>/privacy.html` as Play Store privacy policy URL.

## C. Push notifications
1. `npx eas-cli login` → `npx eas-cli init` (writes `extra.eas.projectId` into app.json).
2. Firebase → create project → add Android app `com.fairpay.app` → download `google-services.json`
   → put in repo root and add `"googleServicesFile": "./google-services.json"` under `android` in app.json.
3. `npx eas-cli credentials` → Android → upload FCM V1 service-account key.

## D. Build & test
1. `npx expo start` → quick check on a phone (Expo Go does NOT support push; use a dev/preview build).
2. `npx eas-cli build -p android --profile preview` → install the APK on 3 phones.
3. Run the **Manali test** below.
4. `npx eas-cli build -p android --profile production` → `.aab` → Play Console (internal testing first).

## E. Manali test (3 phones: Vikas, Virat, Karan)
1. Vikas: open app → create trip "Manali" (currency INR) → Share invite link.
2. Virat + Karan: open link → pick "which one is you?" (or join as new) → both now see the trip.
3. Vikas: add "Hotel ₹6000", paid by Vikas, split 3 ways.
   ✅ Virat & Karan phones get push: "Vikas paid ₹6,000.00 for Hotel. Your share: ₹2,000.00"; trip updates live.
4. Virat: add "Taxi ₹1500" paid by Virat → Vikas + Karan get push.
5. Karan: Settle → "I paid" → Vikas gets push → Vikas confirms → status = paid on all phones.
6. Airplane-mode test: Karan adds 10+ expenses offline, closes and reopens the app a few times
   → reconnect → all of them sync, no duplicates.
7. Vikas: "Remind unpaid" → Karan gets push.
8. Karan taps "I paid" on Settle up → Vikas gets a push and taps "Received" → balances update
   and those shares show "Paid via Settle up".
9. A new guest taps Sign up → gets the code screen → verifies → groups are still there.
10. Tap an invite link with the app closed, then with it open → the Join screen appears both times.
11. Settings → Delete account on a test user → groups stay for others.

## F. Play Store
- Listing text and a data safety draft: [STORE_LISTING.md](./STORE_LISTING.md).
- Play Console developer account (one-time US$25).
- Data safety form: collects email/phone (optional), user content (expenses), device push token; account deletion in app.
- Screenshots (phone), icon 512×512, feature graphic 1024×500, short + long description.

## G. After launch
- Free launch, no ads. Measure: weekly active groups, expenses per group, % groups with 3+ members.
- Add paywall only if repeat usage is proven (`PAYWALL_ENABLED` in `src/store/pro.ts`).
