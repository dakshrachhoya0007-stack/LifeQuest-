/**
 * Cleanly formats dungeon boss HP and extreme exponential numbers without layout overflow.
 * - < 1,000,000: full precision with commas & up to 2 decimals (e.g. 100, 836, 6,988.96, 488,851.11)
 * - 1M to < 1e21: compact engineering suffixes (M, B, T, Qa, Qi, Sx)
 * - >= 1e21: concise scientific notation (e.g. 2.01e+93)
 */
export function formatDungeonHp(value: number | null | undefined): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '0';

  if (num < 1000) {
    const rounded = Math.round(num * 100) / 100;
    return Number.isInteger(rounded)
      ? String(rounded)
      : rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  if (num < 1_000_000) {
    const rounded = Math.round(num * 100) / 100;
    return Number.isInteger(rounded)
      ? rounded.toLocaleString('en-US')
      : rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  const suffixes: Array<[number, string]> = [
    [1e18, 'Qi'],
    [1e15, 'Qa'],
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
  ];

  if (num < 1e21) {
    for (const [threshold, suffix] of suffixes) {
      if (num >= threshold) {
        const scaled = num / threshold;
        const formatted = scaled >= 100 ? scaled.toFixed(1) : scaled.toFixed(2);
        return `${formatted}${suffix}`;
      }
    }
  }

  return num.toExponential(2);
}

/**
 * Formats compact integer/float values inside floating combat text or narrow HUD badges.
 */
export function formatCombatDamage(value: number | null | undefined): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num < 1000) return String(Math.round(num));
  return formatDungeonHp(num);
}
