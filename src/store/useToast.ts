import { create } from "zustand";
import { TOAST_MS } from "../ui";

// What just changed, with a way back: one toast at a time, bottom centre,
// for 6 seconds (ToastHost in App). A new one replaces the last.

interface ToastState {
  toast: { id: number; text: string; undo?: () => void } | null;
  show: (text: string, undo?: () => void) => void;
  dismiss: () => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let nextId = 1;

export const useToast = create<ToastState>((set) => ({
  toast: null,
  show: (text, undo) => {
    clearTimeout(timer);
    set({ toast: { id: nextId++, text, undo } });
    timer = setTimeout(() => set({ toast: null }), TOAST_MS);
  },
  dismiss: () => {
    clearTimeout(timer);
    set({ toast: null });
  },
}));
