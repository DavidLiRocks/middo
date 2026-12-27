import { create } from "zustand";
import { persist } from "zustand/middleware";
type Preferences = {
  theme: string;
  collapsed: Record<string, boolean>;
  appearance: (theme: string) => void;
  fold: (id: string, value: boolean) => void;
};
export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      theme: "System",
      collapsed: {},
      appearance: (theme) => set({ theme }),
      fold: (id, value) =>
        set((s) => ({ collapsed: { ...s.collapsed, [id]: value } })),
    }),
    { name: "middo.layout.v1" },
  ),
);
