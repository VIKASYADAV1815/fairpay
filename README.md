# Fairpay

Shared expenses for trips, flats and teams. Add what you spent, see who owes whom,
and settle on WhatsApp with pay links (UPI, PayPal, Venmo and more).
Fairpay never holds money: payments go straight from friend to friend.

## Features

- Groups with invite link, code or QR; no sign-up needed to start (guest account)
- Equal or custom splits, 40+ currencies with saved exchange rates
- Works offline; changes sync through Supabase when you are back online
- "I paid" → payer confirms; whole-balance Settle up
- Push notifications, PDF trip report, optional AI receipt scan

## Run it

```bash
npm install
npx expo start
```

Copy `.env.example` to `.env` and fill in your Supabase keys.
Push notifications and store purchases need a development or EAS build, not Expo Go.

## Check it

```bash
npx tsc --noEmit
npx expo lint
```

`supabase/tests/` holds a database end-to-end test (`shim.sql`, then the migrations
in order, then `manali_test.sql`) for a scratch Postgres database, never production.

## Ship it

Follow [LAUNCH.md](./LAUNCH.md).

## Layout

- `src/app/` screens (Expo Router)
- `src/components/`, `src/lib/`, `src/store/` UI, logic, state
- `supabase/` database migrations, tests and the `scan-receipt` function
- `web/` static invite / pay pages

Private project. All rights reserved.
