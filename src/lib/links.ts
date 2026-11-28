/**
 * Shareable links. WhatsApp only makes http(s) links tappable, so
 * upi:// and fairpay:// links are wrapped in a tiny static page
 * (web/ folder → GitHub Pages) that forwards to the right app.
 * Set EXPO_PUBLIC_WEB_BASE, e.g. https://<github-user>.github.io/fairpay
 */
const RAW_BASE = (process.env.EXPO_PUBLIC_WEB_BASE ?? '').trim().replace(/\/+$/, '');

export const webBase = (): string | null => (/^https:\/\//.test(RAW_BASE) ? RAW_BASE : null);

export function inviteUrl(code: string): string {
  const c = code.toUpperCase();
  const base = webBase();
  return base ? `${base}/join.html?code=${encodeURIComponent(c)}` : `fairpay://join/${c}`;
}

/** Tappable link that opens a UPI app with amount pre-filled */
export function upiPageUrl(upiLink: string, opts: { payee: string; amount: string; note?: string }): string {
  const base = webBase();
  if (!base) return upiLink;
  const q = new URLSearchParams({ u: upiLink, p: opts.payee, a: opts.amount });
  if (opts.note) q.set('n', opts.note.slice(0, 60));
  return `${base}/pay.html?${q.toString()}`;
}

/** Tappable link back into the app (e.g. "I've paid") */
export function appPageUrl(path: string): string {
  const base = webBase();
  const deep = `fairpay://${path.replace(/^\/+/, '')}`;
  return base ? `${base}/open.html?to=${encodeURIComponent(deep)}` : deep;
}

export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.fairpay.app';
