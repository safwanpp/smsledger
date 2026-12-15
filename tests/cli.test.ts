import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(__dirname, '..');
const UPI =
  'Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 15/12/26\nRef 600000000001';
const CARD = 'Rs.320.00 spent on HDFC Bank Card XX4321 at ZOMATO on 11-12-2026';
const OTP = '123456 is the OTP for your transaction of Rs.500.00 at AMAZON.';

function cli(...args: string[]) {
  const r = spawnSync(process.execPath, ['--import', 'tsx', join(root, 'src', 'cli.ts'), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

describe('cli parse', () => {
  it('prints the parsed transaction as JSON', () => {
    const r = cli('parse', UPI, '--sender', 'AX-HDFCBK');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({
      ok: true,
      transaction: { amount: 250, type: 'debit', source: 'hdfc/upi-debit' },
    });
  });
  it('prints the failure reason and exits 1 when nothing matches', () => {
    const r = cli('parse', OTP);
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout)).toEqual({ ok: false, reason: 'no_pattern_match' });
  });
  it('passes the sender to the parser', () => {
    const r = cli('parse', UPI, '--sender', 'XX-NOBANK');
    expect(JSON.parse(r.stdout)).toEqual({ ok: false, reason: 'no_sender_match' });
  });
});

describe('cli parse-file', () => {
  let dir: string;
  const write = (name: string, content: string) => {
    const path = join(dir, name);
    writeFileSync(path, content);
    return path;
  };
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'smsledger-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('returns one result per blank-line-separated block, in order', () => {
    const r = cli('parse-file', write('lf.txt', `\n${UPI}\n\n${OTP}\n  \n\n${CARD}\n`));
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject([
      { ok: true, transaction: { amount: 250 } },
      { ok: false, reason: 'no_pattern_match' },
      { ok: true, transaction: { amount: 320 } },
    ]);
  });
  it('handles CRLF line endings', () => {
    const r = cli('parse-file', write('crlf.txt', `${UPI}\n\n${CARD}\n`.replace(/\n/g, '\r\n')));
    expect(JSON.parse(r.stdout)).toMatchObject([
      { transaction: { amount: 250 } },
      { transaction: { amount: 320 } },
    ]);
  });
  it('returns an empty array for an empty file', () => {
    const r = cli('parse-file', write('empty.txt', '\n\n'));
    expect(JSON.parse(r.stdout)).toEqual([]);
  });
  it('with --unparsed prints only the messages that did not parse, with their text', () => {
    const r = cli('parse-file', write('mixed.txt', `${UPI}\n\n${OTP}\n\n${CARD}\n`), '--unparsed');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual([{ text: OTP, reason: 'no_pattern_match' }]);
  });
  it('reports an unreadable file on stderr and exits 2', () => {
    const r = cli('parse-file', join(dir, 'missing.txt'));
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('');
    expect(r.stderr).toContain('missing.txt');
    expect(r.stderr).not.toContain('    at ');
  });
});

describe('cli --debug', () => {
  it('explains a failed parse on stderr and keeps stdout as JSON', () => {
    const r = cli('parse', CARD.replace(' at ', ' near '), '--sender', 'AX-HDFCBK', '--debug');
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout)).toEqual({ ok: false, reason: 'no_pattern_match' });
    expect(r.stderr).toContain('hdfc/card-debit');
    expect(r.stderr).toContain('Rs.320.00 spent on HDFC Bank Card XX4321');
    expect(r.stderr).toContain('hdfc/upi-debit');
    expect(r.stderr).not.toContain('icici/');
  });
  it('says which pattern matched', () => {
    const r = cli('parse', CARD, '--debug');
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/matched:? hdfc\/card-debit/i);
  });
  it('explains every message in a file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'smsledger-'));
    const path = join(dir, 'two.txt');
    writeFileSync(path, `${CARD}\n\n${OTP}\n`);
    const r = cli('parse-file', path, '--debug');
    rmSync(dir, { recursive: true, force: true });
    expect(r.stderr).toContain('Message 1');
    expect(r.stderr).toContain('Message 2');
  });
});

describe('cli usage', () => {
  it.each([
    ['no command', []],
    ['an unknown command', ['bogus', 'x']],
    ['missing text', ['parse']],
    ['unquoted text', ['parse', 'Sent', 'Rs.250.00']],
    ['an unknown flag', ['parse', UPI, '--bogus']],
    ['--unparsed without parse-file', ['parse', UPI, '--unparsed']],
  ])('prints usage on stderr and exits 2 for %s', (_name, args) => {
    const r = cli(...args);
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('');
    expect(r.stderr).toContain('Usage:');
  });
  it('prints usage on stdout and exits 0 for --help', () => {
    const r = cli('--help');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Usage:');
  });
});
