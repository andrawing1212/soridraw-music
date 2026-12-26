// 비로그인 빈 상태 + 로그인 안내. 계정 데이터는 조회하지 않는다.
type GuestLoginNoticeProps = {
  title: string;
  description: string;
  onLogin: () => void;
  fullPage?: boolean;
};

export default function GuestLoginNotice({ title, description, onLogin, fullPage = false }: GuestLoginNoticeProps) {
  return (
    <div
      data-soridraw-guest-notice="true"
      className={`flex w-full items-center justify-center px-4 py-16 ${fullPage ? 'min-h-screen bg-[var(--bg-primary)]' : 'min-h-[320px]'}`}
    >
      <div className="w-full max-w-sm text-center">
        <h2 className="text-lg font-black text-[var(--text-primary)]">{title}</h2>
        <p className="mt-2 break-keep text-sm font-medium leading-6 text-[var(--text-secondary)]">{description}</p>
        <button
          type="button"
          onClick={onLogin}
          className="soridraw-selected-strong mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-[#FFB400] px-6 text-sm font-black text-[#171717] transition-all hover:brightness-110"
        >
          로그인
        </button>
      </div>
    </div>
  );
}
