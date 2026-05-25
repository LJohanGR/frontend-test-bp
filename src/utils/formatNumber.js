const MXN_FULL = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const NUM_FULL = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });

/**
 * Formats a number with compact suffixes based on magnitude:
 *   < 10 000      → full number (e.g. 9,500)
 *   ≥ 10 000      → "k"  with up to 1 decimal (e.g. 10.5k)
 *   ≥ 1 000 000   → "M"  with up to 2 decimals (e.g. 1.25M)
 *   ≥ 1 000 000 000 → "B" with up to 2 decimals (e.g. 2.1B)
 *
 * @param {number} value
 * @returns {string}
 */
export function formatCompact(value) {
  if (value == null || isNaN(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (abs >= 1_000_000_000) {
    const n = abs / 1_000_000_000;
    return `${sign}${+n.toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    const n = abs / 1_000_000;
    return `${sign}${+n.toFixed(2)}M`;
  }
  if (abs >= 10_000) {
    const n = abs / 1_000;
    return `${sign}${+n.toFixed(1)}k`;
  }
  return `${sign}${NUM_FULL.format(abs)}`;
}

/**
 * Same as formatCompact but prefixes the compact value with the MXN symbol ($).
 * For values >= 10 000 the Intl formatter is skipped to keep the suffix clean.
 *
 * @param {number} value
 * @returns {string}
 */
export function formatCurrencyCompact(value) {
  if (value == null || isNaN(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (abs >= 1_000_000_000) return `${sign}$${+(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000)     return `${sign}$${+(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000)        return `${sign}$${+(abs / 1_000).toFixed(1)}k`;

  return MXN_FULL.format(value);
}
