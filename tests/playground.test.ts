import { describe, it, expect, beforeAll } from 'vitest';
import { createHash } from 'node:crypto';
import { buildPage } from '../playground/build.js';
import { markUp } from '../playground/mark-up.js';
import { loadTemplates } from '../src/index.js';

describe('markUp', () => {
  const templates = loadTemplates();
  const text =
    '  Rs.320.00 spent on your SBI Credit\nCard ending 1234 at  SWIGGY \t on 15/12/26. Thanks\n';
  const segments = markUp(text, 'sbi-card/card-debit', templates);

  it('marks each field where it appears, despite extra whitespace', () => {
    expect(segments.filter((s) => s.field).map((s) => [s.field, s.text])).toEqual([
      ['amount', '320.00'],
      ['account', '1234'],
      ['counterparty', 'SWIGGY'],
      ['date', '15/12/26'],
    ]);
  });
  it('keeps the message exactly as typed, so highlights line up', () => {
    expect(segments.map((s) => s.text).join('')).toBe(text);
  });
  it('marks nothing without a matching pattern', () => {
    expect(markUp('hello', 'sbi-card/card-debit', templates)).toEqual([{ text: 'hello' }]);
  });
});

describe('built page', () => {
  let html: string;
  beforeAll(async () => {
    html = await buildPage();
  });

  it('blocks all network requests', () => {
    const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)![1];
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toMatch(/https?:|\*|unsafe|'self'|connect-src/);
  });
  it('allows exactly the script and style it contains', () => {
    for (const tag of ['script', 'style']) {
      const content = html.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))![1];
      const hash = createHash('sha256').update(content).digest('base64');
      expect(html).toContain(`${tag}-src 'sha256-${hash}'`);
    }
  });
  it('loads nothing from other files', () => {
    expect(html).not.toMatch(/\ssrc=|@import|url\((?!data:)/);
  });
  it('leaves out banks that are not verified', () => {
    expect(html).toContain('ICICI Bank');
    expect(html).not.toContain('HDFC');
  });
});
