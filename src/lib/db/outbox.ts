/**
 * Offline outbox: every change is applied to the phone instantly and
 * queued here; the queue is sent to the server in order whenever we are
 * online. Ops are idempotent, so retries are safe.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as R from './remote';
import { RemoteError } from './remote';
import { newId } from '@/lib/ids';

export type Op =
  | { kind: 'createTrip'; args: Parameters<typeof R.createTrip>[0] }
  | { kind: 'updateTrip'; args: [string, Parameters<typeof R.updateTrip>[1]] }
  | { kind: 'deleteTrip'; args: [string] }
  | { kind: 'leaveTrip'; args: [string] }
  | { kind: 'finishTrip'; args: [string, boolean] }
  | { kind: 'upsertMember'; args: Parameters<typeof R.upsertMember>[0] }
  | { kind: 'updateMember'; args: [string, Parameters<typeof R.updateMember>[1]] }
  | { kind: 'deleteMember'; args: [string] }
  | { kind: 'upsertExpense'; args: Parameters<typeof R.upsertExpense> }
  | { kind: 'deleteExpense'; args: [string] }
  | { kind: 'setSplitStatus'; args: Parameters<typeof R.setSplitStatus> }
  | { kind: 'addSettlement'; args: Parameters<typeof R.addSettlement> }
  | { kind: 'deleteSettlement'; args: [string] }
  | { kind: 'confirmSettlement'; args: [string, boolean] }
  | { kind: 'updateProfile'; args: Parameters<typeof R.updateMyProfile> };

export type QueuedOp = Op & { id: string; tripId?: string; tries: number; queuedAt: string };

type OutboxState = {
  queue: QueuedOp[];
  flushing: boolean;
  lastError: string | null;
  enqueue: (op: Op, tripId?: string) => void;
  /** Send queued ops. Returns ids of trips whose writes were rejected. */
  flush: (hooks?: { onCreatedTrip?: (tripId: string, inviteCode: string) => void }) => Promise<string[]>;
  pendingFor: (tripId: string) => number;
  clear: () => void;
};

async function run(op: Op): Promise<unknown> {
  switch (op.kind) {
    case 'createTrip': return R.createTrip(op.args);
    case 'updateTrip': return R.updateTrip(...op.args);
    case 'deleteTrip': return R.deleteTrip(...op.args);
    case 'leaveTrip': return R.leaveTrip(...op.args);
    case 'finishTrip': return R.finishTrip(...op.args);
    case 'upsertMember': return R.upsertMember(op.args);
    case 'updateMember': return R.updateMember(...op.args);
    case 'deleteMember': return R.deleteMember(...op.args);
    case 'upsertExpense': return R.upsertExpense(...op.args);
    case 'deleteExpense': return R.deleteExpense(...op.args);
    case 'setSplitStatus': return R.setSplitStatus(...op.args);
    case 'addSettlement': return R.addSettlement(...op.args);
    case 'deleteSettlement': return R.deleteSettlement(...op.args);
    case 'confirmSettlement': return R.confirmSettlement(...op.args);
    case 'updateProfile': return R.updateMyProfile(...op.args);
  }
}

export const useOutbox = create<OutboxState>()(
  persist(
    (set, get) => ({
      queue: [],
      flushing: false,
      lastError: null,

      enqueue: (op, tripId) => {
        const q: QueuedOp = { ...op, id: newId(), tripId, tries: 0, queuedAt: new Date().toISOString() } as QueuedOp;
        set({ queue: [...get().queue, q] });
      },

      flush: async (hooks) => {
        if (get().flushing || !R.remoteReady()) return [];
        set({ flushing: true });
        const rejectedTrips = new Set<string>();
        try {
          while (get().queue.length) {
            const op = get().queue[0];
            try {
              const res = await run(op);
              if (op.kind === 'createTrip' && res && typeof res === 'object' && 'inviteCode' in res) {
                hooks?.onCreatedTrip?.(op.args.id, (res as { inviteCode: string }).inviteCode);
              }
              set({ queue: get().queue.slice(1), lastError: null });
            } catch (e: any) {
              // Only drop a change the server has refused for good. Offline, timeouts
              // and server hiccups keep it queued however long that takes.
              const permanent = e instanceof RemoteError && e.permanent;
              if (permanent) {
                // drop it; caller reloads server truth for that group
                if (op.tripId) rejectedTrips.add(op.tripId);
                // a failed group creation makes every later op for it fail too
                const dropTrip = op.kind === 'createTrip' ? op.args.id : null;
                set({
                  queue: get().queue.slice(1).filter((q) => !dropTrip || q.tripId !== dropTrip),
                  lastError: e?.message ?? 'Sync failed',
                });
                continue;
              }
              // network / server hiccup: keep order, try later
              set({
                queue: [{ ...op, tries: op.tries + 1 }, ...get().queue.slice(1)],
                lastError: e?.message ?? 'Offline',
              });
              break;
            }
          }
        } finally {
          set({ flushing: false });
        }
        return [...rejectedTrips];
      },

      pendingFor: (tripId) => get().queue.filter((q) => q.tripId === tripId).length,
      clear: () => set({ queue: [], lastError: null }),
    }),
    {
      name: 'fairpay-outbox-v2',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ queue: s.queue }),
    },
  ),
);
