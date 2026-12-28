import { create } from 'zustand';

export const useUiStore = create((set) => ({
  toast: null,
  showToast: (message, tone = 'info') => set({ toast: { message, tone, id: Date.now() } }),
  clearToast: () => set({ toast: null }),
}));
