# CLAUDE.md

Guidance for Claude Code when working in this repo.

## What this is

`smsledger` (working name) is an open-source, **offline, dependency-light TypeScript library + CLI** that turns Indian bank / UPI / card SMS into structured transactions.

- Input: SMS text (+ optional sender ID like `AX-HDFCBK`)
- Output: `ParsedTransaction` (see `docs/SCHEMA.md`)
- No network calls. No telemetry. No cloud. Ever. Privacy is the product.

## Principles

1. **Templates are data, not code.** Each bank is a YAML file in `templates/`. Adding a bank must never require touching `src/`. See `docs/TEMPLATES.md`.
2. **The corpus is the quality gate.** Every template pattern needs at least 2 sample messages in `corpus/<bank>.json` with expected output. `npm test` runs all of them.
3. **Never commit real SMS.** All corpus messages must be anonymized or synthetic (fake names, fake last-4, fake ref numbers, rounded amounts). Reject PRs that contain real personal data.
4. **Fail loudly, not wrongly.** If nothing matches, return `{ ok: false }` with a reason. Never guess an amount or direction.
5. **Ignore non-transaction SMS** (OTPs, promos, balance-only alerts, mandate reminders): return `ok: false, reason: "no_pattern_match"`; never an OTP-derived transaction.
6. Runtime deps stay minimal (currently only `yaml`). Ask before adding any.

## Stack

TypeScript (strict), Node 20+, ESM, Vitest, `yaml`. No framework.

## Commands

```
npm install
npm test          # runs engine + corpus tests
npm run lint:templates   # checks templates, merchants and corpus
npm run build     # tsc -> dist/
npm run cli -- parse "<sms text>" --sender AX-HDFCBK
```

## Layout

```
src/types.ts       public types
src/parser.ts      matches, extracts, normalizes (no file access, runs in the browser)
src/engine.ts      loads templates and merchants from disk
src/merchant.ts    counterparty -> merchant name + category
src/index.ts       public API
src/cli.ts         CLI (parse, parse-file, --unparsed, --debug)
templates/*.yaml   one file per bank, plus merchants.yaml
corpus/*.json      anonymized samples + expected output
tests/             vitest
tools/             template linter (not published)
playground/        web page, built by `npm run playground` (not published)
docs/              SCHEMA.md, TEMPLATES.md, ADD-YOUR-BANK.md
```

## Roadmap (work through in order)

- [x] 1. Run `npm install && npm test`; confirm the scaffold passes.
- [x] 2. Build `src/cli.ts`: `parse <text>`, `parse-file <file>` (one SMS per blank-line-separated block), JSON output.
- [ ] 3. Add templates for SBI, ICICI, Axis, Kotak (debit, credit, UPI, card). Done: SBI, SBI Card, ICICI, Federal. Open: Axis, Kotak, HDFC verification. Ask the maintainer for anonymized real samples, since the HDFC samples here are illustrative and must be verified against real formats.
- [x] 4. Expand `merchant.ts`: strip VPA handles, map known merchants (Swiggy, Zomato, Amazon, etc.) via `templates/merchants.yaml`, add `category`.
- [x] 5. Add `unparsed` handling + a `--debug` flag showing which patterns were tried.
- [x] 6. Template linter: `npm run lint:templates` validates YAML schema, named groups, and that each pattern has corpus coverage.
- [x] 7. Web playground (`playground/`, static page, bundles engine, runs fully in browser).
- [x] 8. Docs: contributor guide "add your bank in 10 minutes", GitHub issue template for "bank not supported".
- [x] 9. Publish to npm (`smsledger`, 0.1.0 released 2026-12-16); GitHub Actions CI in `.github/workflows/ci.yml`.

## Conventions

- Small, focused commits. Conventional commit messages (`feat:`, `fix:`, `docs:`, `test:`).
- Every new template/pattern ships with corpus entries in the same PR.
- Money is stored as a JS `number` in rupees with 2-decimal precision at parse time; do not do float arithmetic on it in the library.
- Dates are ISO `YYYY-MM-DD`. Two-digit years are 20xx.
