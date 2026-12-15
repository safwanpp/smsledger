# Output schema

`parseSms(text, { sender? })` returns either:

```json
{ "ok": true, "transaction": { ... } }
{ "ok": false, "reason": "no_sender_match" | "no_pattern_match" }
```

## ParsedTransaction

| Field | Type | Notes |
|---|---|---|
| `amount` | number | Rupees, 2-decimal precision. Always positive; direction is in `type`. |
| `currency` | `"INR"` | Always INR for now. |
| `type` | `"debit"` \| `"credit"` | Money out / money in. |
| `channel` | `upi` \| `card` \| `neft` \| `imps` \| `rtgs` \| `atm` \| `cheque` \| `other` | |
| `bank` | string | Display name, e.g. "HDFC Bank". |
| `accountLast4` | string? | Last 4 digits of account or card. Shorter if the SMS shows fewer (ICICI shows 3). |
| `counterparty` | string? | Raw string from the SMS (merchant, VPA, person). |
| `merchant` | string? | Known merchant name, or a cleaned-up `counterparty`. |
| `category` | string? | Only for merchants listed in `templates/merchants.yaml`, e.g. `food`. Never guessed. |
| `date` | string? | ISO `YYYY-MM-DD`. Omitted if the SMS has no parseable date. |
| `refNo` | string? | UPI ref / UTR / RRN. |
| `balance` | number? | Balance after transaction, if present. |
| `source` | string | `<template-id>/<pattern-id>`, for debugging. |

## Rules

- Never emit a transaction without `amount`, `type` and `channel`.
- OTPs, promos, balance enquiries and mandate reminders must return `ok: false`.
- Unknown fields are omitted, never `null` or empty strings.
- Future (planned): `time`, `isRefund`, `cardNetwork`.

## Avoiding double counting

Some real events produce two SMS, and both are returned. When adding up spending or income, use `source` to leave one out:

- `*/card-bill-payment` and `*/card-bill-payment-dashed`: money received **by the credit card**. The paying bank account usually reports a matching debit. This is not income.
- `icici/card-dues-debit`: card dues taken from a bank account. The card spends were already reported.
- `icici/debit-card-mandate`: a standing instruction on a debit card. ICICI appears to also send an account debit SMS for it.
- `federal/mandate-executed`: a UPI mandate (autopay) that ran. A separate UPI debit SMS may exist for it; compare `refNo`.
