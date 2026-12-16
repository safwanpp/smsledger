# smsledger

[![CI](https://github.com/safwanpp/smsledger/actions/workflows/ci.yml/badge.svg)](https://github.com/safwanpp/smsledger/actions/workflows/ci.yml)

Turn Indian bank, UPI and card SMS into clean, structured transactions. **Offline. No cloud. No tracking.**

```sh
npm install smsledger
```

```ts
import { parseSms } from 'smsledger';

parseSms(
  'ICICI Bank Acct XX123 debited for Rs 250.00 on 15-Dec-26; SWIGGY credited. UPI:600000000001.',
  { sender: 'AX-ICICIT-S' }
);
// {
//   ok: true,
//   transaction: {
//     amount: 250, currency: 'INR', type: 'debit', channel: 'upi',
//     bank: 'ICICI Bank', source: 'icici/upi-debit', accountLast4: '123',
//     counterparty: 'SWIGGY', merchant: 'Swiggy', category: 'food',
//     date: '2026-12-15', refNo: '600000000001'
//   }
// }
```

The sender ID is optional but recommended. Messages that are not completed transactions return `{ ok: false, reason }`.

## Playground

Try it at **https://safwanpp.github.io/smsledger/**. Paste a message and see the result in your browser. The page is one file that cannot make network requests. To build it yourself:

```sh
npm run playground   # then open playground/dist/index.html
```

## CLI

```sh
npx smsledger parse "<sms text>" --sender AX-ICICIT
npx smsledger parse-file messages.txt
```

From a clone of this repo, use `npm run --silent cli --` instead of `npx smsledger`.

`parse` prints one JSON result. `parse-file` expects messages separated by blank lines and prints a JSON array, one result per message, in order. `--sender` is optional and, for `parse-file`, applies to every message.

When something does not parse:

- `parse-file messages.txt --unparsed` prints only the messages that did not parse, with their text and reason.
- `--debug` shows on stderr which patterns were tried, how far the closest ones got, and what they expected next.

Both print message text. Remove personal data before pasting that output into an issue.

Exit codes: `0` success, `1` `parse` found no transaction, `2` usage or file error. `parse-file` exits `0` even if some messages did not parse; check each result's `ok`.

## Why

Every expense tracker in India re-invents SMS parsing, privately and badly. This is one shared, open, well-tested parser, where adding a bank means adding a YAML file.

## Status

Early: the output format may still change before 1.0. Supported banks:

- **State Bank of India** (accounts, debit cards) and **SBI Card**
- **ICICI Bank**
- **Federal Bank**
- **HDFC Bank**: in this repo only, not in the npm package, because it has not been checked against real messages yet

Covers UPI, debit card, credit card, ATM, NEFT, IMPS, refunds and credit card bill payments. Declined and upcoming payments are never reported as transactions.

A card bill payment and the bank debit that paid it are two SMS, so both are returned. See [avoiding double counting](https://github.com/safwanpp/smsledger/blob/master/docs/SCHEMA.md#avoiding-double-counting).

## Add a merchant

Add one line to [templates/merchants.yaml](https://github.com/safwanpp/smsledger/blob/master/templates/merchants.yaml). No code changes needed. Merchants that are not listed keep their cleaned-up name and get no `category`.

## Add your bank

Follow [Add your bank in 10 minutes](https://github.com/safwanpp/smsledger/blob/master/docs/ADD-YOUR-BANK.md): one YAML file, one JSON file, no TypeScript. Or [request a bank](https://github.com/safwanpp/smsledger/issues/new?template=bank-not-supported.yml) and share anonymized samples.

**Never submit real SMS.** Anonymize names, account digits, ref numbers and amounts.

## Develop

```
npm install
npm test
```

## License

MIT
