// #1603 고객지원 1단계: 정적 초기 데이터.
// 아래 FAQ·공지 문구는 모두 "임시 안내(디렉터 확인 전)" 이다. 앱의 기존 기능 위치와 로그인 방법만 설명하며
// 정책·요금·약관 내용은 담지 않는다. 확인본이 오면 이 파일(또는 이후 Firestore 공개 문서)만 교체한다.

export const SUPPORT_CATEGORIES = ['계정', '생성', 'Music Note', 'Explore', '요금·기타'] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export type SupportFaq = {
  id: string;
  category: SupportCategory;
  question: string;
  answer: string;
};

export type SupportNotice = {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  publishedOn: string;
  pinned: boolean;
  body: string;
};

export type SupportContent = {
  /** true 면 FAQ·공지 화면에 "임시 안내(디렉터 확인 전)" 를 보여 준다. 확인본을 넣을 때 false 로 바꾼다. */
  isProvisional: boolean;
  faqs: SupportFaq[];
  notices: SupportNotice[];
};

// 임시 안내(디렉터 확인 전)
export const STATIC_SUPPORT_CONTENT: SupportContent = {
  isProvisional: true,
  faqs: [
    {
      id: 'account-login',
      category: '계정',
      question: '로그인은 어떻게 하나요?',
      answer: '화면 상단의 로그인 버튼을 누른 뒤 Google 계정 또는 이메일로 로그인할 수 있습니다. 이메일 회원가입도 같은 창에서 할 수 있습니다.',
    },
    {
      id: 'account-password',
      category: '계정',
      question: '이메일 로그인 비밀번호를 잊었어요.',
      answer: '로그인 창의 "비밀번호를 잊으셨나요?"를 누르면 재설정 메일을 요청할 수 있습니다.',
    },
    {
      id: 'account-guest',
      category: '계정',
      question: '로그인하지 않고도 둘러볼 수 있나요?',
      answer: '익스플로어와 워크스페이스 같은 화면은 로그인 없이 들어갈 수 있습니다. 저장이나 곡 생성처럼 계정이 필요한 기능을 실행할 때 로그인을 안내합니다.',
    },
    {
      id: 'create-where',
      category: '생성',
      question: '곡은 어디에서 만드나요?',
      answer: '워크스페이스 메뉴에서 만듭니다. 분할 모드에서는 왼쪽 메뉴의 "곡 만들기"를 누르면 됩니다. 생성을 실행하려면 로그인이 필요합니다.',
    },
    {
      id: 'note-where',
      category: 'Music Note',
      question: '저장한 곡은 어디에서 보나요?',
      answer: '뮤직노트 메뉴에서 볼 수 있습니다. 곡의 하트를 누르면 뮤직노트에 저장되고, 다시 누르면 저장이 해제됩니다. 로그인이 필요합니다.',
    },
    {
      id: 'explore-what',
      category: 'Explore',
      question: '익스플로어에서는 무엇을 할 수 있나요?',
      answer: '공개된 곡을 둘러볼 수 있는 화면입니다. 둘러보기는 로그인 없이도 가능합니다.',
    },
    {
      id: 'etc-design-mode',
      category: '요금·기타',
      question: '화면 모드(다크·라이트·분할)는 어디에서 바꾸나요?',
      answer: '계정 메뉴의 "디자인 모드"에서 바꿀 수 있습니다. 계정 메뉴는 로그인 후 상단 프로필을 누르면 열립니다. 휴대폰에서는 다크와 라이트를 고를 수 있습니다.',
    },
    {
      id: 'etc-animation',
      category: '요금·기타',
      question: '애니메이션 속도를 조절할 수 있나요?',
      answer: '마이페이지의 설정에서 "애니메이션 배율"을 고른 뒤 저장하면 됩니다. 로그인이 필요합니다.',
    },
  ],
  notices: [
    {
      id: 'support-open',
      title: '고객지원 화면 안내',
      publishedOn: '2026-12-26',
      pinned: true,
      body: '자주 묻는 질문과 공지를 이 화면에서 확인할 수 있습니다. 현재 게시된 내용은 임시 안내이며 바뀔 수 있습니다.',
    },
    {
      id: 'inquiry-pending',
      title: '1:1 문의는 준비 중입니다',
      publishedOn: '2026-12-26',
      pinned: false,
      body: '1:1 문의 접수는 아직 열리지 않았습니다. 준비되면 이 화면에서 안내합니다.',
    },
  ],
};
