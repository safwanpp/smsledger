export type TxnType = 'debit' | 'credit';

export type Channel =
  | 'upi'
  | 'card'
  | 'neft'
  | 'imps'
  | 'rtgs'
  | 'atm'
  | 'cheque'
  | 'other';

export interface ParsedTransaction {
  amount: number;
  currency: 'INR';
  type: TxnType;
  channel: Channel;
  bank: string;
  /** Last 4 digits of the account or card, if present; fewer if the SMS shows fewer */
  accountLast4?: string;
  /** Raw counterparty string as it appeared in the SMS */
  counterparty?: string;
  /** Cleaned merchant / person name */
  merchant?: string;
  /** Spending category from templates/merchants.yaml, only for known merchants */
  category?: string;
  /** ISO date YYYY-MM-DD */
  date?: string;
  /** UPI ref / UTR / RRN etc. */
  refNo?: string;
  /** Available balance after the transaction, if present */
  balance?: number;
  /** Which template + pattern produced this result, e.g. "hdfc/upi-debit" */
  source: string;
}

export type ParseFailureReason = 'no_sender_match' | 'no_pattern_match';

export type ParseResult =
  | { ok: true; transaction: ParsedTransaction }
  | { ok: false; reason: ParseFailureReason };

export interface PatternAttempt {
  /** "<template-id>/<pattern-id>" */
  source: string;
  /** not_completed: the pattern matched, but the message says the payment was declined or failed */
  outcome: 'matched' | 'no_match' | 'not_completed';
  /** The part of the message the pattern matched, from the start */
  matchedText: string;
  /** For no_match: the rest of the regex, starting where matching stopped */
  expectedNext: string;
}

export interface Explanation {
  /** The message after whitespace is collapsed, as the patterns see it */
  text: string;
  result: ParseResult;
  attempts: PatternAttempt[];
}

export interface ParseOptions {
  /** SMS sender ID, e.g. "AX-HDFCBK". If omitted, all templates are tried. */
  sender?: string;
}

export interface PatternDef {
  id: string;
  type: TxnType;
  channel: Channel;
  /** Regex source. Use named groups: amount, account, counterparty, date, ref, balance */
  regex: string;
  /** Date format tokens: dd, MM, MMM, yy, yyyy. Default "dd/MM/yy" */
  date_format?: string;
}

export interface TemplateDef {
  id: string;
  bank: string;
  /** Regex sources matched against the SMS sender ID */
  senders: string[];
  patterns: PatternDef[];
}

export interface MerchantsDef {
  categories: string[];
  /** Payment gateway words to skip when they come before the merchant name */
  gateways: string[];
  merchants: { name: string; category?: string; match: string[] }[];
}
