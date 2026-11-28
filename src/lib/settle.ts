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

/** Amount of an expense (or a share of it) in the group currency */
export function inGroupCurrency(amount: number, e: Pick<Expense, 'fxRate'>): number {
  return amount * (e.fxRate && e.fxRate > 0 ? e.fxRate : 1);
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
      if (s.isPaid && s.memberId !== e.paidById) {
        add(s.memberId, share);
        add(e.paidById, -share);
      }
    }
  }
  for (const t of transfers) {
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
