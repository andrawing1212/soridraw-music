import { Fragment, forwardRef, useRef, useSyncExternalStore, type ComponentProps, type ComponentType, type ReactNode, type Ref } from 'react';
import { AnimatePresence, motion as baseMotion, useIsPresent } from 'motion/react';
import {
  getEffectiveAnimationScales,
  subscribeAnimationScales,
  type AnimationScaleCategory,
} from './animationScale';
import { POPUP_MOTION_PROPS, type PopupEffectName } from './popupEffects';
import { scaleMotionProps } from './scaledMotionTransition';

/**
 * 앱의 모든 motion 요소는 'motion/react' 대신 이 모듈을 쓴다. 애니메이션 배율은 여기서 한 번만 곱한다.
 * motionScale: 'popup' | 'screen' | 'animator'(기본) | 'none'(드래그 등 배율 제외).
 * popup: 팝업 효과 이름(lib/popupEffects.ts). initial/animate/exit/transition과 motionScale="popup"을 대신한다.
 *   닫히는 동안에는 inert라서 클릭·키 입력을 받지 않는다(저장·생성 중복 실행 방지, 뒤 화면 바로 조작 가능).
 * 1배에서는 props를 그대로 넘기므로 기존 타이밍과 같다.
 */
type MotionScaleProps = { motionScale?: AnimationScaleCategory | 'none'; popup?: PopupEffectName };
type Tag = 'div' | 'button' | 'section';
type ScaledMotion = { [K in Tag]: ComponentType<ComponentProps<(typeof baseMotion)[K]> & MotionScaleProps> };

const swallow = (event: { preventDefault(): void; stopPropagation(): void }) => {
  event.preventDefault();
  event.stopPropagation();
};
/** 닫히는 팝업. inert는 포커스를 다음 프레임에 풀기 때문에, 그 사이의 Enter 연타도 막는다. */
const CLOSING_PROPS = { inert: true, onClickCapture: swallow, onKeyDownCapture: swallow };

const createScaled = (tag: Tag) => {
  const Base = baseMotion[tag] as ComponentType<Record<string, unknown>>;
  const Scaled = forwardRef(function ScaledMotionElement(
    { popup, motionScale = popup ? 'popup' : 'animator', ...rest }: MotionScaleProps & Record<string, unknown>,
    ref: Ref<unknown>,
  ) {
    const isPresent = useIsPresent();
    const scales = useSyncExternalStore(subscribeAnimationScales, getEffectiveAnimationScales, getEffectiveAnimationScales);
    const scale = motionScale === 'none' ? 1 : scales[motionScale];
    const props: Record<string, unknown> = popup ? { ...rest, ...POPUP_MOTION_PROPS[popup], ...(isPresent ? null : CLOSING_PROPS) } : rest;
    // 배율 0: 투명한 첫 프레임 없이 바로 보인다.
    if (popup && scale === 0) props.initial = false;
    return <Base {...(scale === 1 ? props : scaleMotionProps(props, scale))} ref={ref} />;
  });
  Scaled.displayName = `scaledMotion.${tag}`;
  return Scaled;
};

export const motion = {
  div: createScaled('div'),
  button: createScaled('button'),
  section: createScaled('section'),
} as unknown as ScaledMotion;

/** 팝업 바깥 틀(움직이지 않는 전체 화면 div). 닫히는 동안 뒤 화면 조작을 막지 않는다. */
export function PopupFrame(props: ComponentProps<'div'>) {
  const isPresent = useIsPresent();
  return <div {...props} {...(isPresent ? null : CLOSING_PROPS)} />;
}

/**
 * blur 배경 팝업의 공통 구조(Library 상세창 기준): 움직이지 않는 틀 + 독립 배경 + 패널.
 * 틀이나 조상의 opacity를 애니메이션하면 전환이 끝나는 프레임에야 blur가 나타나므로 배경만 따로 움직인다.
 *
 * onDismiss: 배경을 누르고 같은 곳에서 click까지 끝났을 때만 닫는다. pointerup·mousedown에서 닫으면
 * 같은 터치의 click이 뒤 화면 버튼으로 넘어간다. 패널에서 시작한 drag는 닫지 않는다.
 */
export function PopupLayer({ onDismiss, className = '', children, onClick, onPointerDownCapture, ...rest }:
  ComponentProps<'div'> & { onDismiss?: () => void }) {
  const pressedInside = useRef(false);
  return (
    <PopupFrame
      {...rest}
      className={`soridraw-popup-layer ${className}`}
      onPointerDownCapture={(event) => {
        pressedInside.current = event.target !== event.currentTarget;
        onPointerDownCapture?.(event);
      }}
      onClick={(event) => {
        onClick?.(event);
        if (!onDismiss || event.target !== event.currentTarget || pressedInside.current) return;
        event.stopPropagation();
        onDismiss();
      }}
    >
      <motion.div popup="backdrop" aria-hidden="true" className="soridraw-popup-backdrop pointer-events-none fixed inset-0 -z-10" />
      {children}
    </PopupFrame>
  );
}

/**
 * 자체 상태를 가진 팝업 컴포넌트용 AnimatePresence. 열 때마다 새 key를 줘서,
 * 닫히는 도중 다시 열어도 이전 입력·단계가 남지 않고 처음 상태로 시작한다. 자식은 {열림 && (<팝업 />)} 하나만 둔다.
 */
export function PopupPresence({ children }: { children: ReactNode }) {
  const open = Boolean(children);
  const session = useRef({ open: false, id: 0 });
  if (open && !session.current.open) session.current.id += 1;
  session.current.open = open;
  return <AnimatePresence>{open && <Fragment key={session.current.id}>{children}</Fragment>}</AnimatePresence>;
}

export { AnimatePresence, useIsPresent };
