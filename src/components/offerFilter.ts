'use client';

// Delat filter mellan knapparna i toppen och listan/kalendern nedanför.
import { useSyncExternalStore } from 'react';

let current: string | null = null;
const listeners = new Set<() => void>();

export function setOfferFilter(v: string | null) {
  current = v;
  listeners.forEach((l) => l());
}

export function useOfferFilter(): string | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );
}

export type OfferCat = { id: string; label: string; kind: 'class' | 'course' | 'treatment' };
