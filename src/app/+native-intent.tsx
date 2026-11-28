/**
 * Maps incoming fairpay:// links to real screens. Without this Expo Router
 * looks for routes like /join/ABC123, which don't exist.
 * Docs: https://docs.expo.dev/router/advanced/native-intent.md
 *
 * `path` may be a full URL or a bare path, so match on the text itself.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    const invite = path.match(/(?:^|\/)join\/([A-Za-z0-9]{4,12})(?:[/?#]|$)/i);
    if (invite) return `/join?code=${invite[1].toUpperCase()}`;

    const paid = path.match(/(?:^|\/)payment-complete\?([^#]*)/i);
    if (paid) {
      const q = new URLSearchParams(paid[1]);
      const tripId = q.get('tripId');
      const expenseId = q.get('expenseId');
      const memberId = q.get('memberId');
      if (!tripId || !expenseId || !memberId) return '/';
      return (
        `/trip/${encodeURIComponent(tripId)}` +
        `?confirmPayment=${encodeURIComponent(expenseId)}&memberId=${encodeURIComponent(memberId)}`
      );
    }

    // sign-in links: the root layout reads the tokens, so just show home
    if (path.includes('auth/callback') || path.includes('access_token=')) return '/';

    return path;
  } catch {
    return '/';
  }
}
