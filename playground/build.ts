// Builds playground/dist/index.html: one self-contained file that cannot make network requests.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { parse as parseYaml } from 'yaml';
import { loadTemplates } from '../src/index.js';

// Figtree by Erik Kennedy, embedded so the page loads nothing. latin-ext is needed for the rupee sign.
const FONTS: Record<string, string> = {
  latin: 'U+0000-00FF, U+2000-206F, U+2212',
  'latin-ext': 'U+20B9',
};

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (...path: string[]) => readFileSync(join(...path), 'utf8');

// Same banks as the npm package: skip templates that package.json leaves out as unverified.
const { files } = JSON.parse(read(root, 'package.json')) as { files: string[] };
const templates = loadTemplates()
  .map((t) => t.def)
  .filter((def) => !files.includes(`!templates/${def.id}.yaml`));

function fontFaces(): string {
  const dir = join(root, 'node_modules', '@fontsource-variable', 'figtree', 'files');
  const faces = Object.entries(FONTS).map(([subset, range]) => {
    const data = readFileSync(join(dir, `figtree-${subset}-wght-normal.woff2`)).toString('base64');
    return `@font-face{font-family:"Figtree";font-weight:300 900;src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range}}`;
  });
  const license =
    '/* Figtree: Copyright 2022 The Figtree Project Authors (https://github.com/erikdkennedy/figtree), SIL Open Font License 1.1, https://openfontlicense.org */';
  return [license, ...faces].join('\n');
}

export async function buildPage(): Promise<string> {
  const bundle = await build({
    entryPoints: [join(here, 'main.ts')],
    bundle: true,
    minify: true,
    write: false,
    platform: 'browser',
    target: 'es2022',
    format: 'iife',
    define: {
      TEMPLATES: JSON.stringify(templates),
      MERCHANTS: JSON.stringify(parseYaml(read(root, 'templates', 'merchants.yaml'))),
    },
  });
  // "</script" inside the code would end the script element early.
  const script = bundle.outputFiles[0].text.trim().replace(/<\/script/gi, '<\\/script');
  const style = read(here, 'style.css').trim().replace('%FONTS%', fontFaces);
  const hash = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

  const parts: Record<string, string> = {
    CSP: [
      "default-src 'none'",
      `script-src ${hash(script)}`,
      `style-src ${hash(style)}`,
      'img-src data:',
      'font-src data:',
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; '),
    STYLE: style,
    BANKS: new Intl.ListFormat('en').format(templates.map((t) => t.bank)),
    SCRIPT: script,
  };
  return read(here, 'index.html').replace(/%(CSP|STYLE|BANKS|SCRIPT)%/g, (_, key) => parts[key]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = join(here, 'dist', 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  const html = await buildPage();
  writeFileSync(out, html);
  console.log(`${out} (${Math.round(html.length / 1024)} kB)`);
}
