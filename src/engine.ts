import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { compileMerchants, resolveMerchant, type CompiledMerchants } from './merchant.js';
import type {
  MerchantsDef,
  ParseOptions,
  ParseResult,
  PatternDef,
  TemplateDef,
  ParsedTransaction,
} from './types.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Wording that means no money moved, even if the rest looks like a transaction.
const NOT_COMPLETED = /\b(?:declined|failed|unsuccessful)\b/i;

// The same wording captured as part of a counterparty: "ZOMATO declined", "ZOMATO was declined
// due to ...", "ZOMATO on 11-12-2026 declined ...". Names like "FAILED STORES" do not match.
const STATUS_IN_COUNTERPARTY =
  /\s(?:declined|failed|unsuccessful)$|(?:\s(?:was|is|has been)|\d{2}[-/]\d{2}[-/]\d{2,4})\s(?:declined|failed|unsuccessful)\b/i;

interface CompiledPattern {
  def: PatternDef;
  re: RegExp;
}
interface CompiledTemplate {
  def: TemplateDef;
  senders: RegExp[];
  patterns: CompiledPattern[];
}

export function defaultTemplatesDir(): string {
  // src/ or dist/ -> ../templates
  return join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');
}

export function loadTemplates(dir: string = defaultTemplatesDir()): CompiledTemplate[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml') && f !== 'merchants.yaml')
    .sort()
    .map((f) => compileTemplate(parseYaml(readFileSync(join(dir, f), 'utf8')) as TemplateDef));
}

export function loadMerchants(dir: string = defaultTemplatesDir()): CompiledMerchants {
  const yaml = readFileSync(join(dir, 'merchants.yaml'), 'utf8');
  return compileMerchants(parseYaml(yaml) as MerchantsDef);
}

/** Matches the whole sender ID, allowing the operator prefix (AX-) and category suffix (-S). */
function compileSender(source: string): RegExp {
  return new RegExp(`^(?:[A-Z]{2}-)?(?:${source})(?:-[A-Z])?$`, 'i');
}

export function compileTemplate(def: TemplateDef): CompiledTemplate {
  return {
    def,
    senders: def.senders.map(compileSender),
    patterns: def.patterns.map((p) => ({ def: p, re: new RegExp(`^(?:${p.regex})`, 'i') })),
  };
}

export function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function parseAmount(s: string): number {
  return Math.round(parseFloat(s.replace(/,/g, '')) * 100) / 100;
}

/** Date rolls overflow forward (Feb 30 -> Mar 2), so a real date must round-trip. */
function isCalendarDate(iso: string): boolean {
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
}

/** Supports tokens: dd, MM, MMM, yy, yyyy and any separators between them. */
export function parseDate(value: string, format = 'dd/MM/yy'): string | undefined {
  const tokens = format.match(/yyyy|yy|MMM|MM|dd/g);
  if (!tokens) return undefined;
  const pattern = format
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/yyyy/, '(\\d{4})')
    .replace(/yy/, '(\\d{2})')
    .replace(/MMM/, '([A-Za-z]{3})')
    .replace(/MM/, '(\\d{2})')
    .replace(/dd/, '(\\d{2})');
  const m = value.match(new RegExp(`^${pattern}$`));
  if (!m) return undefined;

  let d = '', mo = '', y = '';
  tokens.forEach((t, i) => {
    const v = m[i + 1];
    if (t === 'dd') d = v;
    else if (t === 'MM') mo = v;
    else if (t === 'MMM') mo = String(MONTHS.indexOf(v.toLowerCase()) + 1).padStart(2, '0');
    else if (t === 'yy') y = `20${v}`;
    else if (t === 'yyyy') y = v;
  });
  if (!d || !mo || mo === '00' || !y) return undefined;
  const iso = `${y}-${mo}-${d}`;
  return isCalendarDate(iso) ? iso : undefined;
}

export class Parser {
  private templates: CompiledTemplate[];
  private merchants: CompiledMerchants;

  constructor(
    templates: CompiledTemplate[] = loadTemplates(),
    merchants: CompiledMerchants = loadMerchants(),
  ) {
    this.templates = templates;
    this.merchants = merchants;
  }

  parse(text: string, opts: ParseOptions = {}): ParseResult {
    const sms = normalize(text);

    let candidates = this.templates;
    if (opts.sender !== undefined) {
      candidates = this.templates.filter((t) => t.senders.some((r) => r.test(opts.sender!)));
      if (candidates.length === 0) return { ok: false, reason: 'no_sender_match' };
    }

    for (const t of candidates) {
      for (const p of t.patterns) {
        const m = sms.match(p.re);
        if (!m || !m.groups?.amount) continue;
        // A payee name may legitimately contain these words, so check it more narrowly.
        if (
          NOT_COMPLETED.test(sms.slice(m[0].length)) ||
          STATUS_IN_COUNTERPARTY.test(m.groups.counterparty ?? '')
        ) {
          return { ok: false, reason: 'no_pattern_match' };
        }
        return { ok: true, transaction: this.build(t.def, p.def, m.groups) };
      }
    }
    return { ok: false, reason: 'no_pattern_match' };
  }

  private build(t: TemplateDef, p: PatternDef, g: Record<string, string>): ParsedTransaction {
    const txn: ParsedTransaction = {
      amount: parseAmount(g.amount),
      currency: 'INR',
      type: p.type,
      channel: p.channel,
      bank: t.bank,
      source: `${t.id}/${p.id}`,
    };
    if (g.account) txn.accountLast4 = g.account.slice(-4);
    if (g.counterparty) {
      txn.counterparty = g.counterparty.trim();
      Object.assign(txn, resolveMerchant(txn.counterparty, this.merchants));
    }
    if (g.date) {
      const iso = parseDate(g.date, p.date_format);
      if (iso) txn.date = iso;
    }
    if (g.ref) txn.refNo = g.ref;
    if (g.balance) txn.balance = parseAmount(g.balance);
    return txn;
  }
}
