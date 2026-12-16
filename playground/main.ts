import { compileMerchants } from '../src/merchant.js';
import { BaseParser, compileTemplate } from '../src/parser.js';
import type { Explanation, MerchantsDef, ParsedTransaction, TemplateDef } from '../src/types.js';
import { markUp } from './mark-up.js';

// Filled in by build.ts from templates/*.yaml.
declare const TEMPLATES: TemplateDef[];
declare const MERCHANTS: MerchantsDef;

const templates = TEMPLATES.map(compileTemplate);
const parser = new BaseParser(templates, compileMerchants(MERCHANTS));

interface Message {
  sender: string;
  text: string;
  time: string;
}

const messages: Message[] = [
  { sender: 'AX-ICICIT-S', time: '10:24', text: 'ICICI Bank Acct XX123 debited for Rs 250.00 on 15-Dec-26; SWIGGY credited. UPI:600000000001. Call 18001234 for dispute.' },
  { sender: 'BP-SBIPSG', time: '09:02', text: 'Dear Customer, INR 45,000.00 credited to your A/c No XX1234 on 15/12/2026 through NEFT with UTR TEST600000000009 by TEST COMPANY, INFO: Salary-SBI' },
  { sender: 'AX-SBIINB', time: '08:47', text: '123456 is the OTP for your transaction of Rs.500.00. Do not share it with anyone. -SBI' },
  { sender: 'JM-FEDBNK', time: 'Mon', text: 'Rs 2000 withdrawn@ TEST TOWN on 14DEC26 18:12 Bal Rs 8500.00 Ref 600000000010. Not you? Call 18004251199 -Federal Bank' },
  { sender: 'AX-ICICIT-S', time: 'Sun', text: 'Transaction of INR 100.00 at TEST STORE on ICICI Bank Credit Card XX1234 was declined due to insufficient credit limit. Available Credit Limit is INR 10.00' },
  { sender: 'AX-SBICRD', time: 'Sat', text: 'Rs.1,299.00 spent on your SBI Credit Card ending 5678 at MYNTRA on 12/12/26. Trxn. not done by you? Report at https://example.com/x' },
];
let current = messages[0];

const CHANNELS: Partial<Record<ParsedTransaction['channel'], string>> = {
  upi: 'UPI', card: 'Card', neft: 'NEFT', imps: 'IMPS', rtgs: 'RTGS', atm: 'ATM', cheque: 'Cheque',
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Message text only ever reaches the page as text nodes, never as HTML.
function el(tag: string, text = '', className = ''): HTMLElement {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function rupees(n: number): string {
  const digits = Number.isInteger(n) ? 0 : 2;
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;
}
const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

function avatar(sender: string): HTMLElement {
  const bank = ['SBI', 'ICICI', 'FED'].find((b) => sender.toUpperCase().includes(b));
  const style = { SBI: 'sbi', ICICI: 'icici', FED: 'federal' }[bank ?? ''] ?? 'other';
  return el('span', bank?.[0] ?? '?', `avatar ${style}`);
}

function headline(t: ParsedTransaction): string {
  if (t.channel === 'atm') return 'Cash withdrawn';
  if (t.type === 'debit') return t.merchant ? `Paid to ${t.merchant}` : 'Money paid';
  return t.merchant ? `Received from ${t.merchant}` : 'Money received';
}

function details(t: ParsedTransaction): HTMLElement[] {
  const rows: [string, string | undefined][] = [
    ['Account', `${t.bank}${t.accountLast4 ? ` ••${t.accountLast4}` : ''}`],
    ['Method', CHANNELS[t.channel]],
    ['Category', t.category && capitalize(t.category)],
    ['Reference', t.refNo],
    ['Balance left', t.balance === undefined ? undefined : rupees(t.balance)],
  ];
  return rows
    .filter(([, value]) => value)
    .map(([label, value]) => {
      const row = el('div');
      row.append(el('dt', label), el('dd', value));
      return row;
    });
}

/** Friendlier words for the page only; the parser itself just reports that nothing matched. */
function whyNot({ text, result }: Explanation): { title: string; reason: string } {
  if (!result.ok && result.reason === 'no_sender_match') {
    return { title: 'Unknown sender', reason: 'No supported bank uses this sender. Leave it empty to try every bank.' };
  }
  if (/\b(?:declined|failed|unsuccessful)\b/i.test(text)) {
    return { title: 'No money moved', reason: 'This looks like a declined or failed payment, so there is nothing to record.' };
  }
  if (/\bOTP\b/i.test(text)) {
    return { title: 'Just an OTP', reason: 'The amount in it is not a payment yet, so it is skipped.' };
  }
  return { title: 'No transaction found', reason: 'Offers and reminders are skipped. If money did move, this wording is not supported yet.' };
}

function closestPattern({ attempts }: Explanation): HTMLElement[] {
  const best = attempts
    .filter((a) => a.outcome === 'no_match' && a.matchedText.trim().length >= 15)
    .sort((a, b) => b.matchedText.length - a.matchedText.length)[0];
  if (!best) return [];
  const p = el('p', `Closest pattern: ${best.source}. It matched “${best.matchedText.trim()}” and then expected:`);
  return [p, el('pre', best.expectedNext)];
}

function renderResult(): void {
  const explanation = parser.explain(current.text, current.sender ? { sender: current.sender } : {});
  const { result } = explanation;
  const t = result.ok ? result.transaction : undefined;
  const receipt = document.querySelector('.receipt')!;
  receipt.className = `receipt ${t ? t.type : 'none'}`;

  if (t) {
    const amount = rupees(t.amount);
    $('badge').textContent = t.channel === 'atm' ? '₹' : (t.merchant ?? t.bank)[0];
    $('who').textContent = headline(t);
    $('amount').textContent = `${t.type === 'credit' ? '+' : ''}${amount}`;
    $('amount').classList.toggle('long', amount.length > 9);
    $('when').textContent = t.date ? longDate(t.date) : '';
    $('details').replaceChildren(...details(t));
  } else {
    const { title, reason } = whyNot(explanation);
    $('badge').textContent = '–';
    $('who').textContent = title;
    $('amount').textContent = '';
    $('when').textContent = reason;
    $('details').replaceChildren();
  }

  $('thread-title').textContent = current.sender || 'Unknown sender';
  $('thread-avatar').replaceChildren(avatar(current.sender));
  $('bubble').replaceChildren(
    ...(t ? markUp(current.text, t.source, templates) : [{ text: current.text, field: undefined }]).map(
      ({ text, field }) => (field ? el('mark', text) : document.createTextNode(text)),
    ),
  );
  $('hint').textContent = t ? 'The marked parts are on the receipt.' : '';
  $('json').textContent = JSON.stringify(result, null, 2);
  $('closest').replaceChildren(...(t ? [] : closestPattern(explanation)));
}

function renderInbox(): void {
  $('threads').replaceChildren(
    ...messages.map((message) => {
      const button = el('button') as HTMLButtonElement;
      button.type = 'button';
      if (message === current) button.setAttribute('aria-current', 'true');
      button.append(
        avatar(message.sender),
        el('span', message.sender || 'Unknown sender', 'name'),
        el('span', message.time, 'time'),
        el('span', message.text, 'preview'),
      );
      button.addEventListener('click', () => openMessage(message));
      const li = el('li');
      li.append(button);
      return li;
    }),
  );
}

function show(screen: 'inbox' | 'thread' | 'compose'): void {
  for (const id of ['inbox', 'thread', 'compose']) $(id).hidden = id !== screen;
}

function openMessage(message: Message): void {
  current = message;
  renderResult();
  show('thread');
  $('thread-title').focus({ preventScroll: true });
}

function compose(message?: Message): void {
  $<HTMLTextAreaElement>('sms').value = message?.text ?? '';
  $<HTMLInputElement>('sender').value = message?.sender ?? '';
  show('compose');
  $('sms').focus({ preventScroll: true });
}

$('new').addEventListener('click', () => compose());
$('edit').addEventListener('click', () => compose(current));
for (const button of document.querySelectorAll('[data-back]')) {
  button.addEventListener('click', () => {
    renderInbox();
    show('inbox');
    $('inbox-title').focus({ preventScroll: true });
  });
}
$('compose').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $<HTMLTextAreaElement>('sms').value;
  if (!text.trim()) return;
  const message = { text, sender: $<HTMLInputElement>('sender').value.trim(), time: 'Now' };
  messages.unshift(message);
  openMessage(message);
});

renderInbox();
renderResult();
