# 관리자 페이지 PREVIEW ↔ main 비교 (2026-12-05)

기준: `origin/main` 91e003cdf ↔ `origin/preview`. 읽기 전용 비교이며 코드, 사용자 데이터, 서버 권한, 배포는 변경하지 않았다.

## 범위
요청 범위는 회원 관리, 통계, Suno·Gemini 관리자 기능이다. 앱 설정, 제목 편집, 가사 버전, 뮤직노트 저장 경로는 제외한다.

## 라우트
`/admin/master`, `/admin/users`, `/admin/suno-api`, `/admin/app-settings`, `/admin/gemini-audit` 라우트와 권한 키(`userManagement`, `sunoApiManagement`, `appSettings`, `geminiAudit`)는 양쪽이 같다.

## 페이지 파일
| 파일 | main ↔ preview |
|---|---|
| `src/pages/AdminUserManagementPage.tsx` (회원 관리·접속/통계 표시) | 동일 |
| `src/pages/AdminSunoApiPage.tsx` | 동일 |
| `src/pages/SunoApiSettingsPage.tsx` | 동일 |
| `src/pages/AdminGeminiAuditPage.tsx` | 동일 |
| `src/pages/MasterPermissionsPage.tsx` | 동일 |
| `src/pages/AdminAppSettingsPage.tsx` | **+11줄 (범위 밖: 앱 설정)** |

## 하위 의존성 (위 5개 페이지에서 재귀적으로 30개 파일)
같지 않은 파일은 아래뿐이며, 관리자 기능 코드가 아니다.

| 파일 | 차이 | 판단 |
|---|---|---|
| `src/App.tsx` | 앱 전체 | 관리자 페이지가 쓰는 `getTimestampMs`는 동일 |
| `src/services/exploreCurationService.ts` | 탐색 큐레이션 | 관리자 페이지가 쓰는 `getExploreManagerPermissions307` / `setExploreManagerPermission307`은 동일 |
| `src/types.ts` | `lyricGenerationHistoryV1` 1줄 | 가사 버전 (제외 범위) |
| `src/firebase.js`, `src/lib/authRestorePersistence.js` | 로그인 유지 방식 (app500) | 인증 공통 경로. 관리자 기능 아님, 별도 검토 필요 |
| `src/lib/cloudflareDiagnostics.ts` | 팔로우 진단 필드 (APP727) | 좋아요·팔로우 영역 |
| `src/constants/splitFrameGlobal.ts` | 분할 화면 | 앱 설정 영역 |
| `src/services/geminiService.ts` | 섹션 태그 정규화 6줄 | **main이 의도적으로 다름** (#1550: 생성/저장 경로는 `englishLyricSectionLabels`). 이식 금지 |

## PREVIEW 전용 관리자 컴포넌트
모두 `AdminAppSettingsPage.tsx`에만 마운트되어 있다. 앱 설정은 제외 범위이고 #1553도 이 파일을 수정하므로 이번에는 이식하지 않는다.

| 컴포넌트 | 줄 | 영역 |
|---|---|---|
| `MasterSplitFramePanel.tsx` | 191 | 분할 화면 설정 |
| `NotificationAdminSchedule.tsx` | 79 | 알림 |
| `Stage416LikeBatchMasterPanel.tsx` | 334 | 좋아요 배치 |
| `ExploreLikeAbuseMasterPanel420.tsx` | 329 | 좋아요 남용 감시 |

## 관리자 진단 오버레이 (참고)
`src/components/CacheDiagnosticsOverlayImpl.tsx`(+202/-23)는 통계 페이지가 아니라 읽기 비용 진단 도구다. PREVIEW의 추가분은 아직 이식하지 않은 기능의 진단에 묶여 있다.
- 팔로우 사유 추적(APP727), 좋아요 엔드포인트 라벨 → 좋아요·팔로우 이식과 함께
- `StudioHeartSingleDocDiagnostic`, `RecentSongsExactCountDiagnostic`, `ColorHistoryReadOnlyDiagnostic`, `NextSongOriginalReadOnlyDiagnostic` → 각 기능 이식과 함께 (#1552는 다음곡 진단을 의도적으로 제외)
- 브라우저 저장공간 점검(`browserStorageCapacityAudit504`, 수동·읽기 전용), 접기/펼치기 그룹 UI → 독립 이식 가능. 단 #1549에서 정리한 관리자 접근 조건(`isAdmin || appSettings`)을 유지해야 한다.

## 결론
- 회원 관리, 통계, Suno, Gemini 관리자 기능에서 PREVIEW에만 있고 main에 빠진 기능은 **없다**. 이식할 코드 변경이 없다.
- 남은 관리자 차이는 앱 설정 페이지의 마스터 패널 4개다. 알림·좋아요 기능을 이식할 때 #1553 통합 이후 앱 설정 담당 범위에서 함께 다룬다.
- `functions/`에 PREVIEW 전용 서버 코드 차이(53개 파일)가 있으나 서버 변경 금지 범위라 확인만 했다.
