import type { MerchantsDef } from './types.js';

interface CompiledMerchant {
  name: string;
  category?: string;
  words: string[];
}

export interface CompiledMerchants {
  gateways: Set<string>;
  /** One entry per match text, longest first */
  entries: CompiledMerchant[];
}

export interface ResolvedMerchant {
  merchant?: string;
  category?: string;
}

const LONG_ID = /^\d{6,}$/;

/** A VPA like swiggy@ybl or john.doe@okhdfcbank -> the part before @ */
function withoutVpaHandle(raw: string): string {
  const s = raw.trim();
  return s.match(/^([A-Za-z0-9._-]+)@[A-Za-z0-9]+$/)?.[1] ?? s;
}

function toWords(s: string): string[] {
  return s.toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
}

/** Turns a raw counterparty string into a cleaner display name. */
export function cleanMerchant(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const s = withoutVpaHandle(raw)
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\d{6,} (?=\S)/, '');
  if (!s) return undefined;

  return s
    .split(' ')
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/** Validates merchants.yaml content and prepares it for matching. Throws on mistakes. */
export function compileMerchants(def: MerchantsDef): CompiledMerchants {
  const categories = new Set(def.categories);
  const seen = new Set<string>();
  const entries: CompiledMerchant[] = [];

  for (const m of def.merchants) {
    if (m.category !== undefined && !categories.has(m.category)) {
      throw new Error(`merchants: "${m.name}" has unknown category "${m.category}"`);
    }
    for (const text of m.match) {
      const words = toWords(String(text));
      const key = words.join(' ');
      if (!key) throw new Error(`merchants: "${m.name}" has match text without letters or digits`);
      if (seen.has(key)) throw new Error(`merchants: match text "${key}" is used twice`);
      seen.add(key);
      entries.push({ name: m.name, category: m.category, words });
    }
  }
  entries.sort((a, b) => b.words.length - a.words.length);
  return { gateways: new Set(def.gateways), entries };
}

function findKnown(words: string[], merchants: CompiledMerchants): CompiledMerchant | undefined {
  if (words.length === 0) return undefined;
  // "PAYTM SWIGGY" is Swiggy: look past a gateway or ID before matching the gateway itself.
  if (merchants.gateways.has(words[0]) || LONG_ID.test(words[0])) {
    const behind = findKnown(words.slice(1), merchants);
    if (behind) return behind;
  }
  return merchants.entries.find((e) => e.words.every((w, i) => words[i] === w));
}

/** Known merchant name and category, or just the cleaned name if the merchant is unknown. */
export function resolveMerchant(
  raw: string | undefined,
  merchants: CompiledMerchants,
): ResolvedMerchant {
  if (!raw) return {};
  const known = findKnown(toWords(withoutVpaHandle(raw)), merchants);
  if (!known) return { merchant: cleanMerchant(raw) };
  return known.category
    ? { merchant: known.name, category: known.category }
    : { merchant: known.name };
}
