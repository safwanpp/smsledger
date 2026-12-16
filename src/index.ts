import { Parser } from './engine.js';
import type { ParseOptions, ParseResult } from './types.js';

export * from './types.js';
export { Parser, loadTemplates, loadMerchants } from './engine.js';
export { compileTemplate, parseDate, parseAmount } from './parser.js';
export { cleanMerchant, compileMerchants, resolveMerchant } from './merchant.js';

let shared: Parser | undefined;

/** Convenience: parse one SMS using the bundled templates. */
export function parseSms(text: string, opts?: ParseOptions): ParseResult {
  shared ??= new Parser();
  return shared.parse(text, opts);
}
