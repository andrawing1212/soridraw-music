import { connectFunctionsEmulator, getFunctions as realGet } from '@firebase/functions';
export * from '@firebase/functions';
// Functions 는 실행하지 않는다. 같은 origin 의 mock 이 항상 "사용 불가"로 답한다.
const connected = new WeakSet<object>();
export const getFunctions: typeof realGet = (...args) => {
  const fns = realGet(...args);
  if (!connected.has(fns)) {
    connected.add(fns);
    connectFunctionsEmulator(fns, window.location.hostname, Number(window.location.port));
  }
  return fns;
};
