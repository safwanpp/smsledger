import { Parser } from './engine.js';
import type { ParseOptions, ParseResult } from './types.js';

export * from './types.js';
export { Parser, loadTemplates, compileTemplate, parseDate, parseAmount } from './engine.js';
export { cleanMerchant } from './merchant.js';

let shared: Parser | undefined;

/** Convenience: parse one SMS using the bundled templates. */
export function parseSms(text: string, opts?: ParseOptions): ParseResult {
  shared ??= new Parser();
  return shared.parse(text, opts);
}
