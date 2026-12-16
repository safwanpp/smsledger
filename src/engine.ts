import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { compileMerchants, type CompiledMerchants } from './merchant.js';
import { BaseParser, compileTemplate, type CompiledTemplate } from './parser.js';
import type { MerchantsDef, TemplateDef } from './types.js';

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

/** Parser that uses the bundled templates and merchants unless given others. */
export class Parser extends BaseParser {
  constructor(
    templates: CompiledTemplate[] = loadTemplates(),
    merchants: CompiledMerchants = loadMerchants(),
  ) {
    super(templates, merchants);
  }
}
