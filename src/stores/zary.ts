import { atom } from 'nanostores';

export type Reaction = 'success' | 'collections';
export const zaryEvent = atom<{ type: Reaction } | null>(null);

export function reactWithZary(type: Reaction) {
  zaryEvent.set({ type });
}
