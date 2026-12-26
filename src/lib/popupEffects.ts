/**
 * 팝업 등장·닫힘 효과 표. motion 요소에 popup="이름"을 주면 lib/scaledMotion.tsx가 적용하고 '팝업창' 배율을 곱한다.
 *
 * - 값은 2664ffa58(체감 속도용 일괄 제거) 직전의 팝업별 원래 디자인·타이밍이다. 새로 정한 값이 아니다.
 * - 원래 효과가 없던 팝업은 같은 화면의 형제 팝업 값을 그대로 쓴다(noteDialog, sectionEditor, menu).
 * - 독립 overlay의 opacity와 최소 transform(y, scale)만 쓴다. 크기·위치 같은 레이아웃 속성은 넣지 않는다.
 * - 이미 initial/animate/exit가 있는 팝업에는 쓰지 않는다(중복 적용 금지).
 */
type Pose = { opacity?: number; y?: number; scale?: number };
type PopupEffect = { from: Pose; exit?: Pose; transition?: Record<string, unknown> };

const SOFT = [0.22, 1, 0.36, 1];
const SPRING_MODAL = { type: 'spring', duration: 0.4, bounce: 0.3 };

const effects = {
  // 배경(dim)
  backdrop: { from: { opacity: 0 } },
  backdropFast: { from: { opacity: 0 }, transition: { duration: 0.16 } },
  genreBackdrop: { from: { opacity: 0 }, transition: { duration: 0.15, ease: 'easeOut' } },
  // Studio
  studioModal: { from: { opacity: 0, scale: 0.95, y: 20 }, transition: SPRING_MODAL },
  cycleKeyword: { from: { opacity: 0, scale: 0.95, y: 20 }, transition: { type: 'spring', duration: 0.28, bounce: 0.15 } },
  guideTemplate: { from: { opacity: 0, scale: 0.95, y: 20 } },
  genreSelect: { from: { opacity: 0, scale: 0.96, y: 24 }, transition: { type: 'spring', stiffness: 280, damping: 24 } },
  genreHierarchy: { from: { opacity: 0, scale: 0.97, y: 10 }, transition: { duration: 0.18, ease: 'easeOut' } },
  scaleDialog: { from: { opacity: 0, scale: 0.95 } },
  sectionEditor: { from: { opacity: 0, scale: 0.98, y: 12 }, transition: { duration: 0.16 } },
  vocalTone: { from: { opacity: 0, y: -6 }, transition: { duration: 0.14, ease: 'easeOut' } },
  // 공통
  generateSettings: { from: { opacity: 0, scale: 0.94, y: 12 } },
  apiKey: { from: { opacity: 0, scale: 0.98, y: 16 } },
  // 메뉴는 분할바를 누르는 순간 닫히므로, 닫힘은 합성 단계만 쓰는 opacity로 끝낸다.
  menu: { from: { opacity: 0, y: 4 }, exit: { opacity: 0 }, transition: { duration: 0.15, ease: 'easeOut' } },
  // Music Note / Library
  noteDetail: { from: { opacity: 0, scale: 0.965, y: 18 }, exit: { opacity: 0, scale: 0.97, y: 18 }, transition: { duration: 0.18, ease: 'easeOut' } },
  trackDetail: { from: { opacity: 0, scale: 0.94, y: 18 } },
  noteDialog: { from: { opacity: 0, scale: 0.96, y: 14 }, transition: { duration: 0.18, ease: SOFT } },
  folderPicker: { from: { opacity: 0, scale: 0.98, y: 12 }, exit: { opacity: 0 }, transition: { duration: 0.08, ease: SOFT } },
  kakaoWarning: { from: { opacity: 0, scale: 0.96, y: 24 } },
  sunoGuide: { from: { opacity: 0, scale: 0.96, y: 14 }, transition: { duration: 0.18 } },
  sunoUrl: { from: { opacity: 0, scale: 0.96, y: 12 }, transition: { duration: 0.18 } },
  // 효과 없이 즉시 표시(모바일 섹션 커스텀: 05100896d 깜박임 수정 유지)
  instant: { from: {}, transition: { duration: 0 } },
} satisfies Record<string, PopupEffect>;

export type PopupEffectName = keyof typeof effects;

const REST: Required<Pose> = { opacity: 1, scale: 1, y: 0 };

const toMotionProps = ({ from, exit = from, transition }: PopupEffect) => ({
  initial: Object.keys(from).length > 0 ? from : false,
  animate: Object.fromEntries((Object.keys(from) as Array<keyof Pose>).map((key) => [key, REST[key]])),
  exit,
  ...(transition ? { transition } : null),
});

/** 렌더마다 새 객체를 만들지 않도록 한 번만 계산해 둔다. */
export const POPUP_MOTION_PROPS = Object.fromEntries(
  Object.entries(effects).map(([name, effect]) => [name, toMotionProps(effect)]),
) as Record<PopupEffectName, ReturnType<typeof toMotionProps>>;
