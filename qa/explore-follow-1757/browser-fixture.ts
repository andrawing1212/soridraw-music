// Runs the exact src/services/exploreFollowSyncService.ts via esbuild.
import {
  publishExploreFollowSync377,
  subscribeExploreFollowSync377,
  type ExploreFollowSyncSignal377,
} from '../../src/services/exploreFollowSyncService';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInAnonymously,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';
import { qaAuth1757 } from './emulator-firebase';

let stop: null | (() => void) = null;
const received: ExploreFollowSyncSignal377[] = [];
const stream: boolean[] = [];
const ready = async (): Promise<string> => {
  await qaAuth1757.authStateReady();
  return qaAuth1757.currentUser?.uid || '';
};
(window as any).qa1757 = Object.freeze({
  async signup(email: string, password: string) {
    await setPersistence(qaAuth1757, browserLocalPersistence);
    return (await createUserWithEmailAndPassword(qaAuth1757, email, password)).user.uid;
  },
  async login(email: string, password: string) {
    await setPersistence(qaAuth1757, browserLocalPersistence);
    return (await signInWithEmailAndPassword(qaAuth1757, email, password)).user.uid;
  },
  async anon() {
    await setPersistence(qaAuth1757, browserLocalPersistence);
    return (await signInAnonymously(qaAuth1757)).user.uid;
  },
  uid: ready,
  async subscribe() {
    const uid = await ready();
    if (!uid) throw Error('QA1757_AUTH_NOT_READY');
    stop?.();
    stop = subscribeExploreFollowSync377(uid, (signal) => received.push(signal), value => stream.push(value));
    return uid;
  },
  async publish(targetUid: string, following: boolean, actorFollowingCount: number, targetFollowerCount: number) {
    const uid = await ready();
    if (!uid) throw Error('QA1757_AUTH_NOT_READY');
    return publishExploreFollowSync377(uid, {targetUid, following, actorFollowingCount, targetFollowerCount});
  },
  received: () => received.map(x => ({...x})),
  stream: () => [...stream],
  clear: () => { received.length = 0; },
  dispose: () => { stop?.(); stop = null; },
});
