import { describe, it, expect } from 'vitest';
import { Parser, compileTemplate } from '../src/index.js';

const parser = new Parser([
  compileTemplate({
    id: 'test',
    bank: 'Test Bank',
    senders: ['TESTBK'],
    patterns: [
      { id: 'other', type: 'credit', channel: 'other', regex: 'Got Rs (?<amount>\\d+)' },
      {
        id: 'spent',
        type: 'debit',
        channel: 'card',
        regex: 'Spent Rs (?<amount>\\d+) at (?<counterparty>.+) on card (?<account>\\d{4})',
      },
    ],
  }),
]);

describe('explain', () => {
  it('returns the same result as parse', () => {
    const text = 'Spent Rs 50 at TEST SHOP on card 1234';
    expect(parser.explain(text).result).toEqual(parser.parse(text));
  });
  it('lists patterns up to and including the one that matched', () => {
    const { attempts } = parser.explain('Spent Rs 50 at TEST SHOP on card 1234');
    expect(attempts.map((a) => [a.source, a.outcome])).toEqual([
      ['test/other', 'no_match'],
      ['test/spent', 'matched'],
    ]);
  });
  it('shows how far a failed pattern got and what it expected next', () => {
    const { attempts } = parser.explain('Spent Rs 50 from TEST SHOP on card 1234');
    const spent = attempts.find((a) => a.source === 'test/spent')!;
    expect(spent.outcome).toBe('no_match');
    expect(spent.matchedText).toBe('Spent Rs 50 ');
    expect(spent.expectedNext).toBe('at (?<counterparty>.+) on card (?<account>\\d{4})');
  });
  it('reports a pattern that matched a declined transaction', () => {
    const { result, attempts } = parser.explain('Spent Rs 50 at SHOP on card 1234 was declined');
    expect(result.ok).toBe(false);
    expect(attempts.at(-1)).toMatchObject({ source: 'test/spent', outcome: 'not_completed' });
  });
  it('tries nothing when the sender is unknown', () => {
    expect(parser.explain('Got Rs 5', { sender: 'XX-NOBANK' })).toMatchObject({
      result: { ok: false, reason: 'no_sender_match' },
      attempts: [],
    });
  });
});
