import { create } from 'zustand';

interface AppStore {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  lastN: string;
  setLastN: (n: string) => void;
}

export const useStore = create<AppStore>((set) => ({
  activeTab: 'Overview',
  setActiveTab: (tab) => set({ activeTab: tab }),
  lastN: '',
  setLastN: (n) => set({ lastN: n }),
}));
