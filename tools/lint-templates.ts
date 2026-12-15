import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { compileMerchants } from '../src/index.js';
import type { Channel, MerchantsDef, TxnType } from '../src/index.js';

// Records, not arrays, so the type checker complains if types.ts gains a value.
const TYPES: Record<TxnType, true> = { debit: true, credit: true };
const CHANNELS: Record<Channel, true> = {
  upi: true,
  card: true,
  neft: true,
  imps: true,
  rtgs: true,
  atm: true,
  cheque: true,
  other: true,
};
const GROUPS = ['amount', 'account', 'counterparty', 'date', 'ref', 'balance'];
const TEMPLATE_KEYS = ['id', 'bank', 'senders', 'patterns'];
const PATTERN_KEYS = ['id', 'type', 'channel', 'date_format', 'regex'];
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MIN_SAMPLES = 2;

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);

interface Sample {
  text?: unknown;
  expected?: { ok?: unknown; source?: unknown; date?: unknown };
}

/** True if the format has exactly one day, month and year, in tokens the engine understands. */
function isDateFormat(format: string): boolean {
  const tokens = format.match(/yyyy|yy|MMM|MM|dd/g) ?? [];
  const leftover = format.replace(/yyyy|yy|MMM|MM|dd/g, '');
  const kinds = tokens.map((t) => t[0]).sort().join('');
  return kinds === 'Mdy' && !/[A-Za-z]/.test(leftover);
}

function regexError(source: string): string | undefined {
  try {
    new RegExp(source, 'i');
    return undefined;
  } catch (err) {
    return (err as Error).message;
  }
}

function lintPattern(p: Dict): string[] {
  const errors: string[] = [];
  for (const key of Object.keys(p)) {
    if (!PATTERN_KEYS.includes(key)) errors.push(`unknown key "${key}"`);
  }
  if (!Object.hasOwn(TYPES, String(p.type))) {
    errors.push(`unknown type "${p.type}"; use ${Object.keys(TYPES).join(' or ')}`);
  }
  if (!Object.hasOwn(CHANNELS, String(p.channel))) {
    errors.push(`unknown channel "${p.channel}"; use one of ${Object.keys(CHANNELS).join(', ')}`);
  }
  if (typeof p.regex !== 'string') return [...errors, 'regex is missing'];

  const broken = regexError(p.regex);
  if (broken) return [...errors, `invalid regex: ${broken}`];

  const groups = [...p.regex.matchAll(/\(\?<([A-Za-z_]\w*)>/g)].map((m) => m[1]);
  for (const group of groups) {
    if (!GROUPS.includes(group)) {
      errors.push(`unknown group "${group}"; use one of ${GROUPS.join(', ')}`);
    }
  }
  if (!groups.includes('amount')) errors.push('regex needs an amount group');
  if (/\(\?<counterparty>[^)]*[+*]\?\)/.test(p.regex)) {
    errors.push('counterparty must be greedy: use .+ instead of .+?');
  }
  if (groups.includes('date') && p.date_format === undefined) {
    errors.push('regex has a date group, so date_format is required');
  }
  if (p.date_format !== undefined && !isDateFormat(String(p.date_format))) {
    errors.push(`date_format "${p.date_format}" needs one each of dd, MM or MMM, and yy or yyyy`);
  }
  return errors;
}

function lintCorpus(id: string, patterns: Dict[], samples: Sample[]): string[] {
  const errors: string[] = [];
  const parsed = samples.filter((s) => s.expected?.ok === true);

  for (const p of patterns) {
    const own = parsed.filter((s) => s.expected!.source === `${id}/${p.id}`);
    if (own.length < MIN_SAMPLES) {
      const count = `${own.length} ${own.length === 1 ? 'sample' : 'samples'}`;
      errors.push(`pattern "${p.id}" has ${count}; at least ${MIN_SAMPLES} are needed`);
    }
    const hasDate = String(p.regex).includes('(?<date>');
    if (hasDate && own.length > 0 && !own.some((s) => s.expected!.date)) {
      errors.push(`pattern "${p.id}" reads a date, but no sample expects one`);
    }
  }
  const known = new Set(patterns.map((p) => `${id}/${p.id}`));
  for (const s of parsed) {
    const source = String(s.expected!.source);
    if (!known.has(source)) errors.push(`a sample expects "${source}", which does not exist`);
  }
  if (!samples.some((s) => s.expected?.ok === false)) {
    errors.push('add at least one message that must not parse, such as an OTP');
  }
  samples.forEach((s, i) => {
    for (const [number] of String(s.text).matchAll(/\d{10,}/g)) {
      const isHelpline = /^18[06]0/.test(number);
      if (!isHelpline && !number.includes('00000')) {
        errors.push(`sample ${i}: number ${number} looks real; use a fake one like 600000000001`);
      }
    }
  });
  return errors;
}

/** Returns one readable line per problem; an empty list means everything is fine. */
export function lint(templatesDir: string, corpusDir: string): string[] {
  const errors: string[] = [];
  const senderOwner = new Map<string, string>();
  const read = (path: string, label: string, parse: (s: string) => unknown): unknown => {
    try {
      return parse(readFileSync(path, 'utf8'));
    } catch (err) {
      errors.push(`${label}: cannot be read: ${(err as Error).message.split('\n')[0]}`);
      return undefined;
    }
  };

  const ids = readdirSync(templatesDir)
    .filter((f) => f.endsWith('.yaml') && f !== 'merchants.yaml')
    .sort()
    .map((f) => basename(f, '.yaml'));

  for (const id of ids) {
    const label = `templates/${id}.yaml`;
    const def = read(join(templatesDir, `${id}.yaml`), `${label}: invalid YAML`, parseYaml);
    if (def === undefined) continue;
    if (!isDict(def)) {
      errors.push(`${label}: expected id, bank, senders and patterns`);
      continue;
    }
    const add = (message: string) => errors.push(`${label}: ${message}`);

    for (const key of Object.keys(def)) {
      if (!TEMPLATE_KEYS.includes(key)) add(`unknown key "${key}"`);
    }
    if (def.id !== id) add(`id must match the file name "${id}"`);
    if (!ID.test(id)) add('file name must be lowercase letters, digits and dashes');
    if (typeof def.bank !== 'string' || !def.bank) add('bank is missing');

    const senders = Array.isArray(def.senders) ? def.senders.map(String) : [];
    if (senders.length === 0) add('senders is missing');
    for (const sender of senders) {
      if (/^[A-Z]{2}-/i.test(sender) || /-[A-Z]$/i.test(sender)) {
        add(`sender "${sender}" must not include the prefix or suffix; write it like HDFCBK`);
      }
      const broken = regexError(sender);
      if (broken) add(`sender "${sender}" is an invalid regex: ${broken}`);
      const owner = senderOwner.get(sender);
      if (owner) add(`sender "${sender}" is already used by "${owner}"`);
      senderOwner.set(sender, id);
    }

    const patterns = Array.isArray(def.patterns) ? def.patterns.filter(isDict) : [];
    if (patterns.length === 0) add('patterns is missing');
    const seen = new Set<unknown>();
    for (const p of patterns) {
      if (seen.has(p.id)) add(`duplicate pattern id "${p.id}"`);
      seen.add(p.id);
      if (!ID.test(String(p.id))) add(`pattern id "${p.id}" must be lowercase with dashes`);
      for (const message of lintPattern(p)) add(`pattern "${p.id}": ${message}`);
    }

    const corpusLabel = `corpus/${id}.json`;
    const corpusPath = join(corpusDir, `${id}.json`);
    if (!existsSync(corpusPath)) {
      errors.push(`${corpusLabel}: missing; add samples for this template`);
      continue;
    }
    const samples = read(corpusPath, corpusLabel, JSON.parse);
    if (samples === undefined) continue;
    if (!Array.isArray(samples)) {
      errors.push(`${corpusLabel}: expected a list of samples`);
      continue;
    }
    for (const message of lintCorpus(id, patterns, samples)) errors.push(`${corpusLabel}: ${message}`);
  }

  for (const f of readdirSync(corpusDir).filter((name) => name.endsWith('.json'))) {
    if (!ids.includes(basename(f, '.json'))) errors.push(`corpus/${f}: no matching template`);
  }

  read(join(templatesDir, 'merchants.yaml'), 'templates/merchants.yaml', (s) =>
    compileMerchants(parseYaml(s) as MerchantsDef),
  );
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const errors = lint(join(root, 'templates'), join(root, 'corpus'));
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    console.error(`\n${errors.length} ${errors.length === 1 ? 'problem' : 'problems'} found`);
    process.exitCode = 1;
  } else {
    console.log('Templates OK');
  }
}
