import { forwardRef, useSyncExternalStore, type ComponentProps, type ComponentType, type Ref } from 'react';
import { AnimatePresence, motion as baseMotion } from 'motion/react';
import {
  getEffectiveAnimationScales,
  subscribeAnimationScales,
  type AnimationScaleCategory,
} from './animationScale';
import { scaleMotionProps } from './scaledMotionTransition';

/**
 * 앱의 모든 motion 요소는 'motion/react' 대신 이 모듈을 쓴다. 애니메이션 배율은 여기서 한 번만 곱한다.
 * motionScale: 'popup' | 'screen' | 'animator'(기본) | 'none'(드래그 등 배율 제외).
 * 1배에서는 props를 그대로 넘기므로 기존 타이밍과 같다.
 */
type MotionScaleProps = { motionScale?: AnimationScaleCategory | 'none' };
type Tag = 'div' | 'button' | 'section';
type ScaledMotion = { [K in Tag]: ComponentType<ComponentProps<(typeof baseMotion)[K]> & MotionScaleProps> };

const createScaled = (tag: Tag) => {
  const Base = baseMotion[tag] as ComponentType<Record<string, unknown>>;
  const Scaled = forwardRef(function ScaledMotionElement(
    { motionScale = 'animator', ...props }: MotionScaleProps & Record<string, unknown>,
    ref: Ref<unknown>,
  ) {
    const scales = useSyncExternalStore(subscribeAnimationScales, getEffectiveAnimationScales, getEffectiveAnimationScales);
    const scale = motionScale === 'none' ? 1 : scales[motionScale];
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

export { AnimatePresence };
