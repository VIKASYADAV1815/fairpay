/**
 * Groups, members, expenses and settle-ups.
 *
 * Local-first: every action updates the phone instantly and queues the
 * same change in the outbox (src/lib/db/outbox.ts), which syncs to
 * Supabase in order. The server is the source of truth: after a sync we
 * reload groups that have no pending local changes.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CurrencyCode } from '@/lib/currency';
import { DEFAULT_CURRENCY, roundMoney } from '@/lib/currency';
import type { PayRail, PaymentMethod } from '@/lib/payments';
import { fromLegacyUpi, primaryHandle } from '@/lib/payments';
import { newId } from '@/lib/ids';
import { useOutbox } from '@/lib/db/outbox';
import * as R from '@/lib/db/remote';
import { settleAction } from '@/lib/settle';

// ------------------------------------------------------------------ types

export type Member = {
  id: string;
  name: string;
  avatar?: string;
  /** Fairpay account linked to this member; null = friend not on the app (yet) */
  userId?: string | null;
  role?: 'owner' | 'member';
  phone?: string;
  /** @deprecated use paymentMethods — kept for older UI */
  upiId?: string;
  paymentMethods?: PaymentMethod[];
  leftAt?: string;
};

/** People still in the group (the ones you can add to a new expense) */
export function activeMembers(trip: { members: Member[] }): Member[] {
  return trip.members.filter((m) => !m.leftAt);
}

export function memberPayMethod(m: Member): PaymentMethod | undefined {
  return primaryHandle(m.paymentMethods) ?? fromLegacyUpi(m.upiId)[0];
}

/** unpaid → marked ("I paid", waiting for payer) → paid (confirmed) */
export type SplitStatus = 'unpaid' | 'marked' | 'paid';

/** @deprecated legacy filter values still used by some screens */
export type ExpenseStatus = 'pending' | 'received' | 'settled';

export type ExpenseSplit = {
  memberId: string;
  /** share in the expense's own currency */
  amount: number;
  status: SplitStatus;
  /** status === 'paid' (kept for existing UI) */
  isPaid: boolean;
  paidAt?: string;
  markedAt?: string;
  /** display only: paid through a Settle-up (see applySettlements) */
  covered?: boolean;
};

export type Expense = {
  id: string;
  title: string;
  amount: number;
  /** currency the bill was paid in */
  currency: CurrencyCode;
  /** multiply by this to get the group currency (1 when same) */
  fxRate: number;
  paidById: string;
  splits: ExpenseSplit[];
  /** when it was spent (shown in lists) */
  createdAt: string;
  createdBy?: string;
  tag?: string;
  note?: string;
  /** local-only receipt photo */
  receiptUri?: string;
  /** @deprecated */
  recurring?: boolean;
  /** @deprecated */
  status?: ExpenseStatus;
};

/** A recorded settle-up: from paid to `amount` (group currency) */
export type PaidTransfer = {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  paidAt: string;
  /** the payer says it's paid; not counted until the receiver confirms */
  pending?: boolean;
};

export type Trip = {
  id: string;
  name: string;
  purpose?: string;
  currency: CurrencyCode;
  /** '' until the server has issued one */
  inviteCode: string;
  members: Member[];
  expenses: Expense[];
  paidTransfers: PaidTransfer[];
  createdAt: string;
  /** my member row in this group */
  myMemberId?: string;
  createdBy?: string;
  /** set when the owner finished the trip (still editable; can be reopened) */
  finishedAt?: string;
};

export type NewExpenseInput = {
  title: string;
  amount: number;
  paidById: string;
  splits: { memberId: string; amount: number }[];
  currency?: CurrencyCode;
  fxRate?: number;
  tag?: string;
  note?: string;
  receiptUri?: string;
  spentAt?: string;
  /** @deprecated ignored */
  recurring?: boolean;
};

type Me = { userId: string | null; name: string; avatar?: string; paymentMethods: PaymentMethod[] };

type TripStore = {
  version: number;
  trips: Trip[];
  loading: boolean;
  syncing: boolean;
  error: string | null;
  lastSyncedAt: string | null;

  /** Push queued changes, then pull everything the user can see */
  sync: () => Promise<void>;
  /** @deprecated use sync() */
  syncTripFromCloud: (tripId?: string) => Promise<void>;
  reset: () => void;

  addTrip: (name: string, purpose?: string, currency?: CurrencyCode, creatorName?: string) => Trip;
  updateTrip: (tripId: string, data: { name?: string; purpose?: string; currency?: CurrencyCode }) => void;
  /** Owner deletes for everyone; others leave */
  removeTrip: (tripId: string) => void;
  /** Owner: mark the trip finished (everyone is notified) or reopen it */
  setTripFinished: (tripId: string, finished: boolean) => void;

  addMember: (tripId: string, name: string, pay?: { rail?: PayRail; handle?: string } | string) => Member | null;
  updateMember: (
    tripId: string,
    memberId: string,
    data: { name?: string; avatar?: string; upiId?: string; paymentMethods?: PaymentMethod[]; phone?: string },
  ) => void;
  /** false when the person is part of an expense or settle-up */
  removeMember: (tripId: string, memberId: string) => boolean;

  addExpense: (tripId: string, data: NewExpenseInput) => Expense | null;
  updateExpense: (tripId: string, expenseId: string, data: Partial<NewExpenseInput>) => void;
  removeExpense: (tripId: string, expenseId: string) => void;

  /** Smart toggle from the current user's point of view. Returns the new status (or null if not allowed). */
  toggleExpenseSplit: (tripId: string, expenseId: string, memberId: string) => SplitStatus | null;
  setSplitStatus: (tripId: string, expenseId: string, memberId: string, status: SplitStatus) => void;

  joinByInviteCodeAsync: (code: string, yourName?: string, claimMemberId?: string | null) => Promise<Trip | null>;
  /** @deprecated use joinByInviteCodeAsync */
  joinByInviteCode: (code: string, yourName?: string) => Trip | null;

  /** false when this payment isn't mine to record */
  markTransferPaid: (tripId: string, data: { fromId: string; toId: string; amount: number }) => boolean;
  /** Receiver confirms (true) or rejects (false) a pending payment */
  confirmTransfer: (tripId: string, paidId: string, accept: boolean) => void;
  unmarkTransferPaid: (tripId: string, paidId: string) => void;

  getTripTotal: (tripId: string) => number;
};

export function transferKey(fromId: string, toId: string, amount: number) {
  return `${fromId}|${toId}|${amount.toFixed(2)}`;
}

/** Payments friends marked as done that I (the payer) still need to confirm */
export type PendingConfirmation = {
  id: string;
  tripId: string;
  expenseId: string;
  memberId: string;
  memberName: string;
  amount: number;
  currency: CurrencyCode;
  expenseTitle: string;
  markedAt: string;
};

export function pendingConfirmationsFor(trip: Trip | undefined): PendingConfirmation[] {
  if (!trip?.myMemberId) return [];
  const out: PendingConfirmation[] = [];
  for (const e of trip.expenses) {
    if (e.paidById !== trip.myMemberId) continue;
    for (const s of e.splits) {
      if (s.status !== 'marked') continue;
      out.push({
        id: `${e.id}:${s.memberId}`,
        tripId: trip.id,
        expenseId: e.id,
        memberId: s.memberId,
        memberName: trip.members.find((m) => m.id === s.memberId)?.name ?? 'Someone',
        amount: s.amount,
        currency: e.currency,
        expenseTitle: e.title,
        markedAt: s.markedAt ?? e.createdAt,
      });
    }
  }
  return out;
}

/** Total spent in the group currency */
export function tripTotal(trip: Trip): number {
  return roundMoney(trip.expenses.reduce((a, e) => a + e.amount * (e.fxRate || 1), 0), trip.currency);
}

// ------------------------------------------------------------- internals

function me(): Me {
  try {
    const { useAuthStore } = require('./auth');
    const a = useAuthStore.getState();
    const methods: PaymentMethod[] = a.paymentMethods?.length ? a.paymentMethods : fromLegacyUpi(a.upiId);
    return { userId: a.user?.id ?? null, name: (a.name || 'Me').trim(), avatar: a.avatar || undefined, paymentMethods: methods };
  } catch {
    return { userId: null, name: 'Me', paymentMethods: [] };
  }
}

const enqueue = (op: Parameters<ReturnType<typeof useOutbox.getState>['enqueue']>[0], tripId?: string) =>
  useOutbox.getState().enqueue(op, tripId);

/** set when sync() is called while one is running, so late changes still go out */
let syncAgain = false;

function kick() {
  // fire-and-forget sync after a local change
  setTimeout(() => {
    useTripStore.getState().sync().catch(() => {});
  }, 50);
}

function normalizeSplits(
  splits: { memberId: string; amount: number }[],
  paidById: string,
  currency: CurrencyCode,
  previous?: ExpenseSplit[],
): ExpenseSplit[] {
  return splits
    .filter((s) => s.amount > 0 || s.memberId === paidById)
    .map((s) => {
      const amount = roundMoney(s.amount, currency);
      const prev = previous?.find((p) => p.memberId === s.memberId);
      const isPayer = s.memberId === paidById;
      const keep = prev && prev.amount === amount && !isPayer;
      const status: SplitStatus = isPayer ? 'paid' : keep ? prev!.status : 'unpaid';
      return {
        memberId: s.memberId,
        amount,
        status,
        isPaid: status === 'paid',
        paidAt: status === 'paid' ? prev?.paidAt ?? new Date().toISOString() : undefined,
        markedAt: status === 'marked' ? prev?.markedAt : undefined,
      };
    });
}

function mapTrip(set: (fn: (s: TripStore) => Partial<TripStore>) => void, tripId: string, fn: (t: Trip) => Trip) {
  set((s) => ({ trips: s.trips.map((t) => (t.id === tripId ? fn(t) : t)) }));
}

const CURRENT_VERSION = 3;

// ------------------------------------------------------------------ store

export const useTripStore = create<TripStore>()(
  persist(
    (set, get) => ({
      version: CURRENT_VERSION,
      trips: [],
      loading: false,
      syncing: false,
      error: null,
      lastSyncedAt: null,

      sync: async () => {
        const { userId } = me();
        if (!R.remoteReady() || !userId) return;
        if (get().syncing) {
          syncAgain = true;
          return;
        }
        syncAgain = false;
        set({ syncing: true });
        try {
          const outbox = useOutbox.getState();
          const rejected = await outbox.flush({
            onCreatedTrip: (tripId, inviteCode) =>
              mapTrip(set, tripId, (t) => ({ ...t, inviteCode })),
          });
          const server = await R.fetchMyTrips(userId);
          const pending = new Set(useOutbox.getState().queue.map((q) => q.tripId).filter(Boolean) as string[]);
          set((s) => {
            const serverIds = new Set(server.map((t) => t.id));
            const merged: Trip[] = server.map((st) => {
              const local = s.trips.find((t) => t.id === st.id);
              if (local && pending.has(st.id)) return local; // local edits not sent yet
              // keep phone-only bits
              if (local) {
                return {
                  ...st,
                  expenses: st.expenses.map((e) => ({
                    ...e,
                    receiptUri: local.expenses.find((x) => x.id === e.id)?.receiptUri,
                  })),
                };
              }
              return st;
            });
            // groups created offline that the server hasn't seen yet
            const localOnly = s.trips.filter((t) => !serverIds.has(t.id) && pending.has(t.id));
            return {
              trips: [...localOnly, ...merged],
              error: rejected.length ? useOutbox.getState().lastError : null,
              lastSyncedAt: new Date().toISOString(),
            };
          });
        } catch (e: any) {
          set({ error: e?.message ?? 'Sync failed' });
        } finally {
          set({ syncing: false });
          if (syncAgain) {
            syncAgain = false;
            kick();
          }
        }
      },

      syncTripFromCloud: async () => get().sync(),

      reset: () => {
        useOutbox.getState().clear();
        set({ trips: [], error: null, lastSyncedAt: null });
      },

      // ---------------------------------------------------------- groups

      addTrip: (name, purpose, currency, creatorName) => {
        const m = me();
        const memberId = newId();
        const displayName = (creatorName?.trim() || m.name || 'Me').slice(0, 60);
        const trip: Trip = {
          id: newId(),
          name: name.trim().slice(0, 80),
          purpose: purpose?.trim() || undefined,
          currency: currency ?? DEFAULT_CURRENCY,
          inviteCode: '',
          members: [
            {
              id: memberId,
              name: displayName,
              avatar: m.avatar,
              userId: m.userId,
              role: 'owner',
              paymentMethods: m.paymentMethods.length ? m.paymentMethods : undefined,
              upiId: m.paymentMethods.find((p) => p.rail === 'upi')?.handle,
            },
          ],
          expenses: [],
          paidTransfers: [],
          createdAt: new Date().toISOString(),
          myMemberId: memberId,
          createdBy: m.userId ?? undefined,
        };
        set({ trips: [trip, ...get().trips] });
        enqueue(
          {
            kind: 'createTrip',
            args: {
              id: trip.id, name: trip.name, purpose: trip.purpose, currency: trip.currency,
              memberId, displayName, paymentMethods: m.paymentMethods,
            },
          },
          trip.id,
        );
        kick();
        return trip;
      },

      updateTrip: (tripId, data) => {
        mapTrip(set, tripId, (t) => ({
          ...t,
          name: data.name?.trim() || t.name,
          purpose: data.purpose !== undefined ? data.purpose.trim() || undefined : t.purpose,
          currency: data.currency ?? t.currency,
        }));
        enqueue(
          {
            kind: 'updateTrip',
            args: [tripId, {
              ...(data.name ? { name: data.name.trim() } : {}),
              ...(data.purpose !== undefined ? { purpose: data.purpose.trim() || null } : {}),
              ...(data.currency ? { currency: data.currency } : {}),
            }],
          },
          tripId,
        );
        kick();
      },

      setTripFinished: (tripId, finished) => {
        const trip = get().trips.find((t) => t.id === tripId);
        if (!trip) return;
        set({
          trips: get().trips.map((t) =>
            t.id === tripId ? { ...t, finishedAt: finished ? new Date().toISOString() : undefined } : t,
          ),
        });
        enqueue({ kind: 'finishTrip', args: [tripId, finished] }, tripId);
        kick();
      },

      removeTrip: (tripId) => {
        const trip = get().trips.find((t) => t.id === tripId);
        if (!trip) return;
        const mine = trip.members.find((m) => m.id === trip.myMemberId);
        set({ trips: get().trips.filter((t) => t.id !== tripId) });
        enqueue({ kind: mine?.role === 'owner' ? 'deleteTrip' : 'leaveTrip', args: [tripId] }, tripId);
        kick();
      },

      // --------------------------------------------------------- members

      addMember: (tripId, name, pay) => {
        const clean = name.trim().slice(0, 60);
        if (!clean) return null;
        let paymentMethods: PaymentMethod[] | undefined;
        if (typeof pay === 'string') paymentMethods = fromLegacyUpi(pay);
        else if (pay?.handle?.trim()) paymentMethods = [{ rail: pay.rail ?? 'other', handle: pay.handle.trim() }];

        const member: Member = {
          id: newId(),
          name: clean,
          userId: null,
          role: 'member',
          paymentMethods: paymentMethods?.length ? paymentMethods : undefined,
          upiId: paymentMethods?.find((p) => p.rail === 'upi')?.handle,
        };
        mapTrip(set, tripId, (t) => ({ ...t, members: [...t.members, member] }));
        enqueue({ kind: 'upsertMember', args: { id: member.id, tripId, name: clean, paymentMethods } }, tripId);
        kick();
        return member;
      },

      updateMember: (tripId, memberId, data) => {
        let methods = data.paymentMethods;
        if (methods === undefined && data.upiId !== undefined) methods = fromLegacyUpi(data.upiId);
        mapTrip(set, tripId, (t) => ({
          ...t,
          members: t.members.map((m) =>
            m.id !== memberId
              ? m
              : {
                  ...m,
                  name: data.name?.trim() || m.name,
                  avatar: data.avatar !== undefined ? data.avatar : m.avatar,
                  phone: data.phone !== undefined ? data.phone : m.phone,
                  paymentMethods: methods !== undefined ? methods : m.paymentMethods,
                  upiId: methods !== undefined ? methods.find((p) => p.rail === 'upi')?.handle : m.upiId,
                },
          ),
        }));
        enqueue(
          {
            kind: 'updateMember',
            args: [memberId, {
              ...(data.name?.trim() ? { name: data.name.trim() } : {}),
              ...(methods !== undefined ? { paymentMethods: methods } : {}),
              ...(data.phone !== undefined ? { phone: data.phone || null } : {}),
            }],
          },
          tripId,
        );
        kick();
      },

      removeMember: (tripId, memberId) => {
        const trip = get().trips.find((t) => t.id === tripId);
        if (!trip) return false;
        const m = trip.members.find((x) => x.id === memberId);
        if (!m || m.userId) return false; // people on the app leave themselves
        const used =
          trip.expenses.some((e) => e.paidById === memberId || e.splits.some((s) => s.memberId === memberId)) ||
          trip.paidTransfers.some((p) => p.fromId === memberId || p.toId === memberId);
        if (used) return false;
        mapTrip(set, tripId, (t) => ({ ...t, members: t.members.filter((x) => x.id !== memberId) }));
        enqueue({ kind: 'deleteMember', args: [memberId] }, tripId);
        kick();
        return true;
      },

      // -------------------------------------------------------- expenses

      addExpense: (tripId, data) => {
        const trip = get().trips.find((t) => t.id === tripId);
        if (!trip) return null;
        const currency = data.currency ?? trip.currency;
        const amount = roundMoney(data.amount, currency);
        const splits = normalizeSplits(data.splits, data.paidById, currency);
        if (!splits.length || amount <= 0) return null;
        const expense: Expense = {
          id: newId(),
          title: data.title.trim().slice(0, 80),
          amount,
          currency,
          fxRate: currency === trip.currency ? 1 : data.fxRate ?? 1,
          paidById: data.paidById,
          splits,
          createdAt: data.spentAt ?? new Date().toISOString(),
          createdBy: me().userId ?? undefined,
          tag: data.tag?.trim() || undefined,
          note: data.note?.trim() || undefined,
          receiptUri: data.receiptUri,
        };
        mapTrip(set, tripId, (t) => ({ ...t, expenses: [expense, ...t.expenses] }));
        enqueue({ kind: 'upsertExpense', args: [tripId, expense] }, tripId);
        kick();
        return expense;
      },

      updateExpense: (tripId, expenseId, data) => {
        const trip = get().trips.find((t) => t.id === tripId);
        const old = trip?.expenses.find((e) => e.id === expenseId);
        if (!trip || !old) return;
        const currency = data.currency ?? old.currency;
        const paidById = data.paidById ?? old.paidById;
        const next: Expense = {
          ...old,
          title: data.title?.trim() || old.title,
          amount: data.amount !== undefined ? roundMoney(data.amount, currency) : old.amount,
          currency,
          fxRate: currency === trip.currency ? 1 : data.fxRate ?? old.fxRate,
          paidById,
          tag: data.tag !== undefined ? data.tag.trim() || undefined : old.tag,
          note: data.note !== undefined ? data.note.trim() || undefined : old.note,
          receiptUri: data.receiptUri !== undefined ? data.receiptUri : old.receiptUri,
          createdAt: data.spentAt ?? old.createdAt,
          splits: data.splits ? normalizeSplits(data.splits, paidById, currency, old.splits) : old.splits,
        };
        mapTrip(set, tripId, (t) => ({ ...t, expenses: t.expenses.map((e) => (e.id === expenseId ? next : e)) }));
        enqueue({ kind: 'upsertExpense', args: [tripId, next] }, tripId);
        kick();
      },

      removeExpense: (tripId, expenseId) => {
        mapTrip(set, tripId, (t) => ({ ...t, expenses: t.expenses.filter((e) => e.id !== expenseId) }));
        enqueue({ kind: 'deleteExpense', args: [expenseId] }, tripId);
        kick();
      },

      setSplitStatus: (tripId, expenseId, memberId, status) => {
        mapTrip(set, tripId, (t) => ({
          ...t,
          expenses: t.expenses.map((e) =>
            e.id !== expenseId
              ? e
              : {
                  ...e,
                  splits: e.splits.map((s) =>
                    s.memberId !== memberId
                      ? s
                      : {
                          ...s,
                          status,
                          isPaid: status === 'paid',
                          paidAt: status === 'paid' ? new Date().toISOString() : undefined,
                          markedAt: status === 'marked' ? new Date().toISOString() : s.markedAt,
                        },
                  ),
                },
          ),
        }));
        enqueue({ kind: 'setSplitStatus', args: [expenseId, memberId, status] }, tripId);
        kick();
      },

      toggleExpenseSplit: (tripId, expenseId, memberId) => {
        const trip = get().trips.find((t) => t.id === tripId);
        const e = trip?.expenses.find((x) => x.id === expenseId);
        const s = e?.splits.find((x) => x.memberId === memberId);
        if (!trip || !e || !s || memberId === e.paidById) return null;
        const myId = trip.myMemberId;
        const payer = trip.members.find((m) => m.id === e.paidById);
        const iAmPayer = myId === e.paidById;
        const iAmDebtor = myId === memberId;
        const payerOffApp = !payer?.userId;

        let next: SplitStatus | null = null;
        if (iAmPayer || payerOffApp) {
          next = s.status === 'paid' ? 'unpaid' : 'paid';
        } else if (iAmDebtor) {
          next = s.status === 'unpaid' ? 'marked' : s.status === 'marked' ? 'unpaid' : null;
        }
        if (next) get().setSplitStatus(tripId, expenseId, memberId, next);
        return next;
      },

      // ---------------------------------------------------------- invites

      joinByInviteCodeAsync: async (code, yourName, claimMemberId) => {
        const m = me();
        const name = (yourName?.trim() || m.name || 'Friend').slice(0, 60);
        const tripId = await R.joinTrip(code.trim().toUpperCase(), claimMemberId ?? null, name, m.paymentMethods);
        await get().sync();
        return get().trips.find((t) => t.id === tripId) ?? null;
      },

      joinByInviteCode: () => null,

      // ------------------------------------------------------- settle-ups

      markTransferPaid: (tripId, data) => {
        const trip = get().trips.find((t) => t.id === tripId);
        if (!trip) return false;
        const action = settleAction(trip, data.fromId, data.toId);
        if (!action) return false;
        const t: PaidTransfer = {
          id: newId(),
          fromId: data.fromId,
          toId: data.toId,
          amount: roundMoney(data.amount, trip.currency),
          paidAt: new Date().toISOString(),
          pending: action === 'claim' || undefined,
        };
        mapTrip(set, tripId, (x) => ({ ...x, paidTransfers: [...x.paidTransfers, t] }));
        enqueue({ kind: 'addSettlement', args: [tripId, t] }, tripId);
        kick();
        return true;
      },

      confirmTransfer: (tripId, paidId, accept) => {
        const trip = get().trips.find((t) => t.id === tripId);
        const p = trip?.paidTransfers.find((x) => x.id === paidId);
        if (!trip || !p?.pending || settleAction(trip, p.fromId, p.toId) !== 'record') return;
        mapTrip(set, tripId, (x) => ({
          ...x,
          paidTransfers: accept
            ? x.paidTransfers.map((y) => (y.id === paidId ? { ...y, pending: undefined } : y))
            : x.paidTransfers.filter((y) => y.id !== paidId),
        }));
        enqueue({ kind: 'confirmSettlement', args: [paidId, accept] }, tripId);
        kick();
      },

      unmarkTransferPaid: (tripId, paidId) => {
        mapTrip(set, tripId, (x) => ({ ...x, paidTransfers: x.paidTransfers.filter((p) => p.id !== paidId) }));
        enqueue({ kind: 'deleteSettlement', args: [paidId] }, tripId);
        kick();
      },

      getTripTotal: (tripId) => {
        const t = get().trips.find((x) => x.id === tripId);
        return t ? tripTotal(t) : 0;
      },
    }),
    {
      name: 'fairpay-trips',
      version: CURRENT_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ version: s.version, trips: s.trips, lastSyncedAt: s.lastSyncedAt }),
      // v1/v2 groups lived only on one phone with non-shareable ids.
      // They can't be synced, so start clean; real groups load from the server.
      migrate: (persisted: any, fromVersion) => {
        if (fromVersion < 3) return { version: CURRENT_VERSION, trips: [], lastSyncedAt: null };
        return persisted;
      },
    },
  ),
);
