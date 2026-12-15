import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Parser, parseDate, parseAmount } from '../src/index.js';

const corpusDir = join(__dirname, '..', 'corpus');
const parser = new Parser();

describe('corpus', () => {
  for (const file of readdirSync(corpusDir).filter((f) => f.endsWith('.json'))) {
    const cases = JSON.parse(readFileSync(join(corpusDir, file), 'utf8')) as any[];
    describe(file, () => {
      cases.forEach((c, i) => {
        it(`${i}: ${c.note}`, () => {
          const res = parser.parse(c.text, { sender: c.sender });
          const { ok, ...rest } = c.expected;
          expect(res.ok).toBe(ok);
          if (res.ok) expect(res.transaction).toMatchObject(rest);
          else expect(res.reason).toBe(rest.reason);
        });
      });
    });
  }
});

describe('helpers', () => {
  it('parseAmount handles commas and decimals', () => {
    expect(parseAmount('12,500.50')).toBe(12500.5);
    expect(parseAmount('250')).toBe(250);
  });
  it('parseDate handles formats', () => {
    expect(parseDate('15/12/26', 'dd/MM/yy')).toBe('2026-12-15');
    expect(parseDate('10-12-2026', 'dd-MM-yyyy')).toBe('2026-12-10');
    expect(parseDate('05-Jan-27', 'dd-MMM-yy')).toBe('2027-01-05');
    expect(parseDate('garbage', 'dd/MM/yy')).toBeUndefined();
  });
  it('parseDate rejects impossible calendar dates', () => {
    expect(parseDate('45/12/26')).toBeUndefined();
    expect(parseDate('15/19/26')).toBeUndefined();
    expect(parseDate('00/12/26')).toBeUndefined();
    expect(parseDate('29/02/27')).toBeUndefined();
  });
  it('parseDate accepts a leap day', () => {
    expect(parseDate('29/02/28')).toBe('2028-02-29');
  });
  it('empty sender matches no template instead of trying all of them', () => {
    const r = parser.parse('Sent Rs.1', { sender: '' });
    expect(r).toEqual({ ok: false, reason: 'no_sender_match' });
  });
  it('unknown sender returns no_sender_match', () => {
    const r = parser.parse('Sent Rs.1', { sender: 'XX-NOBANK' });
    expect(r).toEqual({ ok: false, reason: 'no_sender_match' });
  });
});
