// #1603 서버 버전 기반 조건부 제목 저장 — Rules 후보 (개발·격리 검증 전용, 운영 배포 아님).
//
// 현재 firestore.rules 는 건드리지 않는다. 이 모듈은 현재 파일의 `match /favorites/{favoriteId}`
// 블록 하나만 후보 블록으로 치환한 전체 Rules 텍스트를 만든다. 현재 블록이 바뀌어 있으면
// (치환 대상 불일치) 조용히 넘어가지 않고 예외를 던진다.
// 운영 반영은 별도 승인된 배포 PR에서 같은 치환 결과를 firestore.rules 로 커밋하는 방식이다.

export const CURRENT_FAVORITES_BLOCK = `    // Favorites collection
    match /favorites/{favoriteId} {
      allow read: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      allow list: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      allow create: if isAuthenticated() && request.resource.data.uid == request.auth.uid;
      allow delete: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      allow update: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
    }`;

// 같은 문서의 resource / request.resource 비교만 사용한다: get()/exists() 같은 Rules 종속 읽기 0.
// - 제목 키(title, koreanTitle, englishTitle, displayGenre)가 실제로 바뀌는 쓰기는 titleRevision 이
//   저장된 값 + 1 이어야 한다. 같은 base 의 두 번째 요청, 늦게 도착한 이전 요청은 이미 +1 된 문서와
//   비교되므로 거절된다(서버가 먼저 승인한 저장만 성공).
// - 제목이 바뀌지 않는 쓰기는 titleRevision 을 유지(또는 +1 의 무해한 증가)해야 한다. 비제목 저장(메모,
//   폴더, 하트 등)과 같은 값의 중복 재전송(ACK 유실)은 그대로 통과한다.
// - titleRevision 을 줄이거나 건너뛰거나 정수가 아닌 값으로 바꾸는 쓰기는 거절한다.
// - 관리자 경로도 같은 규칙을 따른다. Admin SDK(Functions/Worker)는 Rules 를 우회하므로 코드 검토 대상이다.
export const CANDIDATE_FAVORITES_BLOCK = `    // Favorites collection
    // SORIDRAW_MUSIC_NOTE_TITLE_REVISION_1603
    match /favorites/{favoriteId} {
      function noteTitleRevisionOf(data) {
        return data.get('titleRevision', 0);
      }

      function noteTitleKeysChanged() {
        return request.resource.data.diff(resource.data).affectedKeys().hasAny([
          'title', 'koreanTitle', 'englishTitle', 'displayGenre'
        ]);
      }

      // 다른 사람의 공개 곡을 저장한 읽기 전용 사본(sharedReadOnly)은 앱이 제목 편집을 허용하지 않고, 같은 문서 ID 로 전체를
      // 다시 저장(setDoc merge)하면서 원작자의 새 제목을 덮는다. 이 사본에는 revision 조건을 적용하지 않는다(소유자 본인 문서 한정).
      function noteIsSharedReadOnlyCopy() {
        return resource.data.get('sharedReadOnly', false) == true &&
          request.resource.data.get('sharedReadOnly', false) == true;
      }

      function validNoteTitleRevision() {
        return noteTitleRevisionOf(resource.data) is int &&
          noteTitleRevisionOf(request.resource.data) is int &&
          (noteTitleKeysChanged()
            ? noteTitleRevisionOf(request.resource.data) == noteTitleRevisionOf(resource.data) + 1
            : (noteTitleRevisionOf(request.resource.data) == noteTitleRevisionOf(resource.data) ||
               noteTitleRevisionOf(request.resource.data) == noteTitleRevisionOf(resource.data) + 1));
      }

      allow read: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      allow list: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      allow create: if isAuthenticated() && request.resource.data.uid == request.auth.uid;
      allow delete: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      allow update: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin()) &&
        (noteIsSharedReadOnlyCopy() || validNoteTitleRevision());
    }`;

export function buildTitleRevisionCandidateRules(currentRules) {
  const text = String(currentRules).replace(/\r\n/g, '\n');
  const first = text.indexOf(CURRENT_FAVORITES_BLOCK);
  if (first < 0 || text.indexOf(CURRENT_FAVORITES_BLOCK, first + 1) >= 0) {
    throw new Error('firestore.rules favorites block changed or is not unique; review the title revision candidate before use');
  }
  return text.replace(CURRENT_FAVORITES_BLOCK, CANDIDATE_FAVORITES_BLOCK);
}
