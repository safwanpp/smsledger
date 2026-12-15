#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Parser } from './index.js';
import type { Explanation, ParseOptions, ParseResult } from './index.js';

const USAGE = `Usage:
  smsledger parse "<sms text>" [--sender <id>] [--debug]
  smsledger parse-file <file> [--sender <id>] [--unparsed] [--debug]

parse-file expects one SMS per blank-line-separated block and prints a JSON array.

Options:
  --sender <id>  SMS sender ID, e.g. AX-HDFCBK
  --unparsed     parse-file only: print just the messages that did not parse
  --debug        Show on stderr which patterns were tried and where they stopped
  -h, --help     Show this help

Exit codes: 0 success, 1 parse found no transaction, 2 usage or file error
`;

function usageError(message: string): number {
  process.stderr.write(`${message}\n\n${USAGE}`);
  return 2;
}

function printJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

const CLOSEST_SHOWN = 3;

function formatExplanation({ text, result, attempts }: Explanation): string {
  const lines = [`Text: ${text}`];
  const last = attempts.at(-1);
  if (last?.outcome === 'matched') {
    lines.push(`Matched: ${last.source}`);
  } else if (last?.outcome === 'not_completed') {
    lines.push(`Rejected: ${last.source} matched, but the message says declined or failed`);
  } else if (attempts.length === 0) {
    lines.push(`Not parsed: ${result.ok ? '' : result.reason}. No template has this sender ID.`);
  } else {
    const closest = [...attempts].sort((a, b) => b.matchedText.length - a.matchedText.length);
    const shown = closest.slice(0, CLOSEST_SHOWN).filter((a) => a.matchedText !== '');
    lines.push(`Not parsed: tried ${attempts.length} patterns.`);
    for (const a of shown) {
      lines.push(`  ${a.source}`, `    matched:  ${a.matchedText}`, `    expected: ${a.expectedNext}`);
    }
    const others = closest.filter((a) => !shown.includes(a)).map((a) => a.source);
    if (others.length > 0) lines.push(`  ${shown.length ? 'Less close' : 'None close'}: ${others.join(', ')}`);
  }
  return `${lines.join('\n')}\n`;
}

function splitMessages(content: string): string[] {
  return content.split(/\r?\n(?:[ \t]*\r?\n)+/).filter((block) => block.trim() !== '');
}

function readArgs(argv: string[]) {
  return parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      sender: { type: 'string' },
      unparsed: { type: 'boolean' },
      debug: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
}

function main(argv: string[]): number {
  let args: ReturnType<typeof readArgs>;
  try {
    args = readArgs(argv);
  } catch (err) {
    return usageError((err as Error).message);
  }

  if (args.values.help) {
    process.stdout.write(USAGE);
    return 0;
  }

  const [command, input, ...extra] = args.positionals;
  const { sender, unparsed, debug } = args.values;

  if (command !== 'parse' && command !== 'parse-file') {
    return usageError(command ? `Unknown command: ${command}` : 'Missing command');
  }
  if (!input) return usageError(`${command}: missing argument`);
  if (extra.length > 0) {
    return usageError(`${command}: expected one argument; quote text that contains spaces`);
  }

  if (unparsed && command !== 'parse-file') {
    return usageError('--unparsed only works with parse-file');
  }

  const parser = new Parser();
  const opts: ParseOptions = { sender };
  const parseOne = (text: string, label = ''): ParseResult => {
    if (!debug) return parser.parse(text, opts);
    const explanation = parser.explain(text, opts);
    process.stderr.write(`${label}${formatExplanation(explanation)}\n`);
    return explanation.result;
  };

  if (command === 'parse') {
    const result = parseOne(input);
    printJson(result);
    return result.ok ? 0 : 1;
  }

  let content: string;
  try {
    content = readFileSync(input, 'utf8');
  } catch (err) {
    process.stderr.write(`Cannot read ${input}: ${(err as Error).message}\n`);
    return 2;
  }
  const messages = splitMessages(content);
  const results = messages.map((text, i) => parseOne(text, `Message ${i + 1}\n`));
  if (unparsed) {
    printJson(
      results.flatMap((r, i) => (r.ok ? [] : [{ text: messages[i].trim(), reason: r.reason }])),
    );
  } else {
    printJson(results);
  }
  return 0;
}

process.exitCode = main(process.argv.slice(2));
