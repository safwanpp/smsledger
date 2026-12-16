import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Parser, loadTemplates } from '../src/index.js';
import { normalize } from '../src/parser.js';

// A payee chooses their own name. For every corpus sample, put a fake copy of the text that
// follows the name (with different numbers) inside the name, and check that no other field changes.

const corpusDir = join(__dirname, '..', 'corpus');
const templates = loadTemplates();
const parser = new Parser(templates);

const DIGITS: Record<string, string> = { '1': '0', '4': '3', '6': '7' };
const alterNumbers = (s: string) => s.replace(/[146]/g, (d) => DIGITS[d]);

function patternFor(source: string): RegExp {
  const [templateId, patternId] = source.split('/');
  return templates
    .find((t) => t.def.id === templateId)!
    .patterns.find((p) => p.def.id === patternId)!.re;
}

function withoutName(transaction: object) {
  const { counterparty, merchant, category, ...rest } = transaction as Record<string, unknown>;
  return rest;
}

describe('a payee name cannot override other fields', () => {
  for (const file of readdirSync(corpusDir).filter((f) => f.endsWith('.json'))) {
    const cases = JSON.parse(readFileSync(join(corpusDir, file), 'utf8')) as any[];
    cases.forEach((c, i) => {
      const original = parser.parse(c.text, { sender: c.sender });
      if (!original.ok || !original.transaction.counterparty) return;

      it(`${file} ${i}: ${original.transaction.source}`, () => {
        const sms = normalize(c.text);
        const match = sms.match(patternFor(original.transaction.source))!;
        const nameEnd =
          sms.indexOf(match.groups!.counterparty) + match.groups!.counterparty.length;
        const suffix = sms.slice(nameEnd, match[0].length);
        const spoofed = sms.slice(0, nameEnd) + alterNumbers(suffix) + sms.slice(nameEnd);

        const result = parser.parse(spoofed, { sender: c.sender });
        // Refusing to parse is safe; returning the fake values is not.
        if (result.ok) {
          expect(withoutName(result.transaction)).toEqual(withoutName(original.transaction));
        }
      });
    });
  }
});
