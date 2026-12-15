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
| `accountLast4` | string? | Last 4 digits of account or card. |
| `counterparty` | string? | Raw string from the SMS (merchant, VPA, person). |
| `merchant` | string? | Cleaned name derived from `counterparty`. |
| `date` | string? | ISO `YYYY-MM-DD`. Omitted if the SMS has no parseable date. |
| `refNo` | string? | UPI ref / UTR / RRN. |
| `balance` | number? | Balance after transaction, if present. |
| `source` | string | `<template-id>/<pattern-id>`, for debugging. |

## Rules

- Never emit a transaction without `amount`, `type` and `channel`.
- OTPs, promos, balance enquiries and mandate reminders must return `ok: false`.
- Unknown fields are omitted, never `null` or empty strings.
- Future (planned): `category`, `time`, `isRefund`, `cardNetwork`.
