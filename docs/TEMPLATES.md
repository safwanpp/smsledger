# Writing a bank template

New here? Start with [Add your bank in 10 minutes](ADD-YOUR-BANK.md). This page is the full reference.

A template is one YAML file in `templates/`. No code changes needed.

```yaml
id: hdfc                 # short unique id, lowercase
bank: HDFC Bank          # display name
senders:                 # regexes for the sender header, without AX- prefix or -S suffix
  - 'HDFCBK'
patterns:
  - id: upi-debit        # unique within the template
    type: debit          # debit | credit
    channel: upi         # upi | card | neft | imps | rtgs | atm | cheque | other
    date_format: 'dd/MM/yy'
    regex: 'Sent Rs\.?\s?(?<amount>[\d,]+(?:\.\d{1,2})?) From ... On (?<date>\d{2}/\d{2}/\d{2}) Ref (?<ref>\d+)'
```

## Regex rules

- The SMS is **normalized first**: all whitespace (newlines, tabs, repeated spaces) is collapsed to a single space. Write patterns against single-spaced text.
- Matching is case-insensitive.
- Patterns are anchored to the **start** of the message, so include any opening words ("Dear Customer, ...").
- Senders must match the whole ID. The engine allows the operator prefix (`AX-`) and category suffix (`-S`) for you.
- If "declined", "failed" or "unsuccessful" appears **after** the text your pattern matched, the message does not parse. A payee name may contain those words (`FAILED STORES`), but not end with one or read like a status (`ZOMATO was declined`); those fail to parse.
- Write `counterparty` as a greedy `.+`, never a lazy `.+?`. If a payee name imitates the fields after it, greedy matching picks the last, real ones. `tests/spoofing.test.ts` checks this for every sample.
- Use **named groups**. Recognized names:

| Group | Required | Meaning |
|---|---|---|
| `amount` | yes | Digits with optional commas / decimals. No currency symbol. |
| `account` | no | Last 4+ digits (last 4 are kept). |
| `counterparty` | no | Merchant, VPA or person. Use a greedy `.+` anchored by the next literal words. |
| `date` | no | Parsed using `date_format`. |
| `ref` | no | UPI ref / UTR / RRN. |
| `balance` | no | Balance after transaction. |

- Anchor on distinctive literal words so promo / OTP messages can't match.
- Prefer several narrow patterns over one clever one.
- Order matters: the first matching pattern wins.

## When a pattern does not match

Run the message with `--debug`. It shows the closest patterns, the text they matched, and the part of the regex where matching stopped:

```
npm run --silent cli -- parse "<sms text>" --sender AX-HDFCBK --debug
```

## Date tokens

`dd`, `MM`, `MMM` (Jan, Feb...), `yy` (20xx), `yyyy`, plus any separators. Examples: `dd/MM/yy`, `dd-MM-yyyy`, `dd-MMM-yy`.

## Checklist for a new bank PR

1. Add `templates/<bank>.yaml`.
2. Add `corpus/<bank>.json` with **at least 2 samples per pattern** and **1 OTP/promo that must NOT parse**.
3. **Anonymize** every sample: fake names, fake last-4, fake ref numbers, rounded amounts. Never paste real personal data.
4. `npm run lint:templates` and `npm test` pass.
