// #1603 서버 버전 기반 조건부 제목 저장 — favorites Rules 후보 정의(통합 전 블록·후보 블록·치환 함수).
//
// 후보 블록은 firestore.rules 에 통합돼 있다(운영 Rules 릴리스는 별도 승인·별도 절차). 이 모듈은 통합 전 favorites
// 블록(CURRENT)과 통합 블록(CANDIDATE)의 단일 정의이며, 시험이 통합본에서 기준선을 복원하고 통합본이 후보와
// 바이트 동일한지 검증하는 데 쓴다. 치환 대상이 바뀌어 있으면 조용히 넘어가지 않고 예외를 던진다.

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

      // 다른 사람의 공개 곡을 저장한 읽기 전용 사본은 앱이 제목 편집을 허용하지 않고, 같은 문서 ID 로 전체를 다시 저장
      // (setDoc merge)하면서 원작자의 새 제목을 덮는다. 이 사본에만 revision 조건을 면제한다.
      // 면제는 "문서 ID 가 explore_shared_ 로 시작" + "저장돼 있는 문서와 요청 모두 sharedReadOnly" 일 때만이다. 문서 ID 는
      // 바꿀 수 없으므로 소유자가 자기 일반 곡(자동 ID)에 sharedReadOnly 를 스스로 켜서 우회할 수 없다.
      function noteIsSharedReadOnlyCopy() {
        return favoriteId.matches('explore_shared_.*') &&
          resource.data.get('sharedReadOnly', false) == true &&
          request.resource.data.get('sharedReadOnly', false) == true;
      }

      function noteRevisionIsSane() {
        return noteTitleRevisionOf(request.resource.data) is int &&
          noteTitleRevisionOf(request.resource.data) >= 0;
      }

      // 비활성 상태: 하트 취소로 제거(favoriteRemoved/saved=false)됐거나 Music Note 휴지통(hidden/favoriteHidden/trashedAt/deletedAt)에 있다.
      function noteIsInactiveState(data) {
        return data.get('favoriteRemoved', false) == true || data.get('saved', true) == false ||
          data.get('hidden', false) == true || data.get('favoriteHidden', false) == true ||
          data.get('trashedAt', null) != null || data.get('deletedAt', null) != null;
      }

      // 비활성 곡을 하트로 다시 저장하는 쓰기(setDoc merge)는 Studio 의 제목을 함께 보낸다(복원 payload 는 위 표식을 모두 해제한다).
      // 비활성 곡은 Music Note 에서 편집할 수 없어 제목 경쟁 대상이 아니므로 "비활성 → 활성" 전이에 한해 제목 revision 조건을
      // 면제한다(revision 은 줄거나 건너뛰지 못한다). 비활성 표식이 하나라도 남은 쓰기·활성 곡의 제목 쓰기는 조건을 따른다.
      function noteIsRemovedStateRestore() {
        return noteIsInactiveState(resource.data) && !noteIsInactiveState(request.resource.data) &&
          noteRevisionIsSane() &&
          (!(noteTitleRevisionOf(resource.data) is int) ||
            noteTitleRevisionOf(request.resource.data) == noteTitleRevisionOf(resource.data) ||
            noteTitleRevisionOf(request.resource.data) == noteTitleRevisionOf(resource.data) + 1);
      }

      // 제목 키가 바뀌면 정확히 +1. 제목이 안 바뀌면 동일 또는 +1:
      //  +1 을 허용하는 이유 — 클라이언트는 서버 값을 읽지 않고 base+1 을 보내므로, 서버에 이미 같은 제목이 있는 재입력·중복 재전송이
      //  거절되면 불필요한 분류 읽기와 실패 문구가 생긴다. 값 손실은 없다(같은 base 의 다른 요청은 충돌로 보류).
      // 저장된 revision 이 정수가 아닌(과거 잘못된 값) 문서는 요청이 올바른 정수로 고치는 쓰기만 통과시켜 영구 잠김을 막는다.
      function validNoteTitleRevision() {
        return noteRevisionIsSane() &&
          (!(noteTitleRevisionOf(resource.data) is int) ||
            (noteTitleKeysChanged()
              ? noteTitleRevisionOf(request.resource.data) == noteTitleRevisionOf(resource.data) + 1
              : (noteTitleRevisionOf(request.resource.data) == noteTitleRevisionOf(resource.data) ||
                 noteTitleRevisionOf(request.resource.data) == noteTitleRevisionOf(resource.data) + 1)));
      }

      allow read: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      allow list: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      // create: titleRevision 은 없거나 0 이상의 정수여야 한다(비정수로 만들어 이후 모든 update 가 잠기는 문서 방지).
      allow create: if isAuthenticated() && request.resource.data.uid == request.auth.uid && noteRevisionIsSane();
      allow delete: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      allow update: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin()) &&
        (noteIsSharedReadOnlyCopy() || noteIsRemovedStateRestore() || validNoteTitleRevision());
    }`;

export function buildTitleRevisionCandidateRules(currentRules) {
  const text = String(currentRules).replace(/\r\n/g, '\n');
  const first = text.indexOf(CURRENT_FAVORITES_BLOCK);
  if (first < 0 || text.indexOf(CURRENT_FAVORITES_BLOCK, first + 1) >= 0) {
    throw new Error('firestore.rules favorites block changed or is not unique; review the title revision candidate before use');
  }
  return text.replace(CURRENT_FAVORITES_BLOCK, CANDIDATE_FAVORITES_BLOCK);
}
