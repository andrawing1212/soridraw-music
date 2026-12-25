import { getDefaultTransition } from 'motion/react';

/**
 * motion transition 값에 배율을 곱하는 순수 계산. 배율 1은 호출하지 않는다(scaledMotion.tsx가 props를 그대로 넘긴다).
 * 시간값은 s배, 스프링은 stiffness/s²·damping/s로 바꿔 같은 움직임을 s배 길이로 재생한다.
 * 무한 반복(repeat: Infinity)은 상태 표시라서 그대로 둔다.
 */
type Values = Record<string, unknown>;

const TIME_KEYS = ['duration', 'delay', 'repeatDelay', 'delayChildren', 'staggerChildren', 'visualDuration'];
const SPRING_PHYSICS_KEYS = ['stiffness', 'damping', 'mass'];
// motion의 isTransitionDefined와 같은 기준: 이 키만 있으면 값별 기본 전환이 쓰인다.
const ORCHESTRATION_KEYS = new Set([
  'when', 'delay', 'delayChildren', 'staggerChildren', 'staggerDirection', 'repeat', 'repeatType', 'repeatDelay', 'from', 'elapsed',
]);

const isPlainObject = (value: unknown): value is Values =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;

const isDefined = (transition: Values) => Object.keys(transition).some(
  (key) => !ORCHESTRATION_KEYS.has(key) && transition[key] !== undefined && !isPlainObject(transition[key]),
);

export function scaleTransition(transition: Values, scale: number): Values {
  const result: Values = {};
  for (const [key, value] of Object.entries(transition)) {
    result[key] = isPlainObject(value) ? scaleTransition(value, scale) : value;
  }
  if (transition.repeat === Infinity || transition.type === 'inertia') return result;
  if (!isDefined(transition)) {
    for (const key of TIME_KEYS) {
      if (typeof result[key] === 'number') result[key] = (result[key] as number) * scale;
    }
    return result;
  }
  if (scale === 0) {
    const nested = Object.fromEntries(Object.entries(result).filter(([, value]) => isPlainObject(value)));
    return { ...nested, duration: 0, delay: 0 };
  }

  const isPhysicsSpring = SPRING_PHYSICS_KEYS.some((key) => transition[key] !== undefined)
    || (transition.type === 'spring' && transition.duration === undefined && transition.bounce === undefined
      && transition.visualDuration === undefined);
  if (isPhysicsSpring) {
    result.stiffness = ((transition.stiffness as number | undefined) ?? 100) / (scale * scale);
    result.damping = ((transition.damping as number | undefined) ?? 10) / scale;
    if (typeof transition.restSpeed === 'number') result.restSpeed = transition.restSpeed / scale;
  } else if (transition.type !== false && transition.duration === undefined) {
    // 이징만 지정한 전환은 motion 기본 길이(keyframes 0.3초, spring 0.8초)를 쓴다.
    result.duration = transition.type === 'spring' ? 0.8 : 0.3;
  }
  for (const key of TIME_KEYS) {
    if (typeof result[key] === 'number') result[key] = (result[key] as number) * scale;
  }
  return result;
}

/** 전환이 지정되지 않은 값에는 motion이 고를 기본 전환을 명시한 뒤 배율을 적용한다. */
export function scaleTargetTransition(target: Values, inherited: Values | undefined, scale: number): Values {
  const base = (target.transition as Values | undefined) ?? inherited ?? {};
  const complete: Values = { ...base };
  if (!isDefined(base) && base.default === undefined) {
    for (const [key, value] of Object.entries(target)) {
      if (key === 'transition' || key === 'transitionEnd' || base[key] !== undefined) continue;
      complete[key] = {
        ...getDefaultTransition(key, { keyframes: Array.isArray(value) ? value : [null, value] } as never),
        ...(base.delay !== undefined ? { delay: base.delay } : null),
      };
    }
  }
  return { ...target, transition: scaleTransition(complete, scale) };
}

const TARGET_PROPS = ['animate', 'exit', 'whileHover', 'whileTap', 'whileFocus', 'whileDrag', 'whileInView'];

/** motion 요소 props 전체에 배율을 적용한 새 props를 만든다. */
export function scaleMotionProps<P extends object>(props: P, scale: number): P {
  const source = props as Values;
  const inherited = source.transition as Values | undefined;
  const next: Values = { ...source };
  for (const key of TARGET_PROPS) {
    if (isPlainObject(source[key])) next[key] = scaleTargetTransition(source[key] as Values, inherited, scale);
  }
  if (isPlainObject(source.variants)) {
    next.variants = Object.fromEntries(Object.entries(source.variants).map(([name, variant]) => [
      name, isPlainObject(variant) ? scaleTargetTransition(variant, inherited, scale) : variant,
    ]));
  }
  if (inherited) next.transition = scaleTransition(inherited, scale);
  return next as P;
}
