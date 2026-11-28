import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ShareChannel = 'whatsapp' | 'telegram' | 'sms' | 'system';
/** ask = alert after each expense; every = open the share screen automatically (Pro); off = never prompt */
export type ShareMode = 'ask' | 'every' | 'off';

export const CHANNEL_LABEL: Record<ShareChannel, string> = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  sms: 'Messages / SMS',
  system: 'Any app (share sheet)',
};
export const MODE_LABEL: Record<ShareMode, string> = {
  ask: 'Ask me each time',
  every: 'Auto-open after every expense',
  off: 'Never prompt',
};

type Prefs = {
  channel: ShareChannel;
  mode: ShareMode;
  setChannel: (c: ShareChannel) => void;
  setMode: (m: ShareMode) => void;
};

export const useSharePrefs = create<Prefs>()(
  persist(
    (set) => ({
      channel: 'whatsapp',
      mode: 'ask',
      setChannel: (channel) => set({ channel }),
      setMode: (mode) => set({ mode }),
    }),
    { name: 'fairpay-share-prefs', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
