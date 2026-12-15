#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parseSms } from './index.js';

const USAGE = `Usage:
  smsledger parse "<sms text>" [--sender <id>]
  smsledger parse-file <file> [--sender <id>]

parse-file expects one SMS per blank-line-separated block and prints a JSON array.

Options:
  --sender <id>  SMS sender ID, e.g. AX-HDFCBK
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

function splitMessages(content: string): string[] {
  return content.split(/\r?\n(?:[ \t]*\r?\n)+/).filter((block) => block.trim() !== '');
}

function readArgs(argv: string[]) {
  return parseArgs({
    args: argv,
    allowPositionals: true,
    options: { sender: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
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
  const opts = { sender: args.values.sender };

  if (command !== 'parse' && command !== 'parse-file') {
    return usageError(command ? `Unknown command: ${command}` : 'Missing command');
  }
  if (!input) return usageError(`${command}: missing argument`);
  if (extra.length > 0) {
    return usageError(`${command}: expected one argument; quote text that contains spaces`);
  }

  if (command === 'parse') {
    const result = parseSms(input, opts);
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
  printJson(splitMessages(content).map((sms) => parseSms(sms, opts)));
  return 0;
}

process.exitCode = main(process.argv.slice(2));
