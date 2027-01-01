# #1604 비공개 창작물 관리자 접근 축소 — 미적용 후보

**실제 Rules 적용은 별도 디렉터 승인 대상이다. 이 폴더·PR 병합만으로는 운영에 반영되지 않는다.**

| 파일 | 내용 |
| --- | --- |
| `deployed-before.rules` | 2027-01-02 03:06 KST 에 1회 조회한 기본 DB 배포 원문(줄바꿈만 LF). **복구 기준** |
| `candidate.rules` | 위 원문에 축소분만 적용한 **배포 후보**. 1:1 문의 블록 없음 |

## 직전 릴리스 식별

- 릴리스 `cloud.firestore`(기본 DB), 갱신 `2026-12-26T16:33:58.446669Z`
- ruleset 생성 `2026-12-26T16:33:55.302751Z`, 파일 1개
- `deployed-before.rules` SHA-256 `61665699c9d37790ca4ca09318b5e305b00e523e1291393aa848c7c129af0dfd`
- ruleset ID 는 조회 때 남기지 않았다. 적용 직전 단계에서 기록한다.

## 적용 절차 (승인 후)

1. 현재 릴리스를 읽어 ruleset ID 를 기록한다. 원문(LF) SHA-256 이 위 값과 **다르면 중단**하고 후보를 새 원문 기준으로 다시 만든다.
2. 빈 임시 폴더에 `candidate.rules` 와 `{"firestore":{"rules":"candidate.rules"}}` 만 담은 `firebase.json` 을 둔다.
3. 그 폴더에서 `firebase deploy --only firestore:rules --project <정식·PREVIEW 공용 프로젝트>` 를 1회 실행한다.
4. 릴리스를 다시 읽어 SHA-256 이 후보와 같은지 확인한다.
5. 실계정 확인: 일반 회원의 뮤직노트·최근 생성곡·플레이리스트 저장/삭제/복구와 다른 기기 반영, 공유와 공유 해제, 관리자의 회원 목록·등급 저장.

**저장소의 `firestore.rules` 를 그대로 배포하지 않는다.** 아직 적용 전인 1:1 문의 블록이 함께 나간다.

## 복구 절차

- 조건: 정상 저장·조회가 `permission-denied` 로 실패하거나 4번 해시가 다르다.
- 방법: Firebase 콘솔 Rules 기록에서 1번에서 적어 둔 ruleset 으로 되돌리거나, 같은 방식으로 `deployed-before.rules` 를 1회 배포한다.
- 확인: 릴리스 SHA-256 이 위 직전 값과 같아야 한다.
- Rules 되돌림은 데이터를 바꾸지 않는다.

## 되돌아갈 수 있는 경로

`preview` 브랜치의 `firebase-shared-rules-058-explore-like-sync.yml` 은 트리거 파일 push 나 수동 실행 때 **`preview` 의 `firestore.rules`** 를 같은 프로젝트에 배포한다. 실행되면 축소 전 상태로 돌아가므로 적용 후 사용하지 않는다.

## 격리 검사

```
FIRESTORE_EMULATOR_HOST=127.0.0.1:<port> node --test test/privateCreationAccessRules1604.emulator.test.mjs
```

## 별도 선택 후보 (이 PR 범위 밖)

- 이름 있는 Firestore DB 의 옛 릴리스: 전체 거부(`allow read, write: if false`) Rules. 사용처·남은 데이터 확인이 먼저다.
- 비공개 공유(`suno_shares`, `music_note_shares`)의 관리자 읽기 제거. 게시물 내림 운영과 겹친다.
