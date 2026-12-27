// 관리자 '기능 관리'의 저장·게시 호출 (#1603 PR5). 버튼을 눌렀을 때만 호출한다(자동 호출·리스너·폴링 0).
// 권한·키·상태·revision·ETag 판정은 모두 서버(adminSetFeatureFlags)가 한다.
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';

export const callFeatureFlagFunction = async (request: Record<string, unknown>): Promise<unknown> => (
  (await httpsCallable(functions, 'adminSetFeatureFlags')(request)).data
);
