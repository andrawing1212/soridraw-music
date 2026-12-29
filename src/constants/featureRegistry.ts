// 기능 공개(Feature Flag) 코드 등록부 (#1603). 순수 데이터만 둔다: 서버 R/W 0, 저장·구독·DOM 접근 없음.
// 원격 값은 "상태"만 가진다. 어떤 키가 있는지, 종류·부모·기본값이 무엇인지는 이 파일이 원본이다.
//
// [상태] off = 관리자 포함 전원 차단 · admin = 확인된 관리자 · member = 로그인 사용자 · public = flag 단계 통과
//        public 도 기존 로그인·요금제·서버 게이트를 생략하지 않는다.
//
// [종류와 코드 기본값]
//   page    기존 페이지. 기본 public = 추가 제한 없음(현행 유지).
//   feature 신규 기능. 기본 off.
//   version 기존 화면의 신규 버전. 기본 off. 상태 = 신규 버전을 볼 수 있는 대상(off = 전원 기존 버전).
//           admin(선공개) 단계에서만 관리자가 기기별로 버전을 고른다(선택 전 기존 버전, 설계 3-2·D4).
//           member·public 으로 공개하면 대상 전원(관리자 포함)이 신규 버전이다.
//
// [키 이름]
//   페이지: page.<메뉴 키>                     예) page.studio
//   내부 기능·버전: <영역>.<기능>[.<세부>]     예) studio.create.<기능>, musicNote.<기능>, explore.<기능>
//
// [등록 방법]
//   1. FEATURE_DEFINITIONS 에 feature('studio.create.<기능>', 'page.studio') 또는 version(...) 을 추가한다.
//   2. parent 는 반드시 등록된 키다. 부모(와 그 조상)의 flag 가 막으면 자식도 막힌다.
//      version 키는 부모가 될 수 없다. 신규 버전 안에만 있는 내부 기능은 호출부가 그 버전의 usesNewVersion 과 AND 한다.
//   3. 호출부는 evaluateFeatureAccess(src/lib/featureAccess.ts)에 소속 페이지의 "기존" 메뉴 판정을 parentAllowed 로 넘긴다.
//   4. 등록부에 없는 키는 항상 차단되며, 원격에만 있는 키는 무시된다.
//
// 이메일 인증(/auth/*)과 관리자(/admin/*)는 flag 대상이 아니므로 등록하지 않는다(잠기면 안 된다).
// 원격 값은 누구나 읽을 수 있으므로 키 이름에 비밀을 담지 않는다.

export const FEATURE_STATES = ['off', 'admin', 'member', 'public'] as const;
export type FeatureState = typeof FEATURE_STATES[number];
export type FeatureKind = 'page' | 'feature' | 'version';

export type FeatureDefinition = Readonly<{
  key: string;
  kind: FeatureKind;
  parent: string | null;
  codeDefault: FeatureState;
}>;

export const page = (key: string): FeatureDefinition => (
  Object.freeze({ key, kind: 'page', parent: null, codeDefault: 'public' })
);
export const feature = (key: string, parent: string): FeatureDefinition => (
  Object.freeze({ key, kind: 'feature', parent, codeDefault: 'off' })
);
export const version = (key: string, parent: string): FeatureDefinition => (
  Object.freeze({ key, kind: 'version', parent, codeDefault: 'off' })
);

export const FEATURE_DEFINITIONS: readonly FeatureDefinition[] = Object.freeze([
  page('page.home'),
  page('page.studio'),
  page('page.musicNote'),
  page('page.library'),
  page('page.explore'),
  feature('explore.sunoEmbedPlayback', 'page.explore'),
  feature('explore.sunoResponsivePlayer', 'page.explore'),
  feature('musicNote.sunoEmbedPlayback', 'page.musicNote'),
  feature('explore.sunoHiddenPlayback', 'explore.sunoResponsivePlayer'),
  page('page.support'),
  page('page.myPage'),
  page('page.lab'),
]);
