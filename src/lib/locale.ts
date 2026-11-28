/** Device region (e.g. "IN", "US") from the phone's locale, no extra package needed */
export function deviceRegion(): string {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale || '';
    const m = loc.match(/[-_]([A-Z]{2})\b/);
    if (m) return m[1];
  } catch {}
  return 'IN';
}
