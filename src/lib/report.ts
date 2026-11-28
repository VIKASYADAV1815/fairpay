import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Asset } from 'expo-asset';
import { readAsStringAsync, EncodingType } from 'expo-file-system/legacy';
import type { Trip } from '@/store/trips';
import { memberPayMethod, tripTotal } from '@/store/trips';
import { computeBalances, minimizeTransfers } from '@/lib/settle';
import { formatMoney, getCurrency } from '@/lib/currency';
import { useAuthStore } from '@/store/auth';
import { PAYMENT_PNGS } from '@/lib/paymentIconData';

/* ═══ Official High-Resolution Payment Brand PNG Images ═══ */
function payIcon(rail?: string, sz = 14): string {
  const r = (rail || '').toLowerCase();
  let src = '';
  if (r.includes('whatsapp')) src = PAYMENT_PNGS.whatsapp;
  else if (r.includes('phonepe') || r === 'phone_pe') src = PAYMENT_PNGS.phonepe;
  else if (r.includes('gpay') || r.includes('google')) src = PAYMENT_PNGS.gpay;
  else if (r.includes('paytm')) src = PAYMENT_PNGS.paytm;
  else if (r.includes('paypal')) src = PAYMENT_PNGS.paypal;
  else if (r.includes('upi')) src = PAYMENT_PNGS.upi;

  if (src) {
    return `<img src="${src}" style="height:${sz}px;max-width:${Math.round(sz * 2.2)}px;object-fit:contain;vertical-align:middle;display:inline-block;margin-right:4px" />`;
  }

  // Bank fallback
  return `<svg width="${sz}" height="${sz}" viewBox="0 0 32 32" style="vertical-align:middle;margin-right:4px"><circle cx="16" cy="16" r="15.5" fill="#F2F2F7" stroke="#E5E5EA" stroke-width="1"/><path d="M16 8l9 6H7l9-6z" fill="#000"/><rect x="8" y="15" width="16" height="1.8" rx="0.6" fill="#000"/><rect x="9.5" y="17.2" width="2" height="7" rx="0.5" fill="#8E8E93"/><rect x="15" y="17.2" width="2" height="7" rx="0.5" fill="#8E8E93"/><rect x="20.5" y="17.2" width="2" height="7" rx="0.5" fill="#8E8E93"/><rect x="8" y="24.5" width="16" height="2" rx="0.6" fill="#000"/></svg>`;
}

function getPayRailLabel(rail?: string): string {
  const r = (rail || '').toLowerCase();
  if (r.includes('whatsapp')) return 'WhatsApp';
  if (r.includes('phonepe')) return 'PhonePe';
  if (r.includes('gpay') || r.includes('google')) return 'GPay';
  if (r.includes('paytm')) return 'Paytm';
  if (r.includes('paypal')) return 'PayPal';
  if (r.includes('venmo')) return 'Venmo';
  if (r.includes('cash')) return 'Cash App';
  if (r.includes('upi')) return 'UPI';
  return 'Bank / Cash';
}

function getTripMessage(trip: Trip, done: boolean): string {
  const n = trip.members.length;
  const t = trip.name;
  if (done) {
    const m = [
      `${t} — all squared up! Zero drama, zero dues.`,
      `${t} wrapped up beautifully. ${n} friends, zero friction.`,
      `All settled for ${t}! Money managed, memories kept.`,
      `${t} — Fairpay made it effortless for all ${n} of you.`,
    ];
    return m[t.length % m.length];
  }
  const m = [
    `${t} — settle up in 1 tap on WhatsApp & UPI.`,
    `${n} friends, 1 group, zero hassle. Settle ${t} now.`,
    `Fairpay simplified ${t} for ${n} people. Time to settle!`,
    `${t} expenses tracked. 1-tap settlement awaits.`,
  ];
  return m[t.length % m.length];
}

/* ═══ Circular Cash Orbit Brand Mark for PDF Reports ═══ */
function pdfCashOrbitSvg(size = 20, whiteFill = '#000000', limeFill = '#B2FF24'): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 120 120" fill="none" style="vertical-align:middle;display:inline-block"><path d="M 99.2 31.4 L 92.9 24.0 L 86.5 18.7 L 85.4 18.4 L 84.3 17.2 L 78.3 13.9 L 77.6 13.9 L 76.1 12.7 L 74.2 12.0 L 73.1 12.0 L 70.1 13.9 L 68.6 14.2 L 66.7 15.7 L 64.9 16.5 L 62.6 18.4 L 61.5 18.7 L 60.0 20.2 L 58.5 21.0 L 53.6 25.1 L 46.6 32.2 L 42.8 36.7 L 39.8 40.8 L 39.5 41.9 L 37.6 44.1 L 33.9 50.8 L 33.1 53.1 L 32.0 54.6 L 33.1 55.7 L 33.1 56.1 L 46.6 69.2 L 49.5 65.0 L 54.4 59.4 L 58.1 56.5 L 59.3 55.0 L 60.4 54.6 L 62.2 52.7 L 65.6 50.5 L 74.2 46.0 L 80.2 43.8 L 81.7 43.8 L 85.8 42.3 L 94.4 41.1 L 104.5 41.5 L 103.3 38.5 Z" fill="${limeFill}" /><path d="M 101.8 46.4 L 98.8 46.0 L 95.9 46.0 L 95.5 46.4 L 93.2 46.4 L 94.4 48.6 L 96.2 56.1 L 96.2 68.4 L 95.5 71.8 L 93.6 77.7 L 89.5 85.6 L 86.1 89.7 L 81.7 94.2 L 79.8 95.7 L 75.3 98.7 L 70.1 101.3 L 66.0 102.4 L 66.4 103.1 L 70.8 102.4 L 74.2 100.9 L 76.4 100.5 L 81.7 97.9 L 88.0 93.4 L 93.6 87.8 L 97.7 82.2 L 97.7 81.5 L 100.0 77.7 L 101.5 74.4 L 103.7 64.7 L 104.1 60.2 L 103.7 53.8 Z" fill="${limeFill}" /><path d="M 86.9 64.7 L 72.7 50.8 L 69.3 55.7 L 62.6 62.8 L 55.5 68.4 L 47.7 72.9 L 42.4 75.1 L 33.5 77.7 L 24.5 78.9 L 15.2 78.5 L 17.8 84.1 L 21.2 89.3 L 24.1 93.1 L 29.0 97.9 L 31.2 99.8 L 36.8 103.5 L 44.3 107.3 L 46.6 107.6 L 48.0 106.5 L 49.5 106.1 L 52.2 104.6 L 60.0 99.4 L 66.7 93.8 L 71.6 88.9 L 77.2 82.2 L 81.3 76.2 L 83.9 71.8 L 86.9 65.8 Z" fill="${whiteFill}" /><path d="M 55.1 16.9 L 52.5 16.9 L 46.6 18.4 L 41.7 20.2 L 38.0 22.1 L 32.0 26.2 L 25.3 32.9 L 23.0 35.9 L 18.9 43.8 L 17.0 49.4 L 15.9 55.7 L 15.9 65.0 L 16.7 69.9 L 17.8 73.3 L 20.0 73.3 L 20.4 73.6 L 24.5 73.6 L 24.9 73.3 L 25.6 73.3 L 25.6 72.5 L 24.9 71.0 L 23.8 67.3 L 23.0 63.5 L 22.6 59.1 L 23.0 51.6 L 24.1 46.7 L 25.6 42.3 L 28.6 36.3 L 32.4 31.1 L 38.0 25.4 L 40.9 23.2 L 48.0 19.1 L 54.0 16.9 Z" fill="${whiteFill}" /></svg>`;
}

/* ═══ Load iPhone frame as base64 ═══ */
async function loadPhoneFrame(): Promise<string> {
  try {
    const asset = Asset.fromModule(require('@/assets/Transparent iPhone Frame Mockup.png'));
    await asset.downloadAsync();
    if (asset.localUri) {
      const b64 = await readAsStringAsync(asset.localUri, {
        encoding: EncodingType.Base64,
      });
      return `data:image/png;base64,${b64}`;
    }
  } catch (e) {
    console.log('[Report] Could not load phone frame:', e);
  }
  return '';
}

/* ═══ Fetch image and convert to base64 data URI ═══ */
async function fetchImageBase64(url: string, timeoutMs = 2500): Promise<string> {
  try {
    if (url.startsWith('data:')) return url;
    if (url.startsWith('file://') || url.startsWith('content://') || url.startsWith('/')) {
      const b64 = await readAsStringAsync(url, { encoding: EncodingType.Base64 });
      const mime = url.toLowerCase().includes('.png') ? 'image/png' : 'image/jpeg';
      return `data:${mime};base64,${b64}`;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return '';
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else resolve('');
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

/* ═══ Load user & member profile avatars ═══ */
async function loadMemberAvatars(
  members: Trip['members'],
): Promise<{ memberAvatars: Record<string, string>; userAvatar: string | null }> {
  const authState = useAuthStore.getState();
  const authUser = authState.user;
  const authName = (authState.name || '').trim().toLowerCase();

  let currentUserAvatarUrl: string | undefined = authState.avatar || authUser?.avatar;
  if (!currentUserAvatarUrl) {
    try {
      const session = authState.session;
      const meta = session?.user?.user_metadata;
      currentUserAvatarUrl = meta?.avatar_url || meta?.picture;
    } catch {
      // ignore
    }
  }

  let loadedUserAvatar: string | null = null;
  if (currentUserAvatarUrl) {
    try {
      loadedUserAvatar = await fetchImageBase64(currentUserAvatarUrl, 2000);
    } catch {
      loadedUserAvatar = currentUserAvatarUrl;
    }
  }

  const memberAvatars: Record<string, string> = {};

  await Promise.all(
    members.slice(0, 5).map(async (m) => {
      const mNameLower = m.name.trim().toLowerCase();
      const isCurrentUser =
        mNameLower === 'you' ||
        (authName && mNameLower === authName) ||
        (authUser?.name && mNameLower === authUser.name.trim().toLowerCase()) ||
        (authUser?.id && m.id === authUser.id);

      if (isCurrentUser && loadedUserAvatar) {
        memberAvatars[m.id] = loadedUserAvatar;
        return;
      }

      const customAvatar = (m as any).avatar || (m as any).photoUrl;
      const targetUrl =
        customAvatar ||
        (isCurrentUser && currentUserAvatarUrl
          ? currentUserAvatarUrl
          : `https://i.pravatar.cc/150?u=${encodeURIComponent(m.id || m.name)}`);

      try {
        const b64 = await fetchImageBase64(targetUrl, 2000);
        memberAvatars[m.id] = b64;
      } catch {
        memberAvatars[m.id] = targetUrl;
      }
    }),
  );

  // If currentUser is present but couldn't be matched by exact name, assign to first member or user member
  if (loadedUserAvatar && members.length > 0) {
    const hasUserMapped = members.some((m) => memberAvatars[m.id] === loadedUserAvatar);
    if (!hasUserMapped) {
      memberAvatars[members[0].id] = loadedUserAvatar;
    }
  }

  return {
    memberAvatars,
    userAvatar: loadedUserAvatar,
  };
}

/* ═══ Upload local receipt to get a clickable public https:// URL for the PDF ═══ */
async function getPublicReceiptUrl(uri: string, b64?: string): Promise<string> {
  if (uri.startsWith('http://') || uri.startsWith('https://')) {
    return uri;
  }
  try {
    const formData = new FormData();
    if (b64 && b64.startsWith('data:')) {
      const parts = b64.split(',');
      const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
      const binary = atob(parts[1]);
      const array = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        array[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([array], { type: mime });
      formData.append('file', blob, 'receipt.jpg');
    } else {
      formData.append('file', {
        uri,
        type: 'image/jpeg',
        name: 'receipt.jpg',
      } as any);
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch('https://tmpfiles.org/api/v1/upload', {
      method: 'POST',
      body: formData,
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const json = await res.json();
    if (json?.data?.url) {
      return json.data.url.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
    }
  } catch (err) {
    console.log('[Report] Could not upload receipt link:', err);
  }
  return uri;
}

export async function shareTripPdf(trip: Trip) {
  const currency = trip.currency ?? 'INR';
  const sym = getCurrency(currency).symbol;
  const total = tripTotal(trip);
  const balances = computeBalances(trip.members, trip.expenses, trip.paidTransfers);
  const transfers = minimizeTransfers(balances);
  const now = new Date();
  const fDate = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const fTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const avg = trip.members.length > 0 ? total / trip.members.length : 0;
  const done = transfers.length === 0 || transfers.every((t) => t.amount <= 0.01);
  const pendingAmt = transfers.reduce((a, t) => a + t.amount, 0);
  const msg = getTripMessage(trip, done);

  // Pre-fetch receipt thumbnails & clickable public URLs
  const receiptExpenses = trip.expenses.filter((e) => !!e.receiptUri);
  const receiptCount = receiptExpenses.length;
  const receiptThumbnails: Record<string, string> = {};
  const receiptHttpUrls: Record<string, string> = {};

  // Load phone mockup frame, member avatars, and receipt thumbnails concurrently
  const [phoneImg, avatarData] = await Promise.all([
    loadPhoneFrame(),
    loadMemberAvatars(trip.members),
    Promise.all(
      receiptExpenses.map(async (e) => {
        try {
          const b64 = await fetchImageBase64(e.receiptUri!, 2000);
          receiptThumbnails[e.id] = b64;
          const httpUrl = await getPublicReceiptUrl(e.receiptUri!, b64);
          receiptHttpUrls[e.id] = httpUrl;
        } catch {
          // ignore
        }
      }),
    ),
  ]);

  const totalPages = 2 + (receiptExpenses.length > 0 ? Math.ceil(receiptExpenses.length / 2) : 0);

  // ── Build Receipts Appendix Pages (High-Res Large View, Pure Apple Minimalism) ──
  const receiptPages: string[] = [];
  const RECEIPT_PER_PAGE = 2;
  for (let p = 0; p < receiptExpenses.length; p += RECEIPT_PER_PAGE) {
    const pageExpenses = receiptExpenses.slice(p, p + RECEIPT_PER_PAGE);
    const pageNum = 3 + Math.floor(p / RECEIPT_PER_PAGE);

    const cards = pageExpenses.map((e) => {
      const payer = trip.members.find((m) => m.id === e.paidById);
      const pName = payer?.name || 'Member';
      const dt = e.createdAt ? new Date(e.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : fDate;
      const rThumb = receiptThumbnails[e.id];
      const directUrl = receiptHttpUrls[e.id] || (e.receiptUri?.startsWith('http') ? e.receiptUri : undefined);
      const isValidImage = rThumb && (rThumb.startsWith('data:image') || rThumb.startsWith('http'));

      const imageHtml = isValidImage
        ? `<div style="text-align:center;background-color:#F2F2F7;border-radius:10px;padding:12px;min-height:170px;max-height:280px;display:flex;align-items:center;justify-content:center;overflow:hidden">
            <img src="${rThumb}" style="max-height:260px;max-width:100%;object-fit:contain;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,0.06)" />
          </div>`
        : `<div style="text-align:center;background-color:#F9F9FB;border-radius:10px;padding:28px 16px;color:#8E8E93">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#8E8E93" stroke-width="1.3" style="display:inline-block;margin-bottom:6px">
              <rect x="3" y="3" width="18" height="18" rx="4"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <path d="M21 15l-5-5L5 21"/>
            </svg>
            <div style="font-size:9.5px;font-weight:400;color:#3A3A3C">Receipt Archived with Expense</div>
            <div style="font-size:7.5px;color:#8E8E93;margin-top:2px">Stored in local trip ledger · ${esc(dt)}</div>
          </div>`;

      return `
        <div id="receipt-${e.id}" style="background-color:#FFFFFF;border:0.5px solid rgba(0,0,0,0.08);border-radius:12px;padding:12px 14px;margin-bottom:12px;page-break-inside:avoid;box-shadow:0 1px 4px rgba(0,0,0,0.02)">
          <table style="width:100%;margin-bottom:8px"><tr>
            <td style="vertical-align:middle">
              <div style="display:table">
                <div style="display:table-cell;vertical-align:middle">
                  <span style="font-size:13px;font-weight:600;color:#000;letter-spacing:-0.2px">${esc(e.title)}</span>
                </div>
                ${e.tag ? `<div style="display:table-cell;vertical-align:middle;padding-left:8px"><span style="display:inline-block;background-color:#F2F2F7;color:#3A3A3C;padding:1.5px 6px;border-radius:4px;font-size:7.5px;font-weight:500">${esc(e.tag)}</span></div>` : ''}
              </div>
              <div style="font-size:8px;color:#8E8E93;margin-top:2px;font-weight:300">
                Paid by <b style="color:#000;font-weight:500">${esc(pName)}</b> &nbsp;&middot;&nbsp; ${dt}
              </div>
            </td>
            <td style="vertical-align:middle;text-align:right">
              <div style="font-size:15px;font-weight:300;color:#000;letter-spacing:-0.5px">${esc(formatMoney(e.amount, e.currency))}</div>
              ${directUrl ? `<a href="${directUrl}" target="_blank" style="font-size:7.5px;color:#007AFF;text-decoration:none;font-weight:500;display:inline-block;margin-top:2px">View Online &#x2197;</a>` : ''}
            </td>
          </tr></table>
          ${imageHtml}
        </div>
      `;
    }).join('');

    receiptPages.push(`
      <div class="page white" style="padding:22px 30px 14px">
        <table style="width:100%;margin-bottom:8px"><tr>
          <td style="vertical-align:top">
            <div style="display:table;margin-bottom:4px">
              <div style="display:table-cell;vertical-align:middle;padding-right:8px">
                ${pdfCashOrbitSvg(20, '#000000', '#B2FF24')}
              </div>
              <div style="display:table-cell;vertical-align:middle">
                <div style="font-size:18px;color:#000;letter-spacing:-0.4px;line-height:1"><span style="font-weight:300">fair</span><span style="font-weight:800">pay</span></div>
              </div>
              <div style="display:table-cell;vertical-align:middle;padding-left:8px">
                <span style="display:inline-block;background-color:#B2FF24;color:#000;padding:2px 7px;border-radius:4px;font-size:7.5px;font-weight:600;letter-spacing:0.02em">Receipts Appendix</span>
              </div>
            </div>
            <div style="font-size:7.5px;color:#8E8E93;font-weight:300">
              Ref: <b style="color:#000;font-weight:500">FP-${esc(trip.inviteCode)}</b> &nbsp;&middot;&nbsp; Itemized audit receipts for <b style="color:#000;font-weight:500">${esc(trip.name)}</b>
            </div>
          </td>
          <td style="vertical-align:top;text-align:right">
            <div style="font-size:16px;font-weight:300;color:#000;letter-spacing:-0.4px;margin-bottom:2px">${esc(trip.name)}</div>
            <div style="font-size:7.5px;color:#8E8E93;font-weight:300">
              Page ${pageNum} of ${totalPages} &nbsp;&middot;&nbsp; ${fDate}
            </div>
          </td>
        </tr></table>
        <div style="height:1px;background-color:#E5E5EA;margin-bottom:12px"></div>

        ${cards}

        <div style="position:absolute;bottom:0;left:0;right:0;width:100%;background-color:#F2F2F7;border-top:1px solid #E5E5EA" class="fill">
          <table style="width:100%"><tr>
            <td style="padding:8px 30px;font-size:7.5px;color:#8E8E93;vertical-align:middle;font-weight:300">
              Powered by <b style="color:#000;font-weight:700">Fairpay</b> &nbsp;&middot;&nbsp; Page ${pageNum} of ${totalPages} &nbsp;&middot;&nbsp; ${fDate}
            </div>
            <td style="padding:8px 30px;text-align:right;font-size:7.5px;color:#8E8E93;vertical-align:middle;font-weight:300">
              <b style="color:#000;font-weight:500">${esc(trip.name)}</b> &nbsp;&middot;&nbsp; fairpay.app
            </td>
          </tr></table>
        </div>
      </div>
    `);
  }

  // ── Build expense rows ──
  const expRows = trip.expenses.map((e, i) => {
    const payer = trip.members.find((m) => m.id === e.paidById);
    const pName = payer?.name || 'Member';
    const pm = payer ? memberPayMethod(payer) : undefined;
    const dt = e.createdAt ? new Date(e.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : fDate;
    const sc = e.splits?.length || trip.members.length || 1;
    const sa = sc > 0 ? e.amount / sc : e.amount;
    const bg = i % 2 === 0 ? '#FFFFFF' : '#F9F9F9';
    const rThumb = receiptThumbnails[e.id];
    const receiptLink = `#receipt-${e.id}`;
    const isValidThumb = rThumb && (rThumb.startsWith('data:image') || rThumb.startsWith('http'));
    const receiptHtml = e.receiptUri
      ? ` <a href="${receiptLink}" style="text-decoration:none;display:inline-block;vertical-align:middle"><span style="display:inline-block;background-color:#EFEFF4;color:#1C1C1E;padding:2px 6px;border-radius:4px;font-size:7.5px;font-weight:500;margin-top:2px;vertical-align:middle;cursor:pointer">${isValidThumb ? `<img src="${rThumb}" style="width:11px;height:11px;border-radius:2px;object-fit:cover;vertical-align:middle;margin-right:3px;display:inline-block" />` : ''}&#x1F4CE; Receipt</span></a>`
      : '';
    return `<tr>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;color:#3A3A3C;font-size:9.5px;white-space:nowrap">${esc(dt)}</td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;font-size:9.5px"><span style="color:#000;font-weight:400">${esc(e.title)}</span>${e.tag ? `<br><span style="font-size:7px;color:#8E8E93;background-color:#F2F2F7;padding:1px 5px;border-radius:3px;display:inline-block;margin-top:2px">${esc(e.tag)}</span>` : ''}${e.recurring ? ` <span style="font-size:7px;color:#92400E;background:#FEF3C7;padding:1px 4px;border-radius:3px;font-weight:400">recurring</span>` : ''}${receiptHtml}</td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;font-size:9.5px"><span style="display:inline-block;background-color:#B2FF24;color:#000;padding:2px 7px;border-radius:4px;font-size:8.5px;font-weight:400" class="green">${pm ? payIcon(pm.rail, 11) : ''}${esc(pName)}</span></td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;text-align:right;font-size:10.5px"><span style="color:#000;font-weight:400">${esc(formatMoney(e.amount, e.currency))}</span></td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;text-align:right;font-size:8.5px;color:#8E8E93">${esc(formatMoney(sa, e.currency))}/ea</td>
    </tr>`;
  }).join('');

  // ── Build balance rows ──
  const balRows = balances.map((b, i) => {
    const m = trip.members.find((p) => p.id === b.memberId);
    const method = m ? memberPayMethod(m) : undefined;
    const bg = i % 2 === 0 ? '#FFFFFF' : '#F9F9F9';
    const clr = b.net > 0.01 ? '#1A7D35' : b.net < -0.01 ? '#C0392B' : '#8E8E93';
    const lbl = b.net > 0.01 ? 'gets back' : b.net < -0.01 ? 'owes' : 'settled';
    const lbl_bg = b.net > 0.01 ? '#D4EDDA' : b.net < -0.01 ? '#FAE0DD' : '#F2F2F7';
    const lbl_clr = b.net > 0.01 ? '#1A7D35' : b.net < -0.01 ? '#C0392B' : '#8E8E93';
    return `<tr>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;font-size:9.5px"><span style="color:#000;font-weight:400">${esc(b.name)}</span></td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;text-align:right;font-size:10.5px;font-weight:400;color:${clr}">${esc(formatMoney(b.net, currency))}</td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;font-size:8.5px"><span style="display:inline-block;background-color:${lbl_bg};color:${lbl_clr};padding:2px 6px;border-radius:4px;font-weight:400;font-size:8px">${lbl}</span></td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;font-size:8.5px">${method ? `${payIcon(method.rail, 12)}<span style="font-family:monospace;color:#000;font-size:8px;font-weight:400">${esc(getPayRailLabel(method.rail))}: ${esc(method.handle)}</span>` : '<span style="color:#C7C7CC">—</span>'}</td>
    </tr>`;
  }).join('');

  // ── Build settlement rows ──
  const setRows = transfers.map((t, i) => {
    const to = trip.members.find((m) => m.name === t.toName);
    const pm = to ? memberPayMethod(to) : undefined;
    const handle = pm?.handle || to?.upiId || '';
    const rl = getPayRailLabel(pm?.rail);
    const icon = payIcon(pm?.rail || 'bank', 12);
    const bg = i % 2 === 0 ? '#FFFFFF' : '#F9F9F9';
    return `<tr>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;font-size:9.5px;color:#C0392B;font-weight:400">${esc(t.fromName)}</td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;font-size:9.5px;color:#1A7D35;font-weight:400">${esc(t.toName)}</td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;text-align:right;font-size:10.5px;font-weight:400;color:#000">${esc(formatMoney(t.amount, currency))}</td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;font-size:8.5px">${icon}<span style="font-weight:400;color:#000;font-size:8.5px">${esc(rl)}</span>${handle ? ` <span style="font-family:monospace;color:#8E8E93;font-size:7.5px">${esc(handle)}</span>` : ''}</td>
      <td style="background-color:${bg};padding:7px 12px;border-bottom:1px solid #E5E5EA;text-align:center"><span style="display:inline-block;background-color:#B2FF24;color:#000;padding:2px 6px;border-radius:4px;font-size:7px;font-weight:400" class="green">pending</span></td>
    </tr>`;
  }).join('');

  // ── Mockup member circles with real avatars ──
  const circles = trip.members.slice(0, 5).map((m) => {
    const avatarSrc = avatarData.memberAvatars[m.id];
    if (avatarSrc) {
      return `<img src="${avatarSrc}" alt="${esc(m.name)}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:2px solid #0A0A0A;margin-right:-5px;display:inline-block;vertical-align:middle" />`;
    }
    const ini = m.name.charAt(0).toUpperCase();
    const hue = (m.name.charCodeAt(0) * 37) % 360;
    return `<div style="display:inline-block;width:28px;height:28px;border-radius:50%;background:hsl(${hue},55%,38%);color:#fff;text-align:center;line-height:28px;font-size:11px;font-weight:500;border:2px solid #0A0A0A;margin-right:-5px;vertical-align:middle">${ini}</div>`;
  }).join('');
  const extraM = trip.members.length > 5 ? `<div style="display:inline-block;width:28px;height:28px;border-radius:50%;background:#222;color:#B2FF24;text-align:center;line-height:28px;font-size:9.5px;font-weight:500;border:2px solid #0A0A0A;margin-right:-5px;vertical-align:middle">+${trip.members.length - 5}</div>` : '';

  // ── Mockup settlement lines ──
  const mockSettle = transfers.slice(0, 3).map((t) =>
    `<div style="display:table;width:100%;padding:3px 0;border-bottom:1px solid #3A3A3C">
      <div style="display:table-cell;color:#FF6B6B;font-weight:400;font-size:9.5px">${esc(t.fromName)}</div>
      <div style="display:table-cell;text-align:center;color:#8E8E93;width:16px;font-size:9.5px">&rarr;</div>
      <div style="display:table-cell;color:#34C759;font-weight:400;font-size:9.5px">${esc(t.toName)}</div>
      <div style="display:table-cell;text-align:right;color:#FFFFFF;font-weight:400;font-size:9.5px">${esc(formatMoney(t.amount, currency))}</div>
    </div>`
  ).join('');

  // ── Mockup recent expense lines ──
  const mockExpenses = trip.expenses.slice(0, 2).map((e) => {
    const payer = trip.members.find((m) => m.id === e.paidById);
    const pName = payer?.name || 'Member';
    const rThumb = receiptThumbnails[e.id];
    const receiptLink = receiptHttpUrls[e.id] || (e.receiptUri?.startsWith('http') ? e.receiptUri : '#');
    const receiptMockHtml = e.receiptUri
      ? ` <a href="${receiptLink}" target="_blank" style="text-decoration:none;display:inline-block;vertical-align:middle"><span style="display:inline-block;font-size:7px;background-color:#2C2C2E;border:0.5px solid #3A3A3C;color:#B2FF24;padding:0.5px 4px;border-radius:3px;vertical-align:middle;cursor:pointer">${rThumb ? `<img src="${rThumb}" style="width:9px;height:9px;border-radius:2px;object-fit:cover;vertical-align:middle;margin-right:2px;display:inline-block" />` : ''}&#x1F4CE; Receipt</span></a>`
      : '';
    return `<div style="display:table;width:100%;padding:3px 0;border-bottom:1px solid #3A3A3C">
      <div style="display:table-cell;vertical-align:middle">
        <div style="color:#FFFFFF;font-weight:400;font-size:9px">
          ${esc(e.title)}${receiptMockHtml}
        </div>
        <div style="color:#8E8E93;font-size:7px;font-weight:300">Paid by ${esc(pName)}${e.tag ? ` &middot; ${esc(e.tag)}` : ''}</div>
      </div>
      <div style="display:table-cell;vertical-align:middle;text-align:right">
        <div style="color:#FFFFFF;font-weight:400;font-size:9px">${esc(formatMoney(e.amount, e.currency))}</div>
      </div>
    </div>`;
  }).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<title>${esc(trip.name)} — Fairpay</title>
<style>
@page {
  size: 595pt 842pt;
  margin: 0;
}
* {
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
  box-sizing: border-box;
}
html, body {
  width: 595pt;
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif;
  color: #111111;
  background: #FFFFFF;
  line-height: 1.4;
  font-size: 10px;
  font-weight: 400;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}
b, strong { font-weight: 600; }
table { border-collapse: collapse; }
.fill { background-color: #F2F2F7 !important; -webkit-print-color-adjust: exact !important; }
.white { background-color: #FFFFFF !important; -webkit-print-color-adjust: exact !important; }
.green { background-color: #B2FF24 !important; -webkit-print-color-adjust: exact !important; }
.th-fill { background-color: #F2F2F7 !important; -webkit-print-color-adjust: exact !important; }
.sep { background-color: #E5E5EA !important; -webkit-print-color-adjust: exact !important; }
.row-alt { background-color: #F9F9F9 !important; -webkit-print-color-adjust: exact !important; }
.page2bg { background-color: #F2F2F7 !important; -webkit-print-color-adjust: exact !important; }
.phonebg { background-color: #1C1C1E !important; -webkit-print-color-adjust: exact !important; }
.phonegreen { background-color: #B2FF24 !important; -webkit-print-color-adjust: exact !important; }
.phonedark { background-color: #2C2C2E !important; -webkit-print-color-adjust: exact !important; }
.hdgray { background-color: #E8E8ED !important; -webkit-print-color-adjust: exact !important; }

/* Strictly 820pt container — leaves safety margin under 842pt A4 limit, preventing blank overflow pages */
.page {
  width: 595pt;
  height: 820pt;
  max-height: 820pt;
  position: relative;
  page-break-after: always;
  break-after: page;
  page-break-inside: avoid;
  break-inside: avoid;
  overflow: hidden;
  box-sizing: border-box;
  background-color: #FFFFFF;
}
.page-2 {
  width: 595pt;
  height: 820pt;
  max-height: 820pt;
  position: relative;
  page-break-before: auto;
  break-before: auto;
  page-break-after: avoid;
  break-after: avoid;
  page-break-inside: avoid;
  break-inside: avoid;
  overflow: hidden;
  box-sizing: border-box;
  background-color: #F2F2F7 !important;
}
</style></head><body>

<!-- ═══════ PAGE 1: STATEMENT ═══════ -->
<div class="page white">

  <div style="padding:22px 30px 0 30px">

    <!-- HEADER (BOLD LOGO + POLISHED TYPO) -->
    <table style="width:100%"><tr>
      <td style="vertical-align:top">
        <div style="display:table;margin-bottom:5px">
          <div style="display:table-cell;vertical-align:middle;padding-right:9px">
            ${pdfCashOrbitSvg(24, '#000000', '#B2FF24')}
          </div>
          <div style="display:table-cell;vertical-align:middle">
            <div style="font-size:24px;color:#000;letter-spacing:-0.5px;line-height:1"><span style="font-weight:300">fair</span><span style="font-weight:800">pay</span></div>
          </div>
          <div style="display:table-cell;vertical-align:middle;padding-left:10px">
            <span style="display:inline-block;background-color:#F2F2F7;color:#3A3A3C;padding:2px 8px;border-radius:4px;font-size:7.5px;font-weight:500;letter-spacing:0.02em">Statement</span>
          </div>
        </div>
        <div style="font-size:8px;color:#8E8E93;line-height:1.6;font-weight:300">
          Ref: <b style="color:#000;font-weight:500">FP-${esc(trip.inviteCode)}</b> &nbsp;&middot;&nbsp; ${fDate} at ${fTime} &nbsp;&middot;&nbsp; fairpay.app
        </div>
      </td>
      <td style="vertical-align:top;text-align:right">
        <div style="font-size:20px;font-weight:300;color:#000;letter-spacing:-0.5px;margin-bottom:3px">${esc(trip.name)}</div>
        <div style="font-size:8px;color:#8E8E93;line-height:1.6;font-weight:300">
          Trip Code: <span style="display:inline-block;background-color:#B2FF24;color:#000;padding:1px 6px;border-radius:4px;font-size:8px;font-weight:500" class="green">${esc(trip.inviteCode)}</span>
          &nbsp;&middot;&nbsp; Currency: <b style="color:#000;font-weight:500">${currency} (${sym})</b>
        </div>
        <div style="font-size:8px;color:#8E8E93;line-height:1.6;font-weight:300">
          Members (${trip.members.length}): <span style="color:#000;font-weight:400">${trip.members.map((m) => esc(m.name)).join(', ')}</span>
        </div>
      </td>
    </tr></table>

  </div>

  <div style="height:1px;background-color:#E5E5EA;margin-top:10px" class="sep"></div>

  <!-- SUMMARY CARDS (BORDER-FREE, SOFT RADIUS) -->
  <table style="width:100%;background-color:#F2F2F7" class="fill"><tr><td style="padding:10px 30px">
    <table style="width:100%;border-spacing:8px;border-collapse:separate"><tr>
      <td style="background-color:#E8E8ED;border-radius:8px;padding:9px 13px;vertical-align:top;width:25%" class="hdgray">
        <div style="font-size:7px;font-weight:500;color:#8E8E93;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:3px">Total Spent</div>
        <div style="font-size:18px;font-weight:300;color:#000;letter-spacing:-0.6px;margin-bottom:2px">${esc(formatMoney(total, currency))}</div>
        <div style="height:1px;background-color:rgba(0,0,0,0.06);margin-bottom:3px"></div>
        <div style="font-size:7.5px;color:#8E8E93;font-weight:300">${trip.expenses.length} expense(s)${receiptCount > 0 ? ` &middot; ${receiptCount} with receipt` : ''}</div>
      </td>
      <td style="background-color:#FFFFFF;border-radius:8px;padding:9px 13px;vertical-align:top;width:25%" class="white">
        <div style="font-size:7px;font-weight:500;color:#8E8E93;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:3px">Per Person</div>
        <div style="font-size:18px;font-weight:300;color:#000;letter-spacing:-0.6px;margin-bottom:2px">${esc(formatMoney(avg, currency))}</div>
        <div style="height:1px;background-color:#F2F2F7;margin-bottom:3px"></div>
        <div style="font-size:7.5px;color:#8E8E93;font-weight:300">Fair split for ${trip.members.length} people</div>
      </td>
      <td style="background-color:#FFFFFF;border-radius:8px;padding:9px 13px;vertical-align:top;width:25%" class="white">
        <div style="font-size:7px;font-weight:500;color:#8E8E93;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:3px">Members</div>
        <div style="font-size:18px;font-weight:300;color:#000;letter-spacing:-0.6px;margin-bottom:2px">${trip.members.length}</div>
        <div style="height:1px;background-color:#F2F2F7;margin-bottom:3px"></div>
        <div style="font-size:7.5px;color:#8E8E93;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:105px;font-weight:300">${trip.members.map((m) => esc(m.name)).join(' · ')}</div>
      </td>
      <td style="background-color:#B2FF24;border-radius:8px;padding:9px 13px;vertical-align:top;width:25%" class="green">
        <div style="font-size:7px;font-weight:500;color:#2a4a00;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:3px">${done ? 'Status' : 'Pending'}</div>
        <div style="font-size:18px;font-weight:300;color:#000;letter-spacing:-0.6px;margin-bottom:2px">${done ? '✓ Settled' : esc(formatMoney(pendingAmt, currency))}</div>
        <div style="height:1px;background-color:rgba(0,0,0,0.12);margin-bottom:3px"></div>
        <div style="font-size:7.5px;color:#2a4a00;font-weight:300">${done ? 'All clear — zero dues' : `${transfers.length} transfer(s) pending`}</div>
      </td>
    </tr></table>
  </td></tr></table>

  <!-- BODY TABLES & NOTE (BORDER FREE) -->
  <div style="padding:2px 30px 10px;background-color:#FFFFFF">

    <!-- ── EXPENSES ── -->
    <div style="margin:10px 0 0">
      <table style="width:100%;margin-bottom:4px"><tr>
        <td style="vertical-align:middle">
          <span style="display:inline-block;width:3px;height:10px;background-color:#B2FF24;border-radius:1.5px;vertical-align:middle;margin-right:6px" class="green"></span>
          <span style="font-size:11px;font-weight:400;color:#000;vertical-align:middle;letter-spacing:-0.2px">Expenses</span>
          <span style="font-size:7.5px;color:#8E8E93;margin-left:6px;font-weight:300">— all amounts in ${currency}</span>
        </td>
        <td style="text-align:right;vertical-align:middle">
          <span style="font-size:7px;color:#8E8E93;background-color:#F2F2F7;padding:1.5px 6px;border-radius:3px" class="fill">${trip.expenses.length} item(s)${receiptCount > 0 ? ` &middot; &#x1F4CE; ${receiptCount} receipt${receiptCount > 1 ? 's' : ''}` : ''}</span>
        </td>
      </tr></table>
      <table style="width:100%">
        <tr class="th-fill" style="background-color:#F2F2F7">
          <th style="padding:5px 12px;text-align:left;color:#8E8E93;font-size:7.5px;font-weight:400;width:65px;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">DATE</th>
          <th style="padding:5px 12px;text-align:left;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">DESCRIPTION</th>
          <th style="padding:5px 12px;text-align:left;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">PAID BY</th>
          <th style="padding:5px 12px;text-align:right;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">AMOUNT</th>
          <th style="padding:5px 12px;text-align:right;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">SPLIT/EA</th>
        </tr>
        ${expRows || '<tr><td colspan="5" style="padding:10px;text-align:center;color:#8E8E93;font-style:italic;font-size:8.5px;border-bottom:1px solid #E5E5EA">No expenses recorded yet.</td></tr>'}
      </table>
    </div>

    <!-- ── MEMBER BALANCES ── -->
    <div style="margin:10px 0 0">
      <table style="width:100%;margin-bottom:4px"><tr>
        <td style="vertical-align:middle">
          <span style="display:inline-block;width:3px;height:10px;background-color:#B2FF24;border-radius:1.5px;vertical-align:middle;margin-right:6px" class="green"></span>
          <span style="font-size:11px;font-weight:400;color:#000;vertical-align:middle;letter-spacing:-0.2px">Member Balances</span>
          <span style="font-size:7.5px;color:#8E8E93;margin-left:6px;font-weight:300">— net amounts after expense splits</span>
        </td>
        <td style="text-align:right;vertical-align:middle">
          <span style="font-size:7px;color:#8E8E93;background-color:#F2F2F7;padding:1.5px 6px;border-radius:3px" class="fill">${balances.length} member(s)</span>
        </td>
      </tr></table>
      <table style="width:100%">
        <tr class="th-fill" style="background-color:#F2F2F7">
          <th style="padding:5px 12px;text-align:left;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">MEMBER</th>
          <th style="padding:5px 12px;text-align:right;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">NET BALANCE</th>
          <th style="padding:5px 12px;text-align:left;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">STATUS</th>
          <th style="padding:5px 12px;text-align:left;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">PAYMENT HANDLE</th>
        </tr>
        ${balRows}
      </table>
    </div>

    <!-- ── SETTLEMENTS ── -->
    <div style="margin:10px 0 0">
      <table style="width:100%;margin-bottom:4px"><tr>
        <td style="vertical-align:middle">
          <span style="display:inline-block;width:3px;height:10px;background-color:#B2FF24;border-radius:1.5px;vertical-align:middle;margin-right:6px" class="green"></span>
          <span style="font-size:11px;font-weight:400;color:#000;vertical-align:middle;letter-spacing:-0.2px">Settlements</span>
          <span style="font-size:7.5px;color:#8E8E93;margin-left:6px;font-weight:300">— optimised to minimise transfers</span>
        </td>
        <td style="text-align:right;vertical-align:middle">
          <span style="font-size:7px;color:#8E8E93;background-color:#F2F2F7;padding:1.5px 6px;border-radius:3px" class="fill">${transfers.length} transfer(s)</span>
        </td>
      </tr></table>
      <table style="width:100%">
        <tr class="th-fill" style="background-color:#F2F2F7">
          <th style="padding:5px 12px;text-align:left;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">FROM</th>
          <th style="padding:5px 12px;text-align:left;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">TO</th>
          <th style="padding:5px 12px;text-align:right;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">AMOUNT</th>
          <th style="padding:5px 12px;text-align:left;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">PAY VIA</th>
          <th style="padding:5px 12px;text-align:center;color:#8E8E93;font-size:7.5px;font-weight:400;border-bottom:1px solid #E5E5EA;letter-spacing:0.04em">STATUS</th>
        </tr>
        ${setRows || '<tr><td colspan="5" style="padding:9px;text-align:center;border-bottom:1px solid #E5E5EA"><span style="display:inline-block;background-color:#B2FF24;color:#000;padding:2px 8px;border-radius:4px;font-size:7.5px;font-weight:400" class="green">✓ All settled — zero dues</span></td></tr>'}
      </table>
    </div>

    <!-- Note strip with official downloaded brand PNGs -->
    <div style="margin:12px 0 0;padding:8px 14px;background-color:#F2F2F7;border-left:3.5px solid #B2FF24;border-radius:6px" class="fill">
      <table style="width:100%"><tr>
        <td style="vertical-align:middle;font-size:8.5px;color:#3A3A3C;line-height:1.4">
          <b style="color:#000;font-weight:600">ⓘ Note:</b> &nbsp;Balances computed from split amounts. Settle instantly via:
        </td>
        <td style="vertical-align:middle;text-align:right;white-space:nowrap">
          <span style="display:inline-block;vertical-align:middle">
            <img src="${PAYMENT_PNGS.upi}" style="height:15px;max-width:35px;object-fit:contain;vertical-align:middle;margin:0 3px;display:inline-block" alt="UPI" />
            <img src="${PAYMENT_PNGS.whatsapp}" style="height:16px;max-width:22px;object-fit:contain;vertical-align:middle;margin:0 3px;display:inline-block" alt="WhatsApp" />
            <img src="${PAYMENT_PNGS.gpay}" style="height:15px;max-width:35px;object-fit:contain;vertical-align:middle;margin:0 3px;display:inline-block" alt="GPay" />
            <img src="${PAYMENT_PNGS.phonepe}" style="height:16px;max-width:22px;object-fit:contain;vertical-align:middle;margin:0 3px;display:inline-block" alt="PhonePe" />
            <img src="${PAYMENT_PNGS.paytm}" style="height:15px;max-width:35px;object-fit:contain;vertical-align:middle;margin:0 3px;display:inline-block" alt="Paytm" />
            <img src="${PAYMENT_PNGS.paypal}" style="height:15px;max-width:30px;object-fit:contain;vertical-align:middle;margin:0 3px;display:inline-block" alt="PayPal" />
          </span>
          <span style="font-size:7.5px;color:#8E8E93;margin-left:6px;vertical-align:middle;font-weight:300">&middot; fairpay.app</span>
        </td>
      </tr></table>
    </div>

  </div>

  <!-- PAGE 1 FOOTER (LOCKED AT BOTTOM OF PAGE 1) -->
  <div style="position:absolute;bottom:0;left:0;right:0;width:100%;background-color:#F2F2F7;border-top:1px solid #E5E5EA" class="fill">
    <table style="width:100%"><tr>
      <td style="padding:8px 30px;font-size:7.5px;color:#8E8E93;vertical-align:middle;font-weight:300">
        ${pdfCashOrbitSvg(11, '#8E8E93', '#B2FF24')}
        Powered by <b style="color:#000;font-weight:700">Fairpay</b> &nbsp;&middot;&nbsp; Page 1 of ${totalPages} &nbsp;&middot;&nbsp; ${fDate} &nbsp;&middot;&nbsp; ${fTime}
      </td>
      <td style="padding:8px 30px;text-align:right;font-size:7.5px;color:#8E8E93;vertical-align:middle;font-weight:300">
        <b style="color:#000;font-weight:500">${esc(trip.name)}</b> &nbsp;&middot;&nbsp; ${trip.members.length} members &nbsp;&middot;&nbsp; fairpay.app
      </td>
    </tr></table>
  </div>

</div>

<!-- ═══════ PAGE 2: IPHONE MOCKUP (PERFECT NATIVE RATIO, ZERO LEAKAGE) ═══════ -->
<div class="page-2 page2bg" style="padding:24px 30px 14px;text-align:center">

  <!-- Top meta bar -->
  <table style="width:100%;margin-bottom:14px"><tr>
    <td style="vertical-align:middle;text-align:left">
      ${pdfCashOrbitSvg(13, '#000000', '#B2FF24')}
      <span style="font-size:10px;color:#000;vertical-align:middle;font-weight:700">Fairpay</span>
      <span style="font-size:8.5px;color:#8E8E93;margin-left:4px;font-weight:300">&middot; Group Statement</span>
    </td>
    <td style="text-align:right;vertical-align:middle">
      <span style="font-size:8px;color:#8E8E93;font-weight:300">${fDate} &nbsp;&middot;&nbsp; Page 2 of ${totalPages}</span>
    </td>
  </tr></table>

  <!-- Label badge (MINIMAL TITLE CASE) -->
  <div style="margin-top:6px;margin-bottom:8px">
    <span style="display:inline-block;background-color:#E5E5EA;color:#1C1C1E;padding:3px 10px;border-radius:4px;font-size:7.5px;font-weight:500;letter-spacing:0.04em">Trip summary</span>
  </div>

  <!-- Main title — slightly larger, single line, airy, light weight -->
  <div style="font-size:40px;font-weight:250;color:#000;letter-spacing:-1px;margin-bottom:6px;line-height:1.05;white-space:nowrap">Your trip, at a glance</div>

  <!-- Sub-info lines (graceful vertical breathing room) -->
  <div style="font-size:11.5px;color:#3A3A3C;margin-bottom:5px;font-weight:400;letter-spacing:0.1px">
    Powered by <b style="color:#000;font-weight:700">Fairpay</b> &nbsp;&middot;&nbsp; Zero-friction settlements
  </div>
  <div style="font-size:9.5px;color:#8E8E93;margin-bottom:20px;font-weight:300;letter-spacing:0.15px">
    <b style="color:#000;font-weight:500">${esc(trip.name)}</b> &nbsp;&bull;&nbsp; ${fDate} &nbsp;&bull;&nbsp; ${currency} (${sym}) &nbsp;&bull;&nbsp; ${trip.members.length} member${trip.members.length !== 1 ? 's' : ''}
  </div>

  <!-- Phone mockup container (310x642, TRUE IPHONE 15 RATIO ~2.07:1, ZERO LEAKAGE) -->
  <div style="position:relative;width:310px;height:642px;margin:4px auto 0">
    ${phoneImg ? `<img src="${phoneImg}" style="position:absolute;top:0;left:0;width:310px;height:642px;z-index:2;pointer-events:none" />` : ''}
    <!-- Dark screen interior (calibrated exactly inside the bezel, zero leakage) -->
    <div style="position:absolute;top:28px;left:27px;right:27px;bottom:28px;background-color:#1C1C1E;border-radius:36px;z-index:1;overflow:hidden;padding:40px 14px 12px;text-align:left" class="phonebg">
      
      <!-- Status bar (spaced inward from curved corners to prevent time cutting) -->
      <div style="position:absolute;top:11px;left:20px;right:20px;display:table;width:calc(100% - 40px)">
        <div style="display:table-cell;vertical-align:middle;font-weight:600;color:#FFF;font-size:10px;letter-spacing:-0.2px">9:41</div>
        <div style="display:table-cell;text-align:right;vertical-align:middle;color:#FFF">
          <!-- Cellular signal -->
          <svg width="13" height="9" viewBox="0 0 17 11" style="vertical-align:middle;margin-right:3px"><rect x="1" y="8" width="2.5" height="3" rx="0.5" fill="#FFF"/><rect x="5" y="5.5" width="2.5" height="5.5" rx="0.5" fill="#FFF"/><rect x="9" y="3" width="2.5" height="8" rx="0.5" fill="#FFF"/><rect x="13" y="0.5" width="2.5" height="10.5" rx="0.5" fill="#FFF"/></svg>
          <!-- Wifi -->
          <svg width="12" height="9" viewBox="0 0 16 12" style="vertical-align:middle;margin-right:3px"><path d="M8 9.5a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm-4.2-3.2a6 6 0 018.4 0l-1.2 1.2a4.3 4.3 0 00-6 0L3.8 6.3zm-2.8-2.8a10 10 0 0114 0L13.8 4.7a8 8 0 00-11.6 0L1 3.5z" fill="#FFF"/></svg>
          <!-- Battery -->
          <svg width="15" height="9" viewBox="0 0 25 12" style="vertical-align:middle"><rect x="1" y="1" width="20" height="10" rx="3" fill="none" stroke="#FFFFFF" stroke-width="1.2"/><rect x="2.5" y="2.5" width="13" height="7" rx="1.5" fill="#FFFFFF"/><path d="M22 4.5v3c.8-.3 1.2-.9 1.2-1.5s-.4-1.2-1.2-1.5z" fill="#FFFFFF"/></svg>
        </div>
      </div>

      <!-- App bar -->
      <div style="display:table;width:100%;margin-bottom:7px">
        <div style="display:table-cell;vertical-align:middle">
          ${pdfCashOrbitSvg(13, '#FFFFFF', '#B2FF24')}
          <span style="font-size:11.5px;color:#FFF;vertical-align:middle"><span style="font-weight:300">fair</span><span style="font-weight:800;color:#B2FF24">pay</span></span>
        </div>
        <div style="display:table-cell;text-align:right;vertical-align:middle">
          ${avatarData.userAvatar ? `<img src="${avatarData.userAvatar}" style="width:19px;height:19px;border-radius:50%;border:1.5px solid #B2FF24;vertical-align:middle;object-fit:cover;display:inline-block;box-sizing:border-box" />` : `<span style="font-size:7px;color:#8E8E93;background-color:#2C2C2E;padding:2px 5px;border-radius:3.5px;font-weight:600" class="phonedark">GROUP</span>`}
        </div>
      </div>

      <!-- Thin separator line -->
      <div style="height:1px;background-color:#2C2C2E;margin-bottom:7px"></div>

      <!-- Trip name pill -->
      <div style="display:table;width:100%;margin-bottom:5px">
        <div style="display:table-cell;vertical-align:middle">
          <span style="display:inline-block;background-color:#B2FF24;color:#000;padding:2px 8px;border-radius:4.5px;font-size:8.5px;font-weight:500" class="phonegreen">${esc(trip.name)}</span>
        </div>
        <div style="display:table-cell;text-align:right;vertical-align:middle;color:#8E8E93;font-size:7.5px;font-weight:300">
          ${trip.members.length} members &middot; ${currency}
        </div>
      </div>

      <!-- Total amount & micro breakdown -->
      <div style="font-size:23px;font-weight:300;color:#FFF;letter-spacing:-0.6px;margin-bottom:2px">${esc(formatMoney(total, currency))}</div>
      <div style="display:table;width:100%;margin-bottom:7px">
        <div style="display:table-cell;font-size:8px;color:#8E8E93;font-weight:300">Your share: <b style="color:#FFF;font-weight:500">${esc(formatMoney(avg, currency))}</b></div>
        <div style="display:table-cell;text-align:right;font-size:8px;color:#8E8E93;font-weight:300">${trip.expenses.length} expense${trip.expenses.length !== 1 ? 's' : ''}${receiptCount > 0 ? ` &middot; &#x1F4CE; ${receiptCount}` : ''}</div>
      </div>

      <!-- Member avatars -->
      <div style="margin-bottom:7px">${circles}${extraM}</div>

      <!-- Green pending card -->
      <div style="background-color:#B2FF24;border-radius:7px;padding:8px 11px;margin-bottom:7px" class="phonegreen">
        <div style="font-size:7.5px;color:#2a4a00;font-weight:600;letter-spacing:0.06em;margin-bottom:1.5px">${done ? '✓ ALL SETTLED' : 'PENDING SETTLEMENT'}</div>
        <div style="font-size:14px;font-weight:500;color:#000;letter-spacing:-0.3px">${done ? 'Zero dues — everyone clear' : esc(formatMoney(pendingAmt, currency)) + ' to go'}</div>
      </div>

      <!-- Quick Action Buttons -->
      <div style="display:table;width:100%;margin-bottom:7px">
        <div style="display:table-cell;width:32%;padding-right:3px">
          <div style="background-color:#2C2C2E;color:#FFFFFF;padding:4.5px 0;border-radius:4.5px;font-size:7.5px;font-weight:400;text-align:center" class="phonedark">&#x26A1; Remind</div>
        </div>
        <div style="display:table-cell;width:32%;padding:0 2px">
          <div style="background-color:#2C2C2E;color:#FFFFFF;padding:4.5px 0;border-radius:4.5px;font-size:7.5px;font-weight:400;text-align:center" class="phonedark">&#x2197; Share link</div>
        </div>
        <div style="display:table-cell;width:32%;padding-left:3px">
          <div style="background-color:#B2FF24;color:#000000;padding:4.5px 0;border-radius:4.5px;font-size:7.5px;font-weight:600;text-align:center" class="phonegreen">&#x2713; Settle UPI</div>
        </div>
      </div>

      ${transfers.length > 0 ? `
      <!-- Who pays whom card -->
      <div style="background-color:#2C2C2E;border-radius:7px;padding:7px 10px;margin-bottom:7px" class="phonedark">
        <div style="font-size:7.5px;color:#8E8E93;font-weight:500;letter-spacing:0.08em;margin-bottom:3px">WHO PAYS WHOM</div>
        ${mockSettle}
        ${transfers.length > 3 ? `<div style="font-size:7.5px;color:#636366;text-align:center;margin-top:2px">+${transfers.length - 3} more transfer${transfers.length - 3 !== 1 ? 's' : ''}</div>` : ''}
      </div>
      ` : ''}

      ${mockExpenses ? `
      <!-- Recent Expenses card -->
      <div style="background-color:#2C2C2E;border-radius:7px;padding:7px 10px;margin-bottom:7px" class="phonedark">
        <div style="font-size:7.5px;color:#8E8E93;font-weight:500;letter-spacing:0.08em;margin-bottom:3px">RECENT ACTIVITY</div>
        ${mockExpenses}
      </div>
      ` : ''}

      <!-- Security & Tagline -->
      ${msg ? `<div style="font-size:7.5px;color:#8E8E93;text-align:center;line-height:1.3;margin-top:5px;font-style:italic;font-weight:300">"${esc(msg)}"</div>` : ''}
      <div style="font-size:7px;color:#636366;text-align:center;line-height:1.3;margin-top:2px;font-weight:300">
        &#x1F512; End-to-end encrypted &middot; Smart split engine
      </div>

      <!-- Home indicator -->
      <div style="position:absolute;bottom:6px;left:50%;margin-left:-25px;width:50px;height:3px;background-color:#3A3A3C;border-radius:2px"></div>
    </div>
  </div>

  <!-- PAGE 2 FOOTER (LOCKED AT BOTTOM OF PAGE 2) -->
  <div style="position:absolute;bottom:0;left:0;right:0;width:100%;padding:0 30px 14px;text-align:center">
    <div style="border-top:1px solid #D1D1D6;padding-top:7px">
      <div style="font-size:8px;color:#8E8E93;margin-bottom:2px;font-weight:300">
        ${pdfCashOrbitSvg(11, '#8E8E93', '#B2FF24')}
        Generated by <b style="color:#000;font-weight:700">Fairpay</b> &nbsp;&middot;&nbsp; ${fDate} &nbsp;&middot;&nbsp; ${fTime}
      </div>
      <div style="font-size:7.5px;color:#8E8E93;font-weight:300">fairpay.app &nbsp;&bull;&nbsp; Settle smarter &nbsp;&bull;&nbsp; Zero-friction group expenses &nbsp;&bull;&nbsp; v1.0</div>
    </div>
  </div>

</div>

${receiptPages.join('')}

</body></html>`;

  const { uri } = await Print.printToFileAsync({
    html,
    width: 595,
    height: 842,
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `${trip.name} — Fairpay Statement`,
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
