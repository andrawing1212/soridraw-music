import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  ANIMATION_SCALE_VALUES,
  DEFAULT_ANIMATION_SCALES,
  getSavedAnimationScales,
  sameAnimationScales,
  saveAnimationScales,
  subscribeAnimationScales,
  type AnimationScaleCategory,
  type AnimationScales,
  type AnimationScaleValue,
} from '../lib/animationScale';

const ROWS: ReadonlyArray<{ category: AnimationScaleCategory; label: string; description: string }> = [
  { category: 'popup', label: '팝업창 애니메이션 배율', description: '팝업창, 메뉴, 도움말, 알림이 열리고 닫힐 때' },
  { category: 'screen', label: '화면 전환 애니메이션 배율', description: '좌우 패널을 접거나 화면 구성이 바뀔 때' },
  { category: 'animator', label: 'Animator 길이 배율', description: '카드 펼침·접힘, 버튼, 페이드 등 그 밖의 움직임' },
];

const formatScale = (value: AnimationScaleValue) => (value === 0 ? '사용 안 함' : `${value}배`);
const formatOption = (value: AnimationScaleValue) => (value === 1 ? '1배 (기본)' : formatScale(value));

/**
 * 마이페이지 > 설정 > 애니메이션 배율. 고른 값은 초안(draft)일 뿐이고, 저장을 눌러야 세 값을 한 번에
 * 이 기기에 저장·적용한다. 저장하지 않고 나가면 초안은 화면과 함께 사라지고 기존 값이 그대로 유지된다.
 * 초안은 저장값과 다르게 고른 행만 갖는다. 손대지 않은 행은 다른 탭에서 저장한 값을 따라가므로 덮어쓰지 않는다.
 */
export default function AnimationScaleSettings() {
  const saved = useSyncExternalStore(subscribeAnimationScales, getSavedAnimationScales, getSavedAnimationScales);
  const [edits, setEdits] = useState<Partial<AnimationScales>>({});
  const [openRow, setOpenRow] = useState<AnimationScaleCategory | null>(null);
  // 저장 결과 안내는 그때의 저장값이 그대로인 동안만 보여 준다.
  const [outcome, setOutcome] = useState<{ ok: boolean; saved: AnimationScales } | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const rowButtons = useRef<Partial<Record<AnimationScaleCategory, HTMLButtonElement | null>>>({});
  const baseId = useId();
  const draft: AnimationScales = { ...saved, ...edits };
  const result = outcome?.saved === saved ? (outcome.ok ? 'saved' : 'failed') : null;
  const dirty = !sameAnimationScales(draft, saved);

  useEffect(() => {
    if (!openRow) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!listRef.current?.contains(event.target as Node)) setOpenRow(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [openRow]);

  const changeDraft = (next: AnimationScales) => {
    setEdits(Object.fromEntries(ROWS.map((row) => row.category)
      .filter((category) => next[category] !== saved[category])
      .map((category) => [category, next[category]])));
    setOutcome(null);
  };

  const closeMenu = (category: AnimationScaleCategory) => {
    setOpenRow(null);
    rowButtons.current[category]?.focus();
  };

  const handleSave = () => {
    setOpenRow(null);
    const ok = saveAnimationScales(draft);
    if (ok) setEdits({});
    setOutcome({ ok, saved: getSavedAnimationScales() });
  };

  return (
    <section className="my-page-anim rounded-3xl bg-[#29292a] p-5" aria-labelledby={`${baseId}-title`}>
      <h2 id={`${baseId}-title`} className="my-page-section-title text-lg font-black">애니메이션</h2>
      <p className="mt-2 text-sm leading-relaxed text-white/56">
        화면 움직임의 길이를 조절합니다. 이 기기에만 저장되며, 저장을 눌러야 적용됩니다.
      </p>

      <ul ref={listRef} className="my-page-anim-list">
        {ROWS.map(({ category, label, description }) => {
          const open = openRow === category;
          const menuId = `${baseId}-${category}`;
          return (
            <li key={category}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && open) { event.stopPropagation(); closeMenu(category); }
              }}>
              <div className="my-page-anim-row">
                <div className="min-w-0 flex-1">
                  <p id={`${menuId}-label`} className="text-sm font-black text-zinc-100">{label}</p>
                  <p id={`${menuId}-desc`} className="mt-1 text-xs leading-relaxed text-white/56">{description}</p>
                </div>
                {/* 설명·빈 공간은 반응하지 않는다. 현재 배율과 화살표만 메뉴를 펼치고 접는다. */}
                <button
                  ref={(node) => { rowButtons.current[category] = node; }}
                  type="button"
                  className="my-page-anim-trigger"
                  aria-labelledby={`${menuId}-label ${menuId}-value`}
                  aria-describedby={`${menuId}-desc`}
                  aria-expanded={open}
                  aria-controls={open ? menuId : undefined}
                  onClick={() => setOpenRow(open ? null : category)}
                >
                  <span id={`${menuId}-value`} className="my-page-anim-value" data-changed={draft[category] !== saved[category] || undefined}>
                    {formatScale(draft[category])}
                  </span>
                  <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-white/56 ${open ? 'rotate-180' : ''}`} />
                </button>
              </div>
              {open && (
                <div id={menuId} role="group" aria-label={`${label} 선택`} className="my-page-anim-menu">
                  {ANIMATION_SCALE_VALUES.map((value) => {
                    const selected = draft[category] === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={selected}
                        className="my-page-anim-option"
                        onClick={() => { changeDraft({ ...draft, [category]: value }); closeMenu(category); }}
                      >
                        <span>{formatOption(value)}</span>
                        {selected && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-col gap-3 @lg:flex-row @lg:items-center @lg:justify-between">
        <p
          role={result === 'failed' ? 'alert' : 'status'}
          className={`text-xs leading-relaxed ${result ? 'font-bold text-zinc-200' : 'text-white/56'}`}
        >
          {result === 'saved' && '저장했습니다. 지금부터 바로 적용됩니다.'}
          {result === 'failed' && '저장하지 못했습니다. 기존 설정을 그대로 유지합니다. 브라우저 저장 공간을 확인한 뒤 다시 저장해 주세요.'}
          {!result && dirty && '아직 저장하지 않았습니다. 저장하면 바로 적용됩니다.'}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => { setOpenRow(null); changeDraft(DEFAULT_ANIMATION_SCALES); }}
            disabled={sameAnimationScales(draft, DEFAULT_ANIMATION_SCALES)}
            className="my-page-anim-reset"
          >
            기본값 복원
          </button>
          <button
            type="button"
            onClick={() => { setOpenRow(null); changeDraft(saved); }}
            disabled={!dirty}
            className="my-page-anim-action bg-[#424245] text-[#f7f7f8]"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!dirty}
            className="my-page-anim-action bg-[#ffbb22] text-black"
          >
            저장
          </button>
        </div>
      </div>
    </section>
  );
}
