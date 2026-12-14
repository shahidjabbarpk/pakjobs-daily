import { create } from 'zustand';

/** Height of the loaded tab-bar banner (0 while there is no ad), so lists can pad for it. */
export const useBannerHeight = create<{ height: number; set: (height: number) => void }>()((set) => ({
  height: 0,
  set: (height) => set({ height }),
}));
