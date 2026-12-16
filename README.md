# smsledger

[![CI](https://github.com/safwanpp/smsledger/actions/workflows/ci.yml/badge.svg)](https://github.com/safwanpp/smsledger/actions/workflows/ci.yml)

Turn Indian bank, UPI and card SMS into clean, structured transactions. **Offline. No cloud. No tracking.**

```ts
import { parseSms } from 'smsledger';

parseSms(
  'Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 15/12/26\nRef 600000000001',
  { sender: 'AX-HDFCBK' }
);
// {
//   ok: true,
//   transaction: {
//     amount: 250, currency: 'INR', type: 'debit', channel: 'upi',
//     bank: 'HDFC Bank', accountLast4: '1234',
//     counterparty: 'SWIGGY', merchant: 'Swiggy', category: 'food',
//     date: '2026-12-15', refNo: '600000000001', source: 'hdfc/upi-debit'
//   }
// }
```

## CLI

From a clone of this repo:

```
npm run --silent cli -- parse "<sms text>" --sender AX-HDFCBK
npm run --silent cli -- parse-file messages.txt
```

`parse` prints one JSON result. `parse-file` expects messages separated by blank lines and prints a JSON array, one result per message, in order. `--sender` is optional and, for `parse-file`, applies to every message.

When something does not parse:

- `parse-file messages.txt --unparsed` prints only the messages that did not parse, with their text and reason.
- `--debug` shows on stderr which patterns were tried, how far the closest ones got, and what they expected next.

Both print message text. Remove personal data before pasting that output into an issue.

Exit codes: `0` success, `1` `parse` found no transaction, `2` usage or file error. `parse-file` exits `0` even if some messages did not parse; check each result's `ok`.

## Why

Every expense tracker in India re-invents SMS parsing, privately and badly. This is one shared, open, well-tested parser, where adding a bank means adding a YAML file.

## Status

Early, and not on npm yet; clone the repo to try it. Supported banks:

- **State Bank of India** (accounts, debit cards) and **SBI Card**
- **ICICI Bank**
- **Federal Bank**
- **HDFC Bank**: illustrative only, not yet checked against real messages

Covers UPI, debit card, credit card, ATM, NEFT, IMPS, refunds and credit card bill payments. Declined and upcoming payments are never reported as transactions.

A card bill payment and the bank debit that paid it are two SMS, so both are returned. See [avoiding double counting](docs/SCHEMA.md#avoiding-double-counting).

## Add a merchant

Add one line to [templates/merchants.yaml](templates/merchants.yaml). No code changes needed. Merchants that are not listed keep their cleaned-up name and get no `category`.

## Add your bank

Follow [Add your bank in 10 minutes](docs/ADD-YOUR-BANK.md): one YAML file, one JSON file, no TypeScript. Or [request a bank](https://github.com/safwanpp/smsledger/issues/new?template=bank-not-supported.yml) and share anonymized samples.

**Never submit real SMS.** Anonymize names, account digits, ref numbers and amounts.

## Develop

```
npm install
npm test
```

## License

MIT
