import React from 'react';

// Studio 최근 생성곡(App.tsx renderLyricsWithCueHighlight)이 쓰던 렌더러를 그대로 공용화한 것이다.
// 대괄호 줄/구문([Verse], [Female Vocal], [Guitar Solo] …)만 같은 클래스의 span 으로 감싸고, 가사 텍스트는
// 변환하지 않는다(표시 전용). 색은 Studio 와 같은 CSS 토큰(본문 #ffffff, span.font-semibold #f4bc63)이 입힌다.
export const LYRIC_CUE_HIGHLIGHT_CLASS = 'font-semibold text-[#cd8c31]/55';

export const renderLyricCueHighlight = (normalized: string): React.ReactNode[] =>
  normalized.split(/(\[[^\]\n]*\])/g).map((part, index) => {
    if (/^\[[^\]\n]*\]$/.test(part)) {
      return (
        <span key={`lyric-cue-${index}`} className={LYRIC_CUE_HIGHLIGHT_CLASS}>
          {part}
        </span>
      );
    }
    return <React.Fragment key={`lyric-text-${index}`}>{part}</React.Fragment>;
  });
