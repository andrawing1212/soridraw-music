import { connectAuthEmulator, getAuth as realGetAuth, initializeAuth as realInitializeAuth } from '@firebase/auth';
export * from '@firebase/auth';
const connected = new WeakSet<object>();
const connect = <T extends object>(auth: T): T => {
  if (!connected.has(auth)) {
    connected.add(auth);
    connectAuthEmulator(auth as never, window.location.origin, { disableWarnings: true });
  }
  return auth;
};
export const initializeAuth: typeof realInitializeAuth = (...args) => connect(realInitializeAuth(...args));
export const getAuth: typeof realGetAuth = (...args) => connect(realGetAuth(...args));
