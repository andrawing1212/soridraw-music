// #1603 고객지원 데이터 공급 지점. 화면은 이 인터페이스만 쓴다.
// 공개 문서 app_settings/support_public 을 1회 getDoc 하고 1시간 동안 로컬 캐시를 쓴다(리스너·폴링 없음).
// 읽기 실패·문서 없음·permission-denied 면 번들의 정적 임시 안내를 그대로 보여 준다.
import { STATIC_SUPPORT_CONTENT } from '../data/supportContent';
import { db } from '../firebase';
import { doc, getDoc } from '../lib/firestoreMeasured';
import {
  FIRESTORE_READ_CACHE_KEYS,
  FIRESTORE_READ_CACHE_TTL_MS,
  readFirestoreReadCache,
  writeFirestoreReadCache,
} from '../lib/firestoreReadCache';
import { createSupportContentSource } from '../lib/supportContent';

export const supportContentSource = createSupportContentSource({
  fallback: STATIC_SUPPORT_CONTENT,
  readCache: () => readFirestoreReadCache<unknown>(FIRESTORE_READ_CACHE_KEYS.supportPublic, FIRESTORE_READ_CACHE_TTL_MS.supportPublic),
  writeCache: (data) => writeFirestoreReadCache(FIRESTORE_READ_CACHE_KEYS.supportPublic, data),
  fetchPublic: async () => {
    const snapshot = await getDoc(doc(db, 'app_settings', 'support_public'));
    return snapshot.exists() ? snapshot.data() : null;
  },
});
