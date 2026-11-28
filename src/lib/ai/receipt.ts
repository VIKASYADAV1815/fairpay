/**
 * AI receipt scan → title + amount.
 * The Gemini key lives on the server (Supabase Edge Function
 * `scan-receipt`), never inside the app. Off until you deploy it and set
 * EXPO_PUBLIC_AI_SCAN=1.
 */
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useProStore } from '@/store/pro';

export type LineItem = { name: string; amount: number };

export type ReceiptDraft = {
  title: string;
  amount: number;
  currencyHint?: string;
  tip?: number;
  confidence: number;
  lineItems?: LineItem[];
};

export type ScanResult = { ok: true; draft: ReceiptDraft } | { ok: false; reason: string; needsPlan?: boolean };

export function isAiScanEnabled(): boolean {
  return Boolean(isSupabaseConfigured()) && process.env.EXPO_PUBLIC_AI_SCAN === '1';
}

export async function scanReceiptToExpense(_imageUri: string, base64Data?: string, tripId?: string): Promise<ScanResult> {
  if (!isAiScanEnabled()) return { ok: false, reason: 'AI scan is not available yet.' };
  const pro = useProStore.getState();
  if (!pro.canScan(tripId)) {
    return { ok: false, needsPlan: true, reason: 'You used your free scans for this month. A Trip Pass or Pro gives unlimited scans.' };
  }
  if (!base64Data) return { ok: false, reason: 'Could not read the photo. Try another one.' };
  if (base64Data.length > 7_000_000) return { ok: false, reason: 'Photo is too large. Try a smaller one.' };
  try {
    const { data, error } = await supabase.functions.invoke('scan-receipt', {
      body: { image: base64Data, mime: 'image/jpeg' },
    });
    if (error) throw error;
    const amount = Number(data?.amount);
    if (!(amount > 0)) return { ok: false, reason: "Couldn't find a total on this bill." };
    pro.recordScan(); // only successful scans use up the free quota
    return {
      ok: true,
      draft: {
        title: String(data.title || 'Bill').slice(0, 80),
        amount: Math.round(amount * 100) / 100,
        currencyHint: typeof data.currency === 'string' ? data.currency : undefined,
        tip: data.tip ? Number(data.tip) : undefined,
        confidence: Number(data.confidence) || 0.8,
        lineItems: Array.isArray(data.lineItems) ? data.lineItems : undefined,
      },
    };
  } catch (e: any) {
    return { ok: false, reason: e?.message?.includes('limit') ? 'Daily scan limit reached.' : 'Scan failed. Enter it manually.' };
  }
}
