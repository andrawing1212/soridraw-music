import { useSyncExternalStore } from 'react';
import type { SunoRequest } from './ExploreSunoPlayer';

export type Session = { uid: string | null } & (
  | (SunoRequest & { source: 'explore' })
  | (Omit<SunoRequest, 'trigger'> & { source: 'note'; detail: boolean })
);

let active: Session | null = null;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const currentSession = () => active;
export const useSunoSession = () => useSyncExternalStore(subscribe, currentSession, () => null);

export function startSession(next: Session) {
  active = next;
  listeners.forEach(listener => listener());
}

export function stopSession(expected: Session) {
  if (active !== expected) return;
  active = null;
  listeners.forEach(listener => listener());
}

export function revokePublicTrack(id: string) {
  if (active?.source === 'explore' && active.id === id) stopSession(active);
}

export function revokeNoteDocuments(uid: string, ids: readonly string[]) {
  if (active?.source === 'note' && active.uid === uid && ids.includes(active.id)) stopSession(active);
}
