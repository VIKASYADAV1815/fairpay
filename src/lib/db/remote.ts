/**
 * Thin, typed wrapper around Supabase for Fairpay v2.
 * Every write is idempotent (client-generated ids), so the offline
 * outbox can safely retry any of them.
 */
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { PaymentMethod } from '@/lib/payments';
import type { CurrencyCode } from '@/lib/currency';
import { isCurrencyCode, DEFAULT_CURRENCY } from '@/lib/currency';
import type { Expense, Member, PaidTransfer, SplitStatus, Trip } from '@/store/trips';

export class RemoteError extends Error {
  /** true = retrying will never help (bad data / not allowed) */
  permanent: boolean;
  constructor(message: string, permanent: boolean) {
    super(message);
    this.permanent = permanent;
  }
}

function check<T>(res: { data: T; error: any }): T {
  if (res.error) {
    const e = res.error;
    const msg: string = e.message || String(e);
    // Postgres raise_exception (P0001), RLS (42501), constraint (23xxx) → not retryable
    const code: string = e.code || '';
    const permanent = code === 'P0001' || code === '42501' || code.startsWith('23') || code.startsWith('22');
    throw new RemoteError(msg, permanent);
  }
  return res.data;
}

export const remoteReady = () => isSupabaseConfigured();

// ---------------------------------------------------------------- reads

type Row = Record<string, any>;

function mapMember(m: Row): Member {
  const pm: PaymentMethod[] = Array.isArray(m.payment_methods) ? m.payment_methods : [];
  return {
    id: m.id,
    name: m.display_name,
    avatar: m.avatar_url ?? undefined,
    userId: m.user_id ?? null,
    phone: m.phone ?? undefined,
    role: m.role,
    paymentMethods: pm.length ? pm : undefined,
    upiId: pm.find((p) => p.rail === 'upi')?.handle,
    leftAt: m.left_at ?? undefined,
  };
}

function mapExpense(e: Row, splits: Row[]): Expense {
  return {
    id: e.id,
    title: e.title,
    amount: Number(e.amount),
    currency: (isCurrencyCode(e.currency) ? e.currency : DEFAULT_CURRENCY) as CurrencyCode,
    fxRate: Number(e.fx_rate) || 1,
    paidById: e.paid_by,
    tag: e.tag ?? undefined,
    note: e.note ?? undefined,
    createdAt: e.spent_at ?? e.created_at,
    createdBy: e.created_by ?? undefined,
    splits: splits
      .filter((s) => s.expense_id === e.id)
      .map((s) => ({
        memberId: s.member_id,
        amount: Number(s.amount),
        status: s.status as SplitStatus,
        isPaid: s.status === 'paid',
        paidAt: s.paid_at ?? undefined,
        markedAt: s.marked_at ?? undefined,
      })),
  };
}

function mapSettlement(s: Row): PaidTransfer {
  return {
    id: s.id, fromId: s.from_member, toId: s.to_member, amount: Number(s.amount), paidAt: s.created_at,
    pending: s.confirmed_at === null || undefined,
  };
}

/** All groups the signed-in user belongs to, fully loaded */
export async function fetchMyTrips(userId: string): Promise<Trip[]> {
  const trips = check(await supabase.from('trips').select('*').order('created_at', { ascending: false })) as Row[];
  if (!trips.length) return [];
  const ids = trips.map((t) => t.id);
  const [members, expenses, splits, settlements] = await Promise.all([
    supabase.from('trip_members').select('*').in('trip_id', ids).order('created_at'),
    supabase.from('expenses').select('*').in('trip_id', ids).is('deleted_at', null).order('spent_at', { ascending: false }),
    supabase.from('expense_splits').select('*').in('trip_id', ids),
    supabase.from('settlements').select('*').in('trip_id', ids).is('deleted_at', null).order('created_at'),
  ]).then((r) => r.map((x) => check(x) as Row[]));

  return trips
    .map((t) => {
      const tm = members.filter((m) => m.trip_id === t.id);
      const me = tm.find((m) => m.user_id === userId);
      if (!me || me.left_at) return null;
      const te = expenses.filter((e) => e.trip_id === t.id).map((e) => mapExpense(e, splits));
      const ts = settlements.filter((s) => s.trip_id === t.id).map(mapSettlement);
      // people who left stay in the list while money is tied to them, so balances add up
      const involved = new Set([
        ...te.flatMap((e) => [e.paidById, ...e.splits.map((s) => s.memberId)]),
        ...ts.flatMap((s) => [s.fromId, s.toId]),
      ]);
      const trip: Trip = {
        id: t.id,
        name: t.name,
        purpose: t.purpose ?? undefined,
        currency: (isCurrencyCode(t.currency) ? t.currency : DEFAULT_CURRENCY) as CurrencyCode,
        inviteCode: t.invite_code,
        members: tm.filter((m) => !m.left_at || m.id === me.id || involved.has(m.id)).map(mapMember),
        expenses: te,
        paidTransfers: ts,
        createdAt: t.created_at,
        myMemberId: me.id,
        createdBy: t.created_by ?? undefined,
        finishedAt: t.finished_at ?? undefined,
      };
      return trip;
    })
    .filter((t): t is Trip => !!t);
}

export type InvitePreview = {
  tripId: string;
  name: string;
  purpose?: string;
  currency: string;
  alreadyMember: boolean;
  members: { id: string; name: string; claimed: boolean }[];
};

export async function invitePreview(code: string): Promise<InvitePreview | null> {
  const d = check(await supabase.rpc('invite_preview', { p_code: code })) as Row | null;
  if (!d) return null;
  return {
    tripId: d.trip_id,
    name: d.name,
    purpose: d.purpose ?? undefined,
    currency: d.currency,
    alreadyMember: !!d.already_member,
    members: (d.members ?? []).map((m: Row) => ({ id: m.id, name: m.display_name, claimed: !!m.claimed })),
  };
}

// ---------------------------------------------------------------- writes

export async function createTrip(p: {
  id: string; name: string; purpose?: string; currency: string;
  memberId: string; displayName: string; paymentMethods?: PaymentMethod[];
}): Promise<{ inviteCode: string }> {
  const t = check(
    await supabase.rpc('create_trip', {
      p_id: p.id, p_name: p.name, p_purpose: p.purpose ?? null, p_currency: p.currency,
      p_member_id: p.memberId, p_display_name: p.displayName, p_payment_methods: p.paymentMethods ?? [],
    }),
  ) as Row;
  return { inviteCode: t.invite_code };
}

export async function updateTrip(id: string, patch: { name?: string; purpose?: string | null; currency?: string }) {
  check(await supabase.from('trips').update(patch).eq('id', id));
}

export async function deleteTrip(id: string) {
  check(await supabase.from('trips').delete().eq('id', id));
}

export async function finishTrip(id: string, finished: boolean) {
  check(await supabase.rpc('finish_trip', { p_trip: id, p_finished: finished }));
}

export async function leaveTrip(id: string) {
  check(await supabase.rpc('leave_trip', { p_trip: id }));
}

export async function joinTrip(code: string, claimMemberId: string | null, displayName: string, paymentMethods?: PaymentMethod[]): Promise<string> {
  return check(
    await supabase.rpc('join_trip', {
      p_code: code, p_claim_member_id: claimMemberId, p_display_name: displayName,
      p_payment_methods: paymentMethods?.length ? paymentMethods : null,
    }),
  ) as string;
}

export async function upsertMember(m: { id: string; tripId: string; name: string; paymentMethods?: PaymentMethod[]; phone?: string }) {
  check(
    await supabase.from('trip_members').upsert(
      {
        id: m.id, trip_id: m.tripId, display_name: m.name,
        payment_methods: m.paymentMethods ?? [], phone: m.phone ?? null,
      },
      { onConflict: 'id' },
    ),
  );
}

export async function updateMember(id: string, patch: { name?: string; paymentMethods?: PaymentMethod[]; phone?: string | null; avatar?: string | null }) {
  const row: Row = {};
  if (patch.name !== undefined) row.display_name = patch.name;
  if (patch.paymentMethods !== undefined) row.payment_methods = patch.paymentMethods;
  if (patch.phone !== undefined) row.phone = patch.phone;
  if (patch.avatar !== undefined) row.avatar_url = patch.avatar;
  if (Object.keys(row).length) check(await supabase.from('trip_members').update(row).eq('id', id));
}

export async function deleteMember(id: string) {
  check(await supabase.from('trip_members').delete().eq('id', id));
}

export async function upsertExpense(tripId: string, e: Expense) {
  check(
    await supabase.rpc('upsert_expense', {
      p_expense: {
        id: e.id, trip_id: tripId, title: e.title, amount: e.amount, currency: e.currency,
        fx_rate: e.fxRate ?? 1, paid_by: e.paidById, tag: e.tag ?? null, note: e.note ?? null,
        spent_at: e.createdAt,
      },
      p_splits: e.splits.map((s) => ({ member_id: s.memberId, amount: s.amount })),
    }),
  );
}

export async function deleteExpense(id: string) {
  check(await supabase.from('expenses').update({ deleted_at: new Date().toISOString() }).eq('id', id));
}

export async function setSplitStatus(expenseId: string, memberId: string, status: SplitStatus): Promise<SplitStatus> {
  return check(
    await supabase.rpc('set_split_status', { p_expense: expenseId, p_member: memberId, p_status: status }),
  ) as SplitStatus;
}

export async function remindUnpaid(expenseId: string): Promise<number> {
  return check(await supabase.rpc('remind_unpaid', { p_expense: expenseId })) as number;
}

export async function addSettlement(tripId: string, t: PaidTransfer) {
  check(
    await supabase.from('settlements').upsert(
      { id: t.id, trip_id: tripId, from_member: t.fromId, to_member: t.toId, amount: t.amount },
      // a retry must not change the row; the database decides if it needs confirming
      { onConflict: 'id', ignoreDuplicates: true },
    ),
  );
}

export async function confirmSettlement(id: string, accept: boolean) {
  check(await supabase.rpc('confirm_settlement', { p_id: id, p_accept: accept }));
}

export async function deleteSettlement(id: string) {
  check(await supabase.from('settlements').update({ deleted_at: new Date().toISOString() }).eq('id', id));
}

export async function savePushToken(userId: string, token: string, platform: 'ios' | 'android' | 'web') {
  check(
    await supabase.from('push_tokens').upsert(
      { token, user_id: userId, platform, updated_at: new Date().toISOString() },
      { onConflict: 'token' },
    ),
  );
}

export async function updateMyProfile(userId: string, p: {
  displayName?: string; avatarUrl?: string | null; country?: string | null;
  defaultCurrency?: string; paymentMethods?: PaymentMethod[]; phone?: string | null;
}) {
  const row: Row = {};
  if (p.displayName !== undefined) row.display_name = p.displayName || 'Friend';
  if (p.avatarUrl !== undefined) row.avatar_url = p.avatarUrl;
  if (p.country !== undefined) row.country = p.country;
  if (p.defaultCurrency !== undefined) row.default_currency = p.defaultCurrency;
  if (p.paymentMethods !== undefined) row.payment_methods = p.paymentMethods;
  if (p.phone !== undefined) row.phone = p.phone;
  if (!Object.keys(row).length) return;
  check(await supabase.from('profiles').upsert({ id: userId, ...row }, { onConflict: 'id' }));
  // keep the user's name/pay methods in every group in sync
  const memberRow: Row = {};
  if (row.display_name) memberRow.display_name = row.display_name;
  if (row.payment_methods) memberRow.payment_methods = row.payment_methods;
  if (row.avatar_url !== undefined) memberRow.avatar_url = row.avatar_url;
  if (Object.keys(memberRow).length) {
    check(await supabase.from('trip_members').update(memberRow).eq('user_id', userId));
  }
}

export async function deleteMyAccount() {
  check(await supabase.rpc('delete_my_account'));
}

/**
 * Live updates: any change in the user's groups (RLS filters rows to
 * groups they are in) → callback with the trip id.
 */
export function subscribeToMyGroups(onChange: (tripId: string | null) => void) {
  if (!isSupabaseConfigured()) return () => {};
  const tables = ['trips', 'trip_members', 'expenses', 'expense_splits', 'settlements'];
  const channel = supabase.channel('fairpay-groups');
  for (const table of tables) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload: any) => {
      const row = payload.new && Object.keys(payload.new).length ? payload.new : payload.old;
      onChange(row?.trip_id ?? (table === 'trips' ? row?.id : null) ?? null);
    });
  }
  channel.subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
