import { describe, it, expect } from 'vitest';
import { Parser, cleanMerchant, compileMerchants, loadMerchants, resolveMerchant } from '../src/index.js';

const list = compileMerchants({
  categories: ['food', 'groceries', 'shopping'],
  gateways: ['payu', 'www'],
  merchants: [
    { name: 'Swiggy', category: 'food', match: ['swiggy', 'swiggystores'] },
    { name: 'Swiggy Instamart', category: 'groceries', match: ['swiggy instamart'] },
    { name: 'Amazon', category: 'shopping', match: ['amazon'] },
    { name: 'Amazon Pay', match: ['amazon pay'] },
  ],
});

describe('resolveMerchant', () => {
  it.each([
    ['SWIGGY', 'Swiggy'],
    ['SWIGGY LTD', 'Swiggy'],
    ['swiggystores@icici', 'Swiggy'],
    ['swiggy.orders@ybl', 'Swiggy'],
    ['PAYU*SWIGGY', 'Swiggy'],
    ['WWW.SWIGGY.IN', 'Swiggy'],
    ['600000000001 Swiggy', 'Swiggy'],
  ])('recognizes %s', (raw, name) => {
    expect(resolveMerchant(raw, list)).toEqual({ merchant: name, category: 'food' });
  });
  it('prefers the longest match', () => {
    expect(resolveMerchant('SWIGGY INSTAMART BLR', list)).toEqual({
      merchant: 'Swiggy Instamart',
      category: 'groceries',
    });
  });
  it('omits category when the merchant has none', () => {
    expect(resolveMerchant('AMAZON PAY INDIA', list)).toEqual({ merchant: 'Amazon Pay' });
  });
  it.each(['RAVI KUMAR', 'SWIGGYFAN STORES', 'TEA SHOP NEAR SWIGGY', 'ravi.swiggy@ybl'])(
    'does not guess for %s',
    (raw) => {
      const result = resolveMerchant(raw, list);
      expect(result).toEqual({ merchant: cleanMerchant(raw) });
    },
  );
});

describe('cleanMerchant', () => {
  it('drops a long ID before the name', () => {
    expect(cleanMerchant('600000000001 TEST SHOP')).toBe('Test Shop');
  });
  it('keeps a value that is only an ID', () => {
    expect(cleanMerchant('60000001')).toBe('60000001');
  });
});

describe('compileMerchants', () => {
  const base = { categories: ['food'], gateways: [] };
  it('rejects an unknown category', () => {
    expect(() =>
      compileMerchants({ ...base, merchants: [{ name: 'X', category: 'fod', match: ['x'] }] }),
    ).toThrow(/fod/);
  });
  it('rejects the same match text on two merchants', () => {
    expect(() =>
      compileMerchants({
        ...base,
        merchants: [
          { name: 'X', match: ['same'] },
          { name: 'Y', match: ['Same'] },
        ],
      }),
    ).toThrow(/same/);
  });
  it('rejects match text that could never match', () => {
    expect(() => compileMerchants({ ...base, merchants: [{ name: 'X', match: ['**'] }] })).toThrow(
      /X/,
    );
  });
});

describe('bundled merchants.yaml', () => {
  it('recognizes every merchant by its own match text', () => {
    const bundled = loadMerchants();
    expect(bundled.entries.length).toBeGreaterThan(0);
    for (const e of bundled.entries) {
      expect(resolveMerchant(e.words.join(' '), bundled)?.merchant).toBe(e.name);
    }
  });
  it('does not confuse similar names', () => {
    const bundled = loadMerchants();
    for (const raw of ['INDIGO PAINTS', 'APPLE TREE CAFE', 'OLA RAVI', 'AIRTEL PAYMENTS BANK']) {
      expect(resolveMerchant(raw, bundled)?.category).toBeUndefined();
    }
  });
  it('adds merchant and category to parsed transactions', () => {
    const r = new Parser().parse(
      'Rs.320.00 spent on HDFC Bank Card XX4321 at ZOMATO LTD on 11-12-2026',
    );
    expect(r).toMatchObject({
      ok: true,
      transaction: { counterparty: 'ZOMATO LTD', merchant: 'Zomato', category: 'food' },
    });
  });
});
