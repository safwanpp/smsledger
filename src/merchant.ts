/**
 * Turns a raw counterparty string into a cleaner display name.
 * TODO (roadmap #4): known-merchant map from templates/merchants.yaml + categories.
 */
export function cleanMerchant(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let s = raw.trim();

  // VPA like swiggy@ybl or john.doe@okhdfcbank -> keep the handle's local part
  const vpa = s.match(/^([A-Za-z0-9._-]+)@[A-Za-z0-9]+$/);
  if (vpa) s = vpa[1];

  s = s.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return undefined;

  return s
    .split(' ')
    .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}
