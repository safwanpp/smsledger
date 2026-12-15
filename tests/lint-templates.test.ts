import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lint } from '../tools/lint-templates.js';

const GOOD_PATTERN = `
  - id: spent
    type: debit
    channel: card
    date_format: 'dd/MM/yy'
    regex: 'Spent Rs (?<amount>\\d+) at (?<counterparty>.+) on (?<date>\\d{2}/\\d{2}/\\d{2})'`;
const template = (patterns = GOOD_PATTERN, id = 'test', sender = 'TESTBK') =>
  `id: ${id}\nbank: Test Bank\nsenders:\n  - '${sender}'\npatterns:${patterns}\n`;
const sample = (text: string, source?: string) => ({
  note: 'x',
  sender: 'AX-TESTBK',
  text,
  expected: source
    ? { ok: true, source, date: '2026-12-15' }
    : { ok: false, reason: 'no_pattern_match' },
});
const GOOD_CORPUS = [
  sample('Spent Rs 5 at A on 15/12/26', 'test/spent'),
  sample('Spent Rs 6 at B on 15/12/26', 'test/spent'),
  sample('123456 is the OTP'),
];
const MERCHANTS = 'categories: [food]\ngateways: []\nmerchants:\n  - { name: X, category: food, match: [x] }\n';

describe('lint', () => {
  let dir: string;
  const write = (path: string, content: unknown) =>
    writeFileSync(join(dir, path), typeof content === 'string' ? content : JSON.stringify(content));
  const run = () => lint(join(dir, 'templates'), join(dir, 'corpus'));

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'smsledger-lint-'));
    mkdirSync(join(dir, 'templates'));
    mkdirSync(join(dir, 'corpus'));
    write('templates/test.yaml', template());
    write('templates/merchants.yaml', MERCHANTS);
    write('corpus/test.json', GOOD_CORPUS);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('accepts a valid template', () => {
    expect(run()).toEqual([]);
  });

  it.each([
    ['invalid YAML', 'id: [', /test\.yaml: .*YAML/],
    ['an id that differs from the file name', template(GOOD_PATTERN, 'other'), /id.*"test"/],
    ['an unknown key', template() + 'bnak: x\n', /unknown key "bnak"/],
    ['a sender with the operator prefix', template(GOOD_PATTERN, 'test', 'AX-TESTBK'), /AX-TESTBK/],
    ['an unknown type', template(GOOD_PATTERN.replace('debit', 'debt')), /type "debt"/],
    ['an unknown channel', template(GOOD_PATTERN.replace('card', 'crd')), /channel "crd"/],
    ['a broken regex', template(GOOD_PATTERN.replace('Spent Rs', 'Spent (Rs')), /regex/i],
    ['a misspelled group', template(GOOD_PATTERN.replace('<counterparty>', '<merchant>')), /"merchant"/],
    ['a missing amount group', template(GOOD_PATTERN.replace('?<amount>', '')), /amount/],
    ['a lazy counterparty', template(GOOD_PATTERN.replace('.+)', '.+?)')), /greedy/],
    ['a date without date_format', template(GOOD_PATTERN.replace(/ +date_format.*\n/, '')), /date_format/],
    ['an unusable date_format', template(GOOD_PATTERN.replace('dd/MM/yy', 'dd/mm/yy')), /date_format/],
    ['a duplicate pattern id', template(GOOD_PATTERN + GOOD_PATTERN), /duplicate/],
  ])('rejects %s', (_name, yaml, message) => {
    write('templates/test.yaml', yaml);
    expect(run().join('\n')).toMatch(message);
  });

  it('rejects a pattern with fewer than 2 samples', () => {
    write('corpus/test.json', [GOOD_CORPUS[0], GOOD_CORPUS[2]]);
    expect(run().join('\n')).toMatch(/spent.*1 sample/);
  });
  it('rejects a corpus without a message that must not parse', () => {
    write('corpus/test.json', GOOD_CORPUS.slice(0, 2));
    expect(run().join('\n')).toMatch(/must not parse/);
  });
  it('rejects a missing corpus file', () => {
    rmSync(join(dir, 'corpus/test.json'));
    expect(run().join('\n')).toMatch(/corpus\/test\.json/);
  });
  it('rejects a corpus file without a template', () => {
    write('corpus/stray.json', []);
    expect(run().join('\n')).toMatch(/stray/);
  });
  it('rejects a sample for a pattern that does not exist', () => {
    write('corpus/test.json', [...GOOD_CORPUS, sample('x', 'test/nope')]);
    expect(run().join('\n')).toMatch(/test\/nope/);
  });
  it('rejects numbers that look real, but allows helplines', () => {
    write('corpus/test.json', [...GOOD_CORPUS, sample('Ref 531298765432'), sample('Call 18001234567')]);
    const errors = run();
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/looks real/);
  });
  it('rejects the same sender in two templates', () => {
    write('templates/two.yaml', template(GOOD_PATTERN, 'two'));
    write('corpus/two.json', JSON.stringify(GOOD_CORPUS).replaceAll('test/spent', 'two/spent'));
    expect(run().join('\n')).toMatch(/TESTBK.*test/);
  });
  it('rejects a broken merchant list', () => {
    write('templates/merchants.yaml', MERCHANTS.replace('category: food', 'category: fod'));
    expect(run().join('\n')).toMatch(/fod/);
  });
});

it('the bundled templates pass', () => {
  expect(lint(join(__dirname, '..', 'templates'), join(__dirname, '..', 'corpus'))).toEqual([]);
});
