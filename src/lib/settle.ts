import type { Expense, Member, PaidTransfer } from '@/store/trips';
import { memberPayMethod } from '@/store/trips';
import type { PaymentMethod } from '@/lib/payments';

export type Balance = {
  memberId: string;
  name: string;
  upiId?: string;
  payMethod?: PaymentMethod;
  /** in the group currency; positive = is owed money, negative = owes */
  net: number;
};

export type Transfer = {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  toUpiId?: string;
  toPayMethod?: PaymentMethod;
  amount: number;
};

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * What I may do for a payment from → to:
 *  'record' counts at once (I'm the receiver, or they aren't on the app)
 *  'claim'  I'm paying: counts after the receiver confirms
 *  null     not my payment
 * The database enforces the same rule (settle_confirm migration).
 */
export function settleAction(
  trip: { members: Member[]; myMemberId?: string },
  fromId: string,
  toId: string,
): 'record' | 'claim' | null {
  const receiver = trip.members.find((m) => m.id === toId);
  if (!receiver) return null;
  if (!receiver.userId || toId === trip.myMemberId) return 'record';
  return fromId === trip.myMemberId ? 'claim' : null;
}

/** Amount of an expense (or a share of it) in the group currency */
export function inGroupCurrency(amount: number, e: Pick<Expense, 'fxRate'>): number {
  return amount * (e.fxRate && e.fxRate > 0 ? e.fxRate : 1);
}

/**
 * Expenses as they should be shown: a Settle-up payment also clears the
 * shares it paid for, so they stop showing as unpaid or getting reminders.
 * Each person's settle-ups cover their oldest open shares first.
 * Once there are settle-ups, all open shares are covered for anyone who is
 * exactly even, and for anyone in a settle-up who owes nothing overall
 * (their own shares were netted off against what they were owed).
 * Display only — computeBalances() gives the same result with or without it.
 */
export function applySettlements(trip: {
  members: Member[];
  expenses: Expense[];
  paidTransfers: PaidTransfer[];
}): Expense[] {
  const done = trip.paidTransfers.filter((t) => !t.pending);
  if (!done.length) return trip.expenses;

  const pool = new Map<string, number>();
  for (const t of done) pool.set(t.fromId, (pool.get(t.fromId) ?? 0) + t.amount);

  const inSettleUp = new Set(done.flatMap((t) => [t.fromId, t.toId]));
  const clear = new Set(
    computeBalances(trip.members, trip.expenses, done)
      .filter((b) => Math.abs(b.net) <= 0.009 || (b.net > 0 && inSettleUp.has(b.memberId)))
      .map((b) => b.memberId),
  );

  const covered = new Set<string>();
  const oldestFirst = [...trip.expenses].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id.localeCompare(b.id),
  );
  for (const e of oldestFirst) {
    for (const s of e.splits) {
      if (s.isPaid || s.memberId === e.paidById) continue;
      if (!clear.has(s.memberId)) {
        const left = pool.get(s.memberId) ?? 0;
        const share = inGroupCurrency(s.amount, e);
        if (left + 0.009 < share) continue;
        pool.set(s.memberId, left - share);
      }
      covered.add(`${e.id}:${s.memberId}`);
    }
  }

  return trip.expenses.map((e) => ({
    ...e,
    splits: e.splits.map((s) =>
      covered.has(`${e.id}:${s.memberId}`) ? { ...s, status: 'paid' as const, isPaid: true, covered: true } : s,
    ),
  }));
}

/**
 * Net balance per member in the group currency.
 *  - payer is credited the full expense, each person is debited their share
 *  - a share marked "paid" (confirmed) is settled between debtor and payer
 *  - a recorded settle-up moves money from → to
 */
export function computeBalances(
  members: Member[],
  expenses: Expense[],
  transfers: PaidTransfer[] = [],
): Balance[] {
  const map = new Map<string, number>();
  members.forEach((m) => map.set(m.id, 0));
  const add = (id: string, v: number) => map.set(id, (map.get(id) ?? 0) + v);

  for (const e of expenses) {
    if (!e.splits?.length) continue;
    add(e.paidById, inGroupCurrency(e.amount, e));
    for (const s of e.splits) {
      const share = inGroupCurrency(s.amount, e);
      add(s.memberId, -share);
      // "covered" shares were paid through a settle-up, which is counted below
      if (s.isPaid && !s.covered && s.memberId !== e.paidById) {
        add(s.memberId, share);
        add(e.paidById, -share);
      }
    }
  }
  for (const t of transfers) {
    if (t.pending) continue; // waiting for the receiver to confirm
    add(t.fromId, t.amount);
    add(t.toId, -t.amount);
  }

  return members.map((m) => ({
    memberId: m.id,
    name: m.name,
    upiId: m.upiId,
    payMethod: memberPayMethod(m),
    net: r2(map.get(m.id) ?? 0),
  }));
}

/** Fewest payments that settle everyone: greedy largest debtor → largest creditor */
export function minimizeTransfers(balances: Balance[]): Transfer[] {
  const debtors = balances
    .filter((b) => b.net < -0.009)
    .map((b) => ({ ...b, net: -b.net }))
    .sort((a, b) => b.net - a.net);
  const creditors = balances
    .filter((b) => b.net > 0.009)
    .map((b) => ({ ...b }))
    .sort((a, b) => b.net - a.net);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const amount = r2(Math.min(d.net, c.net));
    if (amount > 0) {
      transfers.push({
        fromId: d.memberId,
        fromName: d.name,
        toId: c.memberId,
        toName: c.name,
        toUpiId: c.upiId,
        toPayMethod: c.payMethod,
        amount,
      });
    }
    d.net = r2(d.net - amount);
    c.net = r2(c.net - amount);
    if (d.net < 0.01) i += 1;
    if (c.net < 0.01) j += 1;
  }
  return transfers;
}
