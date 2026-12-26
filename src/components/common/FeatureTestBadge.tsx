// 확인된 관리자가 아직 공개 전인 신규 기능·버전을 실제로 쓰는 동안에만 보이는 표시 (#1603).
// 사용법은 useFeatureTestBadge 주석 참고. 그 밖에는 아무것도 그리지 않는다.
import type { FeatureDefinition } from '../../constants/featureRegistry';
import { useFeatureTestBadge } from '../../hooks/useFeatureTestBadge';
import type { FeatureAccessResult } from '../../lib/featureAccess';

export default function FeatureTestBadge({ featureKey, access, registry, className = '' }: {
  featureKey: string;
  /** 화면을 그릴 때 쓴 useFeatureAccess 결과. */
  access: FeatureAccessResult;
  registry?: readonly FeatureDefinition[];
  /** 배치용 여백·정렬만 넘긴다. */
  className?: string;
}) {
  if (!useFeatureTestBadge(featureKey, access, registry)) return null;
  return (
    <span data-testid={`feature-test-badge-${featureKey}`} className={`inline-block rounded-full bg-[#ffbb22] px-2 py-0.5 text-[10px] font-black text-black ${className}`}>
      TEST · NEW
    </span>
  );
}
