/** Keeps secondary UI copy brief without changing the underlying data. */
export const conciseCopy = (value: string | null | undefined, maxLength = 110): string => {
  const normalized = (value || '').replace(/\\s+/g, ' ').trim();
  if (!normalized) return '';
  const firstSentence = normalized.match(/^[\\s\\S]*?[.!?](?=\\s|$)/)?.[0] || normalized;
  const source = firstSentence.length <= maxLength ? firstSentence : normalized;
  if (source.length <= maxLength) return source;
  return `${source.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
};
