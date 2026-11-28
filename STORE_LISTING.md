# Fairpay — Play Store listing draft

Check every answer against the build you actually upload.

## Listing text

**App name** (max 30): `Fairpay: Split Trip Expenses`

**Short description** (max 80):
`Split trip & flat expenses, see who owes whom, settle on WhatsApp with UPI.`

**Full description**:

```
Going on a trip with friends? Sharing a flat? Fairpay keeps the money clear.

• Create a group and invite friends with a link, code or QR
• No sign-up needed to start
• Add expenses with equal or custom splits
• 40+ currencies, with the exchange rate saved on each bill
• Works offline and syncs when you are back online
• See who owes whom, with as few payments as possible
• Send a WhatsApp message with a UPI, PayPal or Venmo pay link
• "I paid" and confirm, so both sides agree
• Reminders and push notifications
• Export a PDF trip report

Fairpay never holds your money. Payments go straight from friend to friend
in the payment app you already use.
```

Do not mention receipt scanning unless `EXPO_PUBLIC_AI_SCAN=1` is in the build.

**Category:** Finance · **Ads:** No

## Graphics

- App icon 512×512 (from `assets/icon.png`)
- Feature graphic 1024×500
- At least 2 phone screenshots; suggested: group screen, add expense, Settle up, join screen

## Data safety (draft)

| Data | Collected | Why | Optional |
|---|---|---|---|
| Name | Yes | shown to group members | Yes |
| Email address | Yes, if the user signs up | account | Yes |
| Phone number | Only if the user types one | contact / account | Yes |
| Payment handle (UPI ID etc.) | Yes, if added | pay links for group members | Yes |
| Expenses and group data | Yes | core feature | No |
| Device push token | Yes, if notifications allowed | notifications | Yes |
| Photos | Only with receipt scan on: sent to an AI service | read the bill | Yes |

- Encrypted in transit: Yes (HTTPS)
- Sold to third parties: No
- Account deletion in app: Settings → Delete account
- Account deletion URL: `<web base>/privacy.html` (it must explain how to ask for deletion)

Receipt photos attached to an expense stay on the phone; a PDF export embeds
them in the file the user chooses to share.

## Other Play Console items

- Privacy policy URL: `<web base>/privacy.html`
- Content rating questionnaire, target audience (18+ is simplest for a finance app)
- App access: no login needed to test (guest account)
- Financial features declaration: Fairpay does not move, hold or lend money
- New personal developer accounts may have to run a closed test before production.
  Check the current rule in Play Console and plan time for it.
