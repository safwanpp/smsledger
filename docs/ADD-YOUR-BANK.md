# Add your bank in 10 minutes

You need Node 20 or newer, and two SMS of the same kind from your bank. You will write one YAML file and one JSON file. No TypeScript.

This guide adds a made-up "Demo Bank". Replace `demo` with your bank.

> **Never commit a real SMS.** This repo is public and its history is permanent. Change the personal details *before* you paste a message anywhere.

## 1. Set up

Fork the repo on GitHub, clone your fork, then:

```sh
npm install
npm test
```

## 2. Anonymize two messages

Keep the wording, capitals, punctuation, spacing and date format **exactly** as they are. Change only:

| Replace | With |
|---|---|
| Names, shops, UPI IDs | `TEST SHOP`, `RAVI KUMAR`, `test.user@ybl` |
| Account and card digits | `1234`, `5678` (same number of digits) |
| Reference numbers | `600000000001` (same length, at least five zeros in a row) |
| Amounts and balances | Round figures in the same style, such as `1,500.00` |
| Links | `https://example.com/x` |

Also note the sender ID shown on your phone, such as `AX-DEMOBK-S`. The part you need is `DEMOBK`.

## 3. Add the samples

Create `corpus/demo.json`. Every pattern needs two samples, and every bank needs at least one message that must **not** parse, such as an OTP.

```json
[
  {
    "note": "anonymized: UPI debit",
    "sender": "AX-DEMOBK-S",
    "text": "Rs.250.00 paid from Demo Bank A/c XX1234 to TEST SHOP on 15-12-26. UPI Ref 600000000001. Bal Rs.1,000.00",
    "expected": {
      "ok": true,
      "source": "demo/upi-debit",
      "amount": 250,
      "type": "debit",
      "channel": "upi",
      "accountLast4": "1234",
      "counterparty": "TEST SHOP",
      "date": "2026-12-15",
      "refNo": "600000000001",
      "balance": 1000
    }
  },
  {
    "note": "anonymized: UPI debit, second sample",
    "sender": "VM-DEMOBK",
    "text": "Rs.1,499.50 paid from Demo Bank A/c XX5678 to RAVI KUMAR on 03-01-27. UPI Ref 600000000002. Bal Rs.75.00",
    "expected": {
      "ok": true,
      "source": "demo/upi-debit",
      "amount": 1499.5,
      "accountLast4": "5678",
      "counterparty": "RAVI KUMAR",
      "date": "2027-01-03",
      "refNo": "600000000002",
      "balance": 75
    }
  },
  {
    "note": "must NOT parse: OTP",
    "sender": "AX-DEMOBK-S",
    "text": "123456 is the OTP for your payment of Rs.500.00 to TEST SHOP. Do not share it with anyone.",
    "expected": { "ok": false, "reason": "no_pattern_match" }
  }
]
```

## 4. Write the template

Create `templates/demo.yaml`. Copy the message into `regex`, then replace each changing part with a named group:

```yaml
id: demo
bank: Demo Bank
senders:
  - 'DEMOBK'
patterns:
  - id: upi-debit
    type: debit
    channel: upi
    date_format: 'dd-MM-yy'
    regex: 'Rs\.(?<amount>[\d,]+(?:\.\d{1,2})?) paid from Demo Bank A/c XX(?<account>\d{4}) to (?<counterparty>.+) on (?<date>\d{2}-\d{2}-\d{2})\. UPI Ref (?<ref>\d+)\. Bal Rs\.(?<balance>[\d,]+(?:\.\d{1,2})?)'
```

These pieces cover most messages:

| For | Use |
|---|---|
| Amount | `(?<amount>[\d,]+(?:\.\d{1,2})?)` |
| Last 4 digits | `(?<account>\d{4})` |
| Name or UPI ID | `(?<counterparty>.+)` |
| Date like `15-12-26` | `(?<date>\d{2}-\d{2}-\d{2})` with `date_format: 'dd-MM-yy'` |
| Date like `15Dec26` | `(?<date>\d{2}[A-Za-z]{3}\d{2})` with `date_format: 'ddMMMyy'` |
| Reference number | `(?<ref>\d+)` |
| Balance | `(?<balance>[\d,]+(?:\.\d{1,2})?)` |

Put a backslash before `.` `(` `)` `*` `+` and `?` when they are part of the message. Line breaks and repeated spaces in an SMS count as one space. All the rules are in [TEMPLATES.md](TEMPLATES.md).

## 5. Check it

```sh
npm run lint:templates
npm test
```

If a message does not parse, `--debug` shows how far your pattern got and what it expected next:

```sh
npm run --silent cli -- parse "<your anonymized sms>" --sender AX-DEMOBK --debug
```

## 6. Open a pull request

Read your samples once more for real names, numbers and links, add the bank to the list in `README.md`, then open the PR. The same checks run automatically.

One message type is a useful PR on its own. You can add more later.
