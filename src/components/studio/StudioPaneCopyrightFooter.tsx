// APP469 (#1603): PC 분할 /studio(viewport 잠금) 결과 pane 스크롤 끝에 두는 공통 카피라이트 footer.
// legacy/lite 두 분할 엔진이 같은 마크업을 쓰며, 표시는 studioLayout.css에서 PC 잠금 상태에만 켠다.
export default function StudioPaneCopyrightFooter() {
  return (
    <footer className="soridraw-studio-pane-footer py-12 px-6 text-center border-t border-[var(--border-color)] text-[var(--text-secondary)]/50 text-sm">
      <p>© 2026 SORIDRAW's Studio. All rights reserved.</p>
    </footer>
  );
}
