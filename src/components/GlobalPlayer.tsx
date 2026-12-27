import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from '../lib/scaledMotion';
import { useNavigate } from '../lib/musicNoteLeaveGuard1603';
import { 
  Play, Pause, SkipBack, SkipForward, Shuffle, Repeat, Repeat1, 
  Volume2, VolumeX, ChevronDown, ChevronUp, Star, Music, X, MoreHorizontal, Info, Download, Share2, Trash2, FolderOutput
} from 'lucide-react';
import { useGlobalPlayer } from '../contexts/GlobalPlayerContext';
import { useMediaQuery } from '../lib/mediaQueryStore';
import { auth, db } from '../firebase';
import { doc, getDoc, getDocFromServer, updateDoc, setDoc, serverTimestamp } from '../lib/firestoreMeasured';
import { stageNextSongKeywords } from '../lib/nextSongPendingBridge';
import { stageNextSongOriginalProbeSelection } from '../lib/nextSongOriginalProbe';
import { mergeMusicNoteNextSongClickRecipe455, resolveMusicNoteNextSongRecipe } from '../lib/musicNoteNextSongRecipe';
import { ensureDefaultPlaylists, getPrimaryNormalPlaylist, addPlaylistItem } from '../services/playlistService';
import { downloadSunoAudioWithRecovery } from '../services/sunoAudioRecovery';
// SORIDRAW_SUNO_AUDIO_URL_AUTO_RECOVERY_955
import SunoTrackDetailModal from './SunoTrackDetailModal';

function ScrollText({ text, className = '' }: { text: string; className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [needsScroll, setNeedsScroll] = useState(false);

  useEffect(() => {
    let frame: number | null = null;
    const checkScroll = () => {
      frame = null;
      if (containerRef.current && textRef.current) {
        const next = textRef.current.scrollWidth > containerRef.current.clientWidth;
        setNeedsScroll((current) => current === next ? current : next);
      }
    };
    const schedule = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(checkScroll);
    };
    schedule();
    const observer = containerRef.current && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(schedule)
      : null;
    if (observer && containerRef.current) observer.observe(containerRef.current);
    return () => {
      observer?.disconnect();
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [text]);

  return (
    <div ref={containerRef} className={`overflow-hidden whitespace-nowrap flex relative items-center w-full ${className}`}>
      {needsScroll ? (
        <div className="flex shrink-0 w-max animate-[sunoMarquee_10s_linear_infinite]">
          <span className="pr-12 shrink-0">{text}</span>
          <span className="pr-12 shrink-0">{text}</span>
        </div>
      ) : (
        <span ref={textRef} className="truncate w-full block">{text}</span>
      )}
    </div>
  );
}



function toNonEmptyString(value: any): string {
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

function getTrackArtistDisplay(track: any): string {
  const group = track?.parent || {};
  const user = auth.currentUser;
  const candidates = [
    track?.artist,
    track?.creatorDisplayId,
    track?.ownerNickname,
    track?.creatorNickname,
    track?.creatorName,
    track?.ownerName,
    track?.ownerDisplayName,
    track?.createdByName,
    track?.userName,
    group.artist,
    group.artistName,
    group.author,
    group.uploaderName,
    group.creatorDisplayId,
    group.ownerNickname,
    group.creatorNickname,
    group.ownerName,
    group.creatorName,
    group.ownerDisplayName,
    group.createdByName,
    group.userName,
    group.shareData?.creatorDisplayId,
    group.shareData?.ownerNickname,
    group.shareData?.creatorNickname,
    group.shareData?.ownerName,
    group.shareData?.creatorName,
    group.ownerEmail,
    group.creatorEmail,
    group.createdByEmail,
    track?.ownerEmail,
    track?.creatorEmail,
  ];

  for (const item of candidates) {
    const text = toNonEmptyString(item);
    if (!text) continue;
    if (text.startsWith('·GENRE:') || text.startsWith('GENRE:')) continue;
    const ownerUid = String(group.ownerUid || track?.ownerUid || group.uid || track?.uid || '');
    if (ownerUid && text === ownerUid) continue;
    if (!text.includes('@') && /^[A-Za-z0-9_-]{20,}$/.test(text)) continue;
    return text;
  }

  const ownerUid = String(group.ownerUid || track?.ownerUid || group.uid || track?.uid || '');
  if (!ownerUid || (user?.uid && ownerUid === user.uid)) {
    const fallback = toNonEmptyString(user?.displayName) || toNonEmptyString(user?.email);
    if (fallback) return fallback;
  }

  return '원곡자 정보 없음';
}

function getLyricsText(track: any): string {
  const group = track?.parent || {};
  const candidates = [track?.lyrics, group.lyrics, group.lyricsText, group.lyric, group.promptLyrics];

  for (const value of candidates) {
    if (!value) continue;
    if (typeof value === 'string' && value.trim()) return value.trim();

    if (typeof value === 'object') {
      const preferredKeys = ['korean', 'ko', 'english', 'en', 'japanese', 'ja', 'chinese', 'zh', 'spanish', 'es', 'french', 'fr'];
      for (const key of preferredKeys) {
        const text = toNonEmptyString(value[key]);
        if (text) return text;
      }
      for (const entry of Object.values(value)) {
        const text = toNonEmptyString(entry);
        if (text) return text;
      }
    }
  }

  return '';
}

function normalizeLyricLines(lyrics: string): string[] {
  return lyrics
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function isLyricSectionLine(line: string): boolean {
  // Section labels must not be treated as singable lyric lines.
  // Supports [Verse 1], [Chorus], (Verse 1), and minor spacing/case variations.
  const normalized = line.trim().toLowerCase();
  if (/^[\[(]\s*(intro|verse|pre[-\s]?chorus|chorus|hook|drop|bridge|rap|rap verse|breakdown|instrumental|solo|final chorus|outro)[^\])]*[\])]$/.test(normalized)) {
    return true;
  }
  return /^\[[^\]]+\]$/.test(normalized) && /intro|verse|chorus|hook|drop|bridge|rap|breakdown|instrumental|solo|outro/.test(normalized);
}

function getApproxActiveLyricIndex(lines: string[], currentTime: number, duration: number): number {
  if (!lines.length || !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(currentTime) || currentTime <= 0) return -1;

  const singableLineIndexes = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => !isLyricSectionLine(line));

  if (!singableLineIndexes.length) return -1;

  const ratio = Math.min(0.999, Math.max(0, currentTime / duration));
  const activeOrdinal = Math.floor(ratio * singableLineIndexes.length);
  return singableLineIndexes[activeOrdinal]?.index ?? -1;
}

export default function GlobalPlayer() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    audioRef,
    togglePlayPause,
    playNext,
    playPrev,
    setVolume,
    toggleMute,
    seek,
    setIsShuffle,
    setRepeatMode,
    handleTimeUpdate,
    handleEnded,
    setIsPlaying,
    clearPlayer,
    isSharedPlayerMode
  } = useGlobalPlayer();

  const navigate = useNavigate();
  const [mode, setMode] = useState<'collapsed' | 'expanded'>('collapsed');
  const [showMenu, setShowMenu] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [localDetailsOpen, setLocalDetailsOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width: 767px)');
  const COMPACT_MINI_PLAYER_BREAKPOINT = 1320;
  const isCompactPlayer = useMediaQuery(`(max-width: ${COMPACT_MINI_PLAYER_BREAKPOINT - 1}px)`);
  const playerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const nextSongClickRef = useRef(0);
  useEffect(() => () => { nextSongClickRef.current += 1; }, []);
  const lyricScrollRef = useRef<HTMLDivElement>(null);
  const lyricLineRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const lyricAutoScrollFrameRef = useRef<number | null>(null);
  const lyricTargetScrollTopRef = useRef(0);
  const lyricSmoothScrollTopRef = useRef(0);
  const lyricMetricsRef = useRef({ ready: false, singableStart: 0, singableEnd: 0, maxScroll: 0 });
  const latestPlaybackRef = useRef({ currentTime: 0, duration: 0 });
  const lyricUserPauseRef = useRef(false);
  const lyricResumeTimeoutRef = useRef<number | null>(null);
  const [lyricAutoScrollResumeTick, setLyricAutoScrollResumeTick] = useState(0);
  const mobileExpandedHistoryPushedRef = useRef(false);
  const [localFavoriteActive, setLocalFavoriteActive] = useState(false);
  const [playbackWarning, setPlaybackWarning] = useState<string | null>(null);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [isMiniPlayerDocked, setIsMiniPlayerDocked] = useState(false);
  const miniPlayerDragJustEndedRef = useRef(false);
  const miniPlayerDragResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (miniPlayerDragResetTimerRef.current) {
        window.clearTimeout(miniPlayerDragResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setShowLyrics(false);
    setImageLoadFailed(false);
    setPlaybackWarning(null);
  }, [currentTrack?.url, currentTrack?.title]);

  useEffect(() => {
    const handlePlaybackUnavailable = (event: Event) => {
      const detail = (event as CustomEvent<any>).detail || {};
      const eventUrl = String(detail.url || '');
      if (currentTrack?.url && eventUrl && eventUrl !== currentTrack.url) return;
      setPlaybackWarning(detail.message || '외부 Music API의 음원 URL이 만료되었거나 현재 연결할 수 없습니다.');
    };

    window.addEventListener('soridraw:audio-playback-unavailable', handlePlaybackUnavailable as EventListener);
    return () => window.removeEventListener('soridraw:audio-playback-unavailable', handlePlaybackUnavailable as EventListener);
  }, [currentTrack?.url]);

  useEffect(() => {
    if (!playbackWarning) return;
    const timer = window.setTimeout(() => setPlaybackWarning(null), 8000);
    return () => window.clearTimeout(timer);
  }, [playbackWarning]);

  useEffect(() => {
    if (!isMobile || mode !== 'expanded' || !currentTrack) return;

    const body = document.body;
    const html = document.documentElement;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    const prevHtmlOverscroll = html.style.overscrollBehavior;

    body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    html.style.overscrollBehavior = 'none';

    return () => {
      body.style.overflow = prevBodyOverflow;
      html.style.overflow = prevHtmlOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
      html.style.overscrollBehavior = prevHtmlOverscroll;
    };
  }, [isMobile, mode, currentTrack?.url]);

  useEffect(() => {
    setLocalFavoriteActive(Boolean((currentTrack as any)?.favorite || currentTrack?.parent?.favorite));
  }, [currentTrack?.url, currentTrack?.title, (currentTrack as any)?.favorite, currentTrack?.parent?.favorite]);

  useEffect(() => {
    const handleFavoriteChanged = (event: Event) => {
      const detail = (event as CustomEvent<any>).detail || {};
      const changedTrackId = String(detail.trackId || detail.sourceId || '');
      const changedPlaylistItemId = String(detail.playlistItemId || '');
      const parent = currentTrack?.parent || {};
      const currentIds = [
        parent.id,
        parent.trackId,
        parent.sourceId,
        parent.taskId,
        (currentTrack as any)?.trackId,
        (currentTrack as any)?.sourceId,
        (currentTrack as any)?.id,
      ].filter(Boolean).map(String);

      const matched =
        (changedTrackId && currentIds.includes(changedTrackId)) ||
        (changedPlaylistItemId && currentIds.includes(changedPlaylistItemId));

      if (!matched) return;
      const next = Boolean(detail.favorite);
      setLocalFavoriteActive(next);
      if (currentTrack) {
        (currentTrack as any).favorite = next;
        if (currentTrack.parent) {
          (currentTrack.parent as any).favorite = next;
        }
      }
    };

    window.addEventListener('soridraw:suno-favorite-changed', handleFavoriteChanged as EventListener);
    return () => window.removeEventListener('soridraw:suno-favorite-changed', handleFavoriteChanged as EventListener);
  }, [currentTrack]);

  useEffect(() => {
    if (!isMobile || mode !== 'expanded') {
      mobileExpandedHistoryPushedRef.current = false;
      return;
    }

    if (!mobileExpandedHistoryPushedRef.current) {
      window.history.pushState({ soridrawPlayerExpanded: true }, '');
      mobileExpandedHistoryPushedRef.current = true;
    }

    const handlePopState = () => {
      if (mobileExpandedHistoryPushedRef.current) {
        mobileExpandedHistoryPushedRef.current = false;
        handleModeChange('collapsed');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isMobile, mode]);

  const pauseLyricAutoScroll = () => {
    lyricUserPauseRef.current = true;
    if (lyricResumeTimeoutRef.current) {
      window.clearTimeout(lyricResumeTimeoutRef.current);
    }
    lyricResumeTimeoutRef.current = window.setTimeout(() => {
      if (lyricScrollRef.current) {
        lyricSmoothScrollTopRef.current = lyricScrollRef.current.scrollTop;
      }
      lyricUserPauseRef.current = false;
      setLyricAutoScrollResumeTick((value) => value + 1);
    }, 2000);
  };

  useEffect(() => {
    return () => {
      if (lyricAutoScrollFrameRef.current) {
        cancelAnimationFrame(lyricAutoScrollFrameRef.current);
      }
      if (lyricResumeTimeoutRef.current) {
        window.clearTimeout(lyricResumeTimeoutRef.current);
      }
    };
  }, []);


  useEffect(() => {
    if (!localDetailsOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLocalDetailsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [localDetailsOpen]);

  useEffect(() => {
    if (!showMenu) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      setShowMenu(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowMenu(false);
    };

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showMenu]);

  useEffect(() => {
    const savedMode = localStorage.getItem('soridraw_global_player_mode');
    if (savedMode === 'expanded') {
      setMode('expanded');
    } else {
      setMode('collapsed');
      if (savedMode === 'normal') localStorage.setItem('soridraw_global_player_mode', 'collapsed');
    }
  }, []);

  const handleModeChange = (newMode: 'collapsed' | 'expanded') => {
    if (newMode === 'expanded') setIsMiniPlayerDocked(false);
    setMode(newMode);
    localStorage.setItem('soridraw_global_player_mode', newMode);
  };

  const [expandedPosition, setExpandedPosition] = useState({ x: 0, y: 0 });
  const [isExpandedDragging, setIsExpandedDragging] = useState(false);
  const expandedDragRef = useRef<{ active: boolean; startX: number; startY: number; baseX: number; baseY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    baseX: 0,
    baseY: 0,
  });

  useEffect(() => {
    if (!isMobile && isCompactPlayer && mode === 'expanded') {
      handleModeChange('collapsed');
    }
  }, [isCompactPlayer, isMobile, mode]);

  const handleExpandedDragStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (isMobile || mode !== 'expanded') return;
    setIsExpandedDragging(true);
    expandedDragRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      baseX: expandedPosition.x,
      baseY: expandedPosition.y,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleExpandedDragMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = expandedDragRef.current;
    if (!drag.active) return;
    const nextX = drag.baseX + (event.clientX - drag.startX);
    const nextY = drag.baseY + (event.clientY - drag.startY);
    setExpandedPosition({
      x: Math.max(-window.innerWidth + 120, Math.min(120, nextX)),
      y: Math.max(-80, Math.min(window.innerHeight - 260, nextY)),
    });
  };

  const handleExpandedDragEnd = (event: React.PointerEvent<HTMLButtonElement>) => {
    expandedDragRef.current.active = false;
    setIsExpandedDragging(false);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };


  const markMiniPlayerDragEnded = () => {
    miniPlayerDragJustEndedRef.current = true;
    if (miniPlayerDragResetTimerRef.current) {
      window.clearTimeout(miniPlayerDragResetTimerRef.current);
    }
    miniPlayerDragResetTimerRef.current = window.setTimeout(() => {
      miniPlayerDragJustEndedRef.current = false;
    }, 180);
  };

  const handleCollapsedMiniDrag = (_: MouseEvent | TouchEvent | PointerEvent, info: { offset: { x: number } }) => {
    if (!isCompactPlayer || mode !== 'collapsed' || isMiniPlayerDocked) return;
    if (info.offset.x > 42) {
      markMiniPlayerDragEnded();
      setIsMiniPlayerDocked(true);
    }
  };

  const handleCollapsedMiniDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: { offset: { x: number }; velocity: { x: number } }) => {
    if (!isCompactPlayer || mode !== 'collapsed') return;
    markMiniPlayerDragEnded();
    if (info.offset.x > 36 || info.velocity.x > 360) {
      setIsMiniPlayerDocked(true);
    }
  };

  const handleDockedMiniDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: { offset: { x: number }; velocity: { x: number } }) => {
    if (!isCompactPlayer || mode !== 'collapsed') return;
    markMiniPlayerDragEnded();
    if (info.offset.x < -28 || info.velocity.x < -300) {
      setIsMiniPlayerDocked(false);
    }
  };

  const handleMiniPlayerExpandClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (miniPlayerDragJustEndedRef.current) return;
    handleModeChange('expanded');
  };

  const handleDownload = async (url: string, title?: string) => {
    if (!url && !currentTrack) {
      alert('아직 다운로드할 음원이 없습니다.');
      return;
    }

    const target = currentTrack
      ? { ...currentTrack, url: url || currentTrack.url }
      : { url, title: title || 'SORIDRAW' };
    const result = await downloadSunoAudioWithRecovery(target, title || currentTrack?.title);
    if (!result.ok) {
      alert('Music API에서 현재 다운로드 가능한 음원 링크를 찾지 못했습니다. 잠시 후 다시 시도해주세요.');
    }
  };

  const handleCopyShareLink = async () => {
    if (!currentTrack?.parent?.id) return;
    const shareUrl = `${window.location.origin}/suno-library?track=${currentTrack.parent.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      alert('링크 복사를 완료했습니다.');
    } catch (e) {
      console.error(e);
      alert('링크 복사에 실패했습니다.');
    }
  };

  const handleShare = async () => {
    if (!currentTrack) return;
    
    try {
      const group = currentTrack.parent || {};
      const user = auth.currentUser;
      
      if (user && group.id) {
        const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', group.id);
        await updateDoc(trackRef, {
          isPublic: true,
          hidden: false,
          shareType: 'public',
          publicSharedAt: serverTimestamp()
        });

        // Create a snapshot in suno_shares for robust sharing
        const shareRef = doc(db, 'suno_shares', group.id);
        await setDoc(shareRef, {
          trackId: group.id,
          taskId: group.taskId || '',
          title: currentTrack.title || group.title || 'Untitled',
          audioUrl: currentTrack.url,
          imageUrl: currentTrack.imageUrl || '',
          duration: currentTrack.duration || group.duration || null,
          status: group.status || 'completed',
          prompt: group.prompt || '',
          style: group.style || '',
          lyrics: group.lyrics || group.lyricsText || currentTrack.lyrics || null,
          sunoData: group.sunoData || null,
          apiResponse: group.apiResponse || null,
          apiStatusResponse: group.apiStatusResponse || null,
          appliedKeywords: group.appliedKeywords || {},
          createdAt: group.createdAt || serverTimestamp(),
          ownerUid: user.uid,
          isPublic: true
        });
      }
      
      const shareUrl = `${window.location.origin}/suno-library?track=${group.id || ''}`;
      const title = `SORIDRAW Music - ${currentTrack.title || group.title || 'Untitled'}`;
      const text = `SORIDRAW에서 만든 음악을 들어보세요.`;

      if (navigator.share) {
        try {
          await navigator.share({
            title: title,
            text: text,
            url: shareUrl
          });
        } catch (e) {
          if ((e as Error).name !== 'AbortError') {
            await navigator.clipboard.writeText(shareUrl);
            alert('공개 공유 링크를 복사했습니다.');
          }
        }
      } else {
        await navigator.clipboard.writeText(shareUrl);
        alert('공유 링크를 복사했습니다.');
      }
    } catch (e) {
      console.error('Error sharing:', e);
      alert('공유 처리 중 오류가 발생했습니다.');
    }
  };

  const isPlaylistTrack = Boolean(
    currentTrack?.parent?.__playlistContext ||
    (currentTrack as any)?.trackId ||
    currentTrack?.parent?.sourceType
  );

  const isSharedPlaylistTrack = Boolean(
    currentTrack?.parent?.sourceType === 'shared_track' ||
    currentTrack?.parent?.__libraryViewMode === 'sharedPlaylist'
  );

  const canUseFavorite = Boolean(!isSharedPlayerMode && !isSharedPlaylistTrack);

  const isFavoriteActive = Boolean(localFavoriteActive || (currentTrack as any)?.favorite || currentTrack?.parent?.favorite);

  const markCurrentTrackFavorite = (next: boolean) => {
    setLocalFavoriteActive(next);
    if (currentTrack) {
      (currentTrack as any).favorite = next;
      if (currentTrack.parent) {
        (currentTrack.parent as any).favorite = next;
      }
    }
  };

  const handleToggleFavorite = async () => {
    if (!currentTrack || !canUseFavorite) return;

    const next = !isFavoriteActive;

    if (dispatchLibraryAction('favorite')) {
      markCurrentTrackFavorite(next);
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      alert('로그인이 필요합니다.');
      return;
    }

    const parent = currentTrack.parent || {};

    if (isPlaylistTrack) {
      const sourceTrackId = parent.sourceId || parent.trackId || (currentTrack as any).sourceId || (currentTrack as any).trackId;
      if (!sourceTrackId) {
        alert('원본 곡 정보를 찾을 수 없습니다.');
        return;
      }
      const ownerUid = parent.ownerUid || user.uid;
      try {
        const trackRef = doc(db, 'suno_tracks', ownerUid, 'tracks', String(sourceTrackId));
        await updateDoc(trackRef, {
          favorite: next,
          favoriteUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        markCurrentTrackFavorite(next);
        window.dispatchEvent(new CustomEvent('soridraw:suno-favorite-changed', {
          detail: { trackId: String(sourceTrackId), playlistItemId: parent.id || (currentTrack as any).trackId, favorite: next }
        }));
        alert(next ? '즐겨찾기에 저장되었습니다.' : '즐겨찾기에서 제외되었습니다.');
      } catch (error) {
        console.error('Global player playlist favorite update failed:', error);
        alert('즐겨찾기 변경에 실패했습니다.');
      }
      return;
    }

    const trackId = parent.id || parent.trackId || parent.taskId;
    if (!trackId) {
      alert('즐겨찾기 정보를 저장할 곡 ID를 찾을 수 없습니다.');
      return;
    }

    try {
      const trackRef = doc(db, 'suno_tracks', user.uid, 'tracks', String(trackId));
      await updateDoc(trackRef, {
        favorite: next,
        favoriteUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      markCurrentTrackFavorite(next);
      alert(next ? '즐겨찾기에 저장되었습니다.' : '즐겨찾기에서 제외되었습니다.');
    } catch (error) {
      console.error('Global player favorite update failed:', error);
      alert('즐겨찾기 변경에 실패했습니다.');
    }
  };

  const dispatchLibraryAction = (action: 'details' | 'applyNext' | 'saveOrMove' | 'delete' | 'favorite') => {
    if (!currentTrack || typeof window === 'undefined') return false;
    const detail: any = { action, track: currentTrack, handled: false };
    window.dispatchEvent(new CustomEvent('soridraw:global-player-action', { detail }));
    return Boolean(detail.handled);
  };

  const handleShowDetails = () => {
    if (dispatchLibraryAction('details')) return;
    setLocalDetailsOpen(true);
  };

  const handleApplyNext = async () => {
    // A later click (including a delegated Library action) supersedes this lookup.
    const clickSequence = ++nextSongClickRef.current;
    if (dispatchLibraryAction('applyNext')) return;
    if (!currentTrack) return;
    const group = currentTrack.parent || {};

    const clickedSource = {
      ...group,
      ...(currentTrack as any),
      appliedKeywords: (currentTrack as any)?.appliedKeywords || group.appliedKeywords,
      requestPayload: (currentTrack as any)?.requestPayload || group.requestPayload,
    };
    let appliedKeywords: Record<string, any> | null = resolveMusicNoteNextSongRecipe(clickedSource);
    const clickUser = auth.currentUser;
    const isCurrentClick = () => nextSongClickRef.current === clickSequence && auth.currentUser === clickUser;
    const clickTrackId = String(
      isPlaylistTrack
        ? (group?.sourceId || group?.trackId || (currentTrack as any)?.sourceId || (currentTrack as any)?.trackId || '')
        : (group?.id || group?.trackId || group?.taskId || '')
    ).trim();

    if (clickUser && clickTrackId && !isSharedPlaylistTrack) {
      // An explicit click verifies the exact owned original (one read per
      // click, never on page entry). Never infer the user's words from the
      // generated prompt or output lyrics.
      try {
        const snapshot = await getDocFromServer(doc(db, 'suno_tracks', clickUser.uid, 'tracks', clickTrackId));
        if (!isCurrentClick()) return;
        if (snapshot.exists()) {
          const original: any = snapshot.data() || {};
          const ownerUid = String(original.ownerUid || original.uid || '').trim();
          if (!ownerUid || ownerUid === clickUser.uid) {
            appliedKeywords = mergeMusicNoteNextSongClickRecipe455(clickedSource, original);
          }
        }
      } catch (error) {
        console.warn('Global player next-song exact original unavailable:', error);
      }
    }

    if (!isCurrentClick()) return;
    if (!appliedKeywords || Object.keys(appliedKeywords).length === 0) {
      if (clickUser && clickTrackId && !isSharedPlaylistTrack) {
        try {
          const sourceSnapshot = await getDoc(doc(db, 'suno_tracks', clickUser.uid, 'tracks', clickTrackId));
          if (!isCurrentClick()) return;
          if (sourceSnapshot.exists()) {
            const sourceData: any = sourceSnapshot.data() || {};
            appliedKeywords = resolveMusicNoteNextSongRecipe(sourceData);
            if (appliedKeywords && Object.keys(appliedKeywords).length > 0) {
              group.appliedKeywords = appliedKeywords;
            }
          }
        } catch (error) {
          console.warn('Global player next-song keyword hydration failed:', error);
        }
      }
    }
    
    // Do not stage an old recipe, probe or route change after auth/click drift.
    if (!isCurrentClick()) return;
    if (!appliedKeywords || Object.keys(appliedKeywords).length === 0) {
      alert('이 곡은 키워드 정보가 없어 적용할 수 없습니다.');
      return;
    }

    const serialized = JSON.stringify(appliedKeywords);
    // Quota-safe same-tab handoff (memory + best-effort storage).
    // Memory-only probe metadata for the admin read-only diagnostic.
    stageNextSongOriginalProbeSelection({
      uid: (!isSharedPlaylistTrack && (!group.ownerUid || group.ownerUid === clickUser?.uid)) ? String(clickUser?.uid || '') : '',
      origin: 'player',
      trackId: clickTrackId,
      playlistId: isPlaylistTrack ? String(group?.playlistId || (currentTrack as any)?.playlistId || '') : '',
      playlistItemId: isPlaylistTrack ? String((currentTrack as any)?.id || '') : '',
      stableSongId: String((currentTrack as any)?.soridrawSongId || group?.soridrawSongId || ''),
      taskId: String((currentTrack as any)?.taskId || group?.taskId || ''),
    });
    stageNextSongKeywords(serialized);

    if (!auth.currentUser) {
      if (confirm('로그인 후 다음 곡에 설정이 적용됩니다. 로그인 화면으로 이동할까요?')) {
        handleModeChange('collapsed');
        navigate('/');
      }
      return;
    }

    alert('다음 곡에 곡 설정이 복원되었습니다. 홈으로 이동합니다.');
    handleModeChange('collapsed');
    navigate('/studio?applyPending=1');
  };

  const handleSaveOrMovePlaylist = async () => {
    if (dispatchLibraryAction('saveOrMove')) return;
    if (!currentTrack) return;
    if (isPlaylistTrack) {
      alert('폴더 이동은 라이브러리 화면에서 이용 가능합니다.');
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      alert('로그인이 필요합니다.');
      return;
    }

    const group = currentTrack.parent || {};
    try {
      // 1006 — Established users resolve only the one destination playlist.
      // Default creation remains a one-time fallback for a genuinely empty account.
      let targetPlaylist = await getPrimaryNormalPlaylist(user.uid);
      if (!targetPlaylist?.id) {
        await ensureDefaultPlaylists(user.uid);
        targetPlaylist = await getPrimaryNormalPlaylist(user.uid);
      }

      if (!targetPlaylist?.id || (targetPlaylist as any).isFallback) {
        alert('저장할 플레이리스트가 없습니다.');
        return;
      }

      const audioUrl = currentTrack.url || group.audioUrl || group.streamAudioUrl || '';
      if (!audioUrl) {
        alert('저장할 오디오 URL이 없습니다.');
        return;
      }

      const sourceId = String(
        currentTrack.parent?.id ||
        currentTrack.parent?.taskId ||
        (currentTrack as any)?.trackId ||
        currentTrack.url ||
        `global_${Date.now()}`
      );

      const itemData: any = {
        sourceType: 'suno_track',
        sourceId,
        ownerUid: user.uid || group.ownerUid || '',
        creatorDisplayId: group.creatorDisplayId || group.ownerNickname || group.creatorNickname || group.ownerEmail || group.creatorEmail || user.displayName || user.email || '',
        ownerNickname: group.ownerNickname || user.displayName || '',
        creatorNickname: group.creatorNickname || user.displayName || '',
        ownerEmail: group.ownerEmail || user.email || '',
        creatorEmail: group.creatorEmail || user.email || '',
        title: currentTrack.title || group.title || 'Untitled',
        audioUrl,
        imageUrl: currentTrack.imageUrl || group.imageUrl || group.image_url || null,
        duration: currentTrack.duration || group.duration || null,
        genreLabels: Array.isArray(group.genreLabels) ? group.genreLabels : [],
        appliedKeywords: group.appliedKeywords || null,
        prompt: group.prompt || '',
        style: group.style || '',
        lyrics: currentTrack.lyrics || group.lyrics || group.lyricsText || null,
        lyricsText: currentTrack.lyrics || group.lyricsText || group.lyrics || null,
        requestPayload: group.requestPayload || group.appliedKeywords || null,
        colorTag: null,
        likeCount: 0,
        order: 0,
        isUnavailable: false,
        unavailableReason: null,
      };
      Object.keys(itemData).forEach((key) => itemData[key] === undefined && delete itemData[key]);

      await addPlaylistItem(user.uid, targetPlaylist.id, itemData);
      alert(`'${targetPlaylist.title}' 플레이리스트에 저장되었습니다.`);
    } catch (error: any) {
      console.error('Global player playlist save failed:', error);
      alert(error?.message === 'DUPLICATE' ? '이미 이 플레이리스트에 저장된 곡입니다.' : '플레이리스트 저장에 실패했습니다.');
    }
  };

  const handleDelete = () => {
    if (dispatchLibraryAction('delete')) return;
    alert(isPlaylistTrack ? '리스트 삭제는 라이브러리 화면에서 이용 가능합니다.' : '삭제 기능은 라이브러리 화면에서 이용 가능합니다.');
  };

  const formatTime = (time: number | null | undefined) => {
    if (time === null || time === undefined || !Number.isFinite(time) || isNaN(time) || time < 0) return '--:--';
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };


  const artistDisplay = currentTrack ? getTrackArtistDisplay(currentTrack) : '';
  const lyricsText = currentTrack ? getLyricsText(currentTrack) : '';
  const lyricLines = normalizeLyricLines(lyricsText);

  useEffect(() => {
    latestPlaybackRef.current = { currentTime, duration };
  }, [currentTime, duration]);

  useEffect(() => {
    if (!showLyrics || !lyricLines.length) {
      lyricMetricsRef.current = { ready: false, singableStart: 0, singableEnd: 0, maxScroll: 0 };
      return;
    }

    let frame = 0;
    const measure = () => {
      const container = lyricScrollRef.current;
      if (!container) return;

      const singableIndexes = lyricLines
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => !isLyricSectionLine(line))
        .map(({ index }) => index);

      if (!singableIndexes.length) {
        lyricMetricsRef.current = { ready: false, singableStart: 0, singableEnd: 0, maxScroll: 0 };
        return;
      }

      const firstLine = lyricLineRefs.current[singableIndexes[0]];
      const lastLine = lyricLineRefs.current[singableIndexes[singableIndexes.length - 1]];
      if (!firstLine || !lastLine) return;

      lyricMetricsRef.current = {
        ready: true,
        singableStart: firstLine.offsetTop,
        singableEnd: lastLine.offsetTop + lastLine.offsetHeight,
        maxScroll: Math.max(0, container.scrollHeight - container.clientHeight),
      };
      lyricSmoothScrollTopRef.current = container.scrollTop;
    };

    // Wait one frame so refs and layout are settled before measuring.
    frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [showLyrics, duration, lyricAutoScrollResumeTick, currentTrack?.id, currentTrack?.url, lyricLines.length]);

  useEffect(() => {
    if (!showLyrics) return;

    let mounted = true;
    const animate = () => {
      if (!mounted) return;
      const container = lyricScrollRef.current;

      if (container && !lyricUserPauseRef.current && lyricMetricsRef.current.ready) {
        const audioEl = audioRef?.current;
        const liveCurrentTime = audioEl && Number.isFinite(audioEl.currentTime)
          ? audioEl.currentTime
          : latestPlaybackRef.current.currentTime;
        const liveDuration = audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0
          ? audioEl.duration
          : latestPlaybackRef.current.duration;

        if (Number.isFinite(liveDuration) && liveDuration > 0) {
          const metrics = lyricMetricsRef.current;
          const ratio = Math.min(0.995, Math.max(0, liveCurrentTime / liveDuration));
          const estimatedCurrentY = metrics.singableStart + (metrics.singableEnd - metrics.singableStart) * ratio;

          // Put the estimated singing area slightly below center, closer to a natural reading position.
          const target = Math.min(
            metrics.maxScroll,
            Math.max(0, estimatedCurrentY - container.clientHeight * 0.72)
          );

          lyricTargetScrollTopRef.current = target;
          const distance = target - lyricSmoothScrollTopRef.current;

          // Keep a floating internal scroll value so tiny sub-pixel movements do not get rounded away.
          // This makes the motion feel closer to middle-mouse continuous scrolling.
          lyricSmoothScrollTopRef.current += distance * 0.028;
          container.scrollTop = lyricSmoothScrollTopRef.current;
        }
      } else if (container && lyricUserPauseRef.current) {
        lyricSmoothScrollTopRef.current = container.scrollTop;
      }

      lyricAutoScrollFrameRef.current = requestAnimationFrame(animate);
    };

    lyricAutoScrollFrameRef.current = requestAnimationFrame(animate);

    return () => {
      mounted = false;
      if (lyricAutoScrollFrameRef.current) {
        cancelAnimationFrame(lyricAutoScrollFrameRef.current);
        lyricAutoScrollFrameRef.current = null;
      }
    };
  }, [showLyrics, currentTrack?.id, currentTrack?.url, audioRef]);

  // app222 — Explore card previews use the shared audio engine only. Their visual
  // state lives on the Explore thumbnail, so suppress the floating GlobalPlayer
  // chrome while that preview is active.
  if (!currentTrack || currentTrack.parent?.__exploreCardPreview) return null;

  const shouldUseCoverImage = Boolean(currentTrack.imageUrl && !imageLoadFailed);

  return (
    <>
      <style>{`
        @keyframes sunoMarquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>

      <AnimatePresence>
        {playbackWarning && mode !== 'expanded' && (
          <motion.div motionScale="popup"
            key="audio-url-warning"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed left-1/2 top-16 z-[250] w-[calc(100vw-28px)] max-w-[460px] -translate-x-1/2 rounded-2xl border border-amber-300/20 bg-[#1c1509]/95 px-4 py-3 text-[12px] leading-relaxed text-amber-100/85 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-black text-amber-200">재생할 수 없습니다</div>
                <div className="mt-0.5">{playbackWarning}</div>
              </div>
              <button type="button" onClick={() => setPlaybackWarning(null)} className="shrink-0 rounded-full p-1 text-amber-100/50 hover:bg-white/10 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isMobile && mode === 'expanded' && (
        <motion.div motionScale="screen"
          key="mobile-expanded-player-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[235] bg-transparent"
          onClick={() => handleModeChange('collapsed')}
          aria-hidden="true"
        />
      )}

      <motion.div motionScale="screen"
        transition={{
          type: 'tween',
          duration: isExpandedDragging ? 0 : 0.16,
          ease: 'easeOut',
        }}
        data-player-bottom-dock={mode !== 'expanded' && (isSharedPlayerMode || isCompactPlayer) ? '' : undefined}
        ref={playerRef}
        initial={false}
        animate={{ 
          x: mode === 'expanded' ? (isMobile ? '-50%' : expandedPosition.x) : (isMiniPlayerDocked && isCompactPlayer ? 0 : (isSharedPlayerMode || isCompactPlayer ? '-50%' : 0)),
          y: mode === 'expanded' ? (isMobile ? '-50%' : expandedPosition.y) : 0
        }}
        className={`fixed z-[240] flex flex-col ${
          mode === 'expanded'
            ? isMobile
              ? 'top-1/2 left-1/2 w-[calc(100vw-28px)] max-w-[400px]'
              : 'top-[88px] right-6 w-[370px] max-w-[calc(100vw-40px)]'
            : isMiniPlayerDocked && isCompactPlayer
            ? 'bottom-[18px] right-[-22px] w-[80px] items-end'
            : isSharedPlayerMode || isCompactPlayer
            ? 'bottom-[12px] left-1/2 w-[calc(100vw-24px)] max-w-[520px] items-center'
            : 'top-2 left-[clamp(16px,calc(100vw-1550px),198px)] w-[305px] items-start'
        }`}
      >
        <AnimatePresence mode="popLayout">
          {mode === 'collapsed' && (
            <motion.div motionScale="screen"
              key={isMiniPlayerDocked && isCompactPlayer ? "collapsed-docked" : "collapsed"}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              drag={isCompactPlayer && !isMiniPlayerDocked ? "x" : false}
              dragConstraints={isCompactPlayer && !isMiniPlayerDocked ? { left: 0, right: 110 } : undefined}
              dragElastic={0.14}
              onDrag={handleCollapsedMiniDrag}
              onDragEnd={handleCollapsedMiniDragEnd}
              className={`${isMiniPlayerDocked && isCompactPlayer ? 'w-[58px]' : 'w-full'} relative rounded-2xl border border-[#FFBB22]/25 bg-[#1b1712]/96 shadow-[0_8px_24px_rgba(255,187,34,0.14)] backdrop-blur-xl touch-pan-y`}
            >
              {isMiniPlayerDocked && isCompactPlayer ? (
                <motion.button
                  type="button"
                  drag="x"
                  dragConstraints={{ left: -84, right: 0 }}
                  dragElastic={0.12}
                  onDragEnd={handleDockedMiniDragEnd}
                  onClick={(e) => { e.stopPropagation(); if (!miniPlayerDragJustEndedRef.current) setIsMiniPlayerDocked(false); }}
                  className="group relative flex h-[58px] w-[58px] items-center justify-center overflow-hidden rounded-full border border-[#FFBB22]/45 bg-[#1b1712] text-[#FFBB22] shadow-[0_8px_20px_rgba(0,0,0,0.34),0_0_14px_rgba(255,187,34,0.12)] cursor-grab active:cursor-grabbing"
                  aria-label="소형 플레이어 펼치기"
                  title="소형 플레이어 펼치기"
                >
                  {shouldUseCoverImage ? (
                    <img
                      src={currentTrack.imageUrl}
                      alt={currentTrack.title}
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      onError={() => setImageLoadFailed(true)}
                      className={`h-full w-full rounded-full object-cover ${isPlaying ? 'animate-[spin_4s_linear_infinite]' : ''}`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-[#FFBB22]/22 via-[#2a2117] to-black/40">
                      <Music className="h-5 w-5 text-[#FFBB22]/80" />
                    </div>
                  )}
                  <span className="pointer-events-none absolute inset-0 rounded-full bg-black/12" />
                  <span className="pointer-events-none absolute left-1.5 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-[#FFBB22]/55" />
                </motion.button>
              ) : (
                <>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); clearPlayer(); }}
                className="absolute -right-2 -top-2 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-[#FFBB22]/30 bg-[#211912] text-[#FFBB22]/80 shadow-[0_6px_16px_rgba(0,0,0,0.36),0_0_10px_rgba(255,187,34,0.12)] transition-all hover:bg-[#FFBB22] hover:text-black"
                title="플레이어 닫기"
                aria-label="플레이어 닫기"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <div className="overflow-hidden rounded-2xl">
                <div className="h-[2px] w-full bg-white/10">
                  <div
                    className="h-full bg-[#FFBB22] transition-none"
                    style={{ width: `${(currentTime / (duration || 1)) * 100}%` }}
                  />
                </div>
                <div className="flex h-[54px] items-center gap-2 px-2 pr-8">
                  <button
                    type="button"
                    onClick={handleMiniPlayerExpandClick}
                    className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#FFBB22]/20 bg-[#241b12]/70"
                    title="대형 플레이어 열기"
                    aria-label="대형 플레이어 열기"
                  >
                    {shouldUseCoverImage ? (
                      <img
                        src={currentTrack.imageUrl}
                        alt={currentTrack.title}
                        draggable={false}
                        onDragStart={(e) => e.preventDefault()}
                        onError={() => setImageLoadFailed(true)}
                        className={`h-full w-full object-cover ${isPlaying ? 'animate-[spin_4s_linear_infinite]' : ''}`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-sky-500/10 via-violet-500/10 to-white/[0.03]">
                        <Music className="h-5 w-5 text-white/35" />
                      </div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleMiniPlayerExpandClick}
                    className="min-w-0 flex-1 text-left"
                  >
                    <ScrollText text={currentTrack.title || 'Untitled'} className="text-[11px] font-black text-white/85" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); playPrev(); }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#FFBB22]/75 transition-all hover:bg-[#FFBB22]/14 hover:text-[#FFBB22]"
                    title="이전 곡"
                    aria-label="이전 곡"
                  >
                    <SkipBack className="h-4 w-4 fill-current" />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); togglePlayPause(); }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFBB22]/18 text-[#FFBB22] shadow-[0_0_12px_rgba(255,187,34,0.18)] transition-all hover:bg-[#FFBB22] hover:text-black"
                    title={isPlaying ? '일시정지' : '재생'}
                    aria-label={isPlaying ? '일시정지' : '재생'}
                  >
                    {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); playNext(); }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#FFBB22]/75 transition-all hover:bg-[#FFBB22]/14 hover:text-[#FFBB22]"
                    title="다음 곡"
                    aria-label="다음 곡"
                  >
                    <SkipForward className="h-4 w-4 fill-current" />
                  </button>
                </div>
              </div>
                </>
              )}
            </motion.div>
          )}

          {mode === 'expanded' && (
            <motion.div motionScale="screen"
              key="expanded"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full md:w-[370px] max-h-[82vh] overflow-y-auto overscroll-contain bg-[#1d1913] border border-[#FFBB22]/42 rounded-3xl shadow-[0_22px_55px_rgba(0,0,0,0.55),0_0_30px_rgba(255,187,34,0.10)] flex flex-col pt-5 pb-6 px-5 relative scrollbar-hide"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', overscrollBehavior: 'contain' }}
            >
              <style>{`
                .scrollbar-hide::-webkit-scrollbar {
                  display: none;
                }
              `}</style>
              {shouldUseCoverImage ? (
                <div 
                  className="absolute inset-0 bg-cover bg-center opacity-[0.06] saturate-150 pointer-events-none"
                  style={{ backgroundImage: `url(${currentTrack.imageUrl})` }}
                />
              ) : (
                 <div className="absolute inset-0 bg-gradient-to-br from-[#FFBB22]/14 via-[#2a2015]/35 to-black/10 opacity-100 pointer-events-none" />
              )}

              <div className="absolute top-2 left-4 right-4 flex items-center justify-between z-20">
                 <div ref={menuRef} className="relative">
                   <button 
                      onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }}
                      className="p-2 hover:bg-white/10 rounded-full transition-all text-white/50"
                   >
                      <MoreHorizontal className="w-5 h-5" />
                   </button>
                   <AnimatePresence>
                     {showMenu && (
                       <motion.div motionScale="popup"
                         initial={{ opacity: 0, scale: 0.95, y: -10 }}
                         animate={{ opacity: 1, scale: 1, y: 0 }}
                         exit={{ opacity: 0, scale: 0.95, y: -10 }}
                         className="absolute top-full left-0 mt-2 w-48 bg-[#1a1a1a] border border-white/10 rounded-xl shadow-2xl py-2 z-30"
                       >
                       {[
                           { icon: Info, label: '상세정보', action: () => { handleShowDetails(); setShowMenu(false); } },
                           { icon: Download, label: '다운로드', action: () => { handleDownload(currentTrack.url, currentTrack.title); setShowMenu(false); } },
                           { icon: Music, label: '다음곡에 적용', action: () => { handleApplyNext(); setShowMenu(false); } },
                           { icon: Share2, label: isSharedPlayerMode ? '링크 복사' : '공유', action: () => { isSharedPlayerMode ? handleCopyShareLink() : handleShare(); setShowMenu(false); } },
                           canUseFavorite ? { icon: Star, label: isFavoriteActive ? '즐겨찾기 해제' : '즐겨찾기', action: () => { handleToggleFavorite(); setShowMenu(false); } } : null,
                           { icon: FolderOutput, label: isPlaylistTrack ? '폴더 이동' : '플레이리스트 저장', action: () => { handleSaveOrMovePlaylist(); setShowMenu(false); } },
                           !isSharedPlayerMode ? { icon: Trash2, label: isPlaylistTrack ? '리스트 삭제' : '삭제', action: () => { handleDelete(); setShowMenu(false); }, danger: true } : null,
                         ].filter(Boolean).map((m: any, i) => (
                           <button
                             key={i}
                             onClick={(e) => { e.stopPropagation(); m.action(); }}
                             className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-white/5 transition-all
                               ${m.danger ? 'text-red-400 hover:text-red-300' : 'text-white/80 hover:text-white'}
                             `}
                           >
                             <m.icon className="w-4 h-4" />
                             {m.label}
                           </button>
                         ))}
                       </motion.div>
                     )}
                   </AnimatePresence>
                 </div>

                 {isMobile ? (
                   <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleModeChange('collapsed'); }}
                      className="p-2.5 hover:bg-white/10 rounded-full transition-all text-white/55 hover:text-white"
                      title="소형 플레이어로 접기"
                      aria-label="소형 플레이어로 접기"
                   >
                      <ChevronDown className="w-6 h-6" />
                   </button>
                 ) : (
                   <button 
                      onPointerDown={handleExpandedDragStart}
                      onPointerMove={handleExpandedDragMove}
                      onPointerUp={handleExpandedDragEnd}
                      onPointerCancel={handleExpandedDragEnd}
                      className="p-2 px-6 hover:bg-white/10 rounded-full transition-all text-white/50 cursor-grab active:cursor-grabbing"
                      title="드래그로 이동"
                   >
                      <div className="w-8 h-1.5 bg-white/20 rounded-full" />
                   </button>
                 )}

                 <div className="flex items-center gap-1">
                   {!isMobile && (
                     <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleModeChange('collapsed'); }}
                        className="p-2 hover:bg-white/10 rounded-full transition-all text-white/50 hover:text-white"
                        title="초소형 플레이어로 접기"
                        aria-label="초소형 플레이어로 접기"
                     >
                        <ChevronDown className="w-5 h-5" />
                     </button>
                   )}
                   <button 
                      type="button"
                      onClick={(e) => { e.stopPropagation(); clearPlayer(); }}
                      className="p-2 hover:bg-white/10 rounded-full transition-all text-white/50 hover:text-white"
                      title="플레이어 닫기"
                      aria-label="플레이어 닫기"
                   >
                      <X className="w-5 h-5" />
                   </button>
                 </div>
              </div>

              <button
                type="button"
                onClick={() => setShowLyrics((v) => !v)}
                className="w-full aspect-square mt-6 mb-5 shrink-0 rounded-2xl overflow-hidden shadow-[0_18px_34px_rgba(0,0,0,0.35)] bg-[#171410] border border-[#FFBB22]/12 flex items-center justify-center relative z-10 text-left group focus:outline-none focus:ring-2 focus:ring-[#FFBB22]/55"
                aria-label={showLyrics ? '가사 닫기' : '가사 보기'}
              >
                 {shouldUseCoverImage ? (
                    <img
                      src={currentTrack.imageUrl}
                      alt={currentTrack.title}
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      onError={() => setImageLoadFailed(true)}
                      className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${showLyrics ? 'opacity-75' : 'opacity-100'}`}
                    />
                 ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-sky-500/10 via-violet-500/10 to-white/[0.03]">
                      <Music className={`w-20 h-20 text-white/20 transition-opacity ${showLyrics ? 'opacity-20' : 'opacity-100'}`} />
                      {!showLyrics && <span className="mt-3 rounded-full border border-white/10 bg-black/25 px-3 py-1 text-[11px] font-bold text-white/45">커버 없음</span>}
                    </div>
                 )}

                 {showLyrics && (
                   <div className="absolute inset-0 bg-black/10" />
                 )}

                 <AnimatePresence mode="wait">
                   {showLyrics ? (
                     <motion.div motionScale="screen"
                       key="lyrics"
                       initial={{ opacity: 0 }}
                       animate={{ opacity: 1 }}
                       exit={{ opacity: 0 }}
                       className="absolute inset-0 z-10 flex flex-col p-4"
                     >
                       <div className="flex items-center justify-between mb-2 shrink-0">
                         <span className="text-[#FFBB22] text-sm font-bold">가사</span>
                         <span className="text-[11px] text-white/60">다시 누르면 닫힘</span>
                       </div>

                       {lyricLines.length > 0 ? (
                         <div
                           ref={lyricScrollRef}
                           onWheel={pauseLyricAutoScroll}
                           onTouchStart={pauseLyricAutoScroll}
                           onPointerDown={pauseLyricAutoScroll}
                           className="flex-1 overflow-y-auto pr-1 space-y-1.5 text-[13px] leading-snug scrollbar-hide"
                         >
                           {lyricLines.map((line, index) => {
                             const isSection = isLyricSectionLine(line);
                             return (
                               <p
                                 key={`${line}-${index}`}
                                 ref={(el) => { lyricLineRefs.current[index] = el; }}
                                 className={`transition-colors duration-300 ${
                                   isSection
                                     ? 'text-[#FFBB22]/90 font-bold pt-2 pb-0.5 tracking-wide text-[12px]'
                                     : 'text-white/90'
                                 }`}
                               >
                                 {line}
                               </p>
                             );
                           })}
                         </div>
                       ) : (
                         <div className="flex-1 flex items-center justify-center text-center text-white/70 text-sm leading-relaxed">
                           표시할 가사가 없습니다.
                         </div>
                       )}
                     </motion.div>
                   ) : null}
                 </AnimatePresence>
              </button>

              <div className="relative z-10 flex-1 flex flex-col w-full min-w-0">
                <div className="flex items-center justify-between gap-4 mb-1">
                   <div className="flex-1 min-w-0 pr-2 overflow-hidden">
                     <ScrollText text={currentTrack.title || 'Untitled Track'} className="text-xl font-bold leading-tight" />
                   </div>
                   {canUseFavorite && (
                     <button onClick={handleToggleFavorite} className={`shrink-0 transition-colors ${isFavoriteActive ? 'text-yellow-400 hover:text-yellow-300' : 'text-white/40 hover:text-[#FFBB22]'}`} title={isFavoriteActive ? '즐겨찾기 해제' : '즐겨찾기'}>
                        <Star className={`w-5 h-5 ${isFavoriteActive ? 'fill-yellow-400' : ''}`} />
                     </button>
                   )}
                </div>
                <p className="text-sm opacity-60 mb-4 truncate">{artistDisplay}</p>

                {playbackWarning && (
                  <div className="mb-4 rounded-2xl border border-amber-300/20 bg-amber-500/10 px-3 py-2 text-[12px] leading-relaxed text-amber-100/90">
                    <div className="font-black text-amber-200">재생할 수 없습니다</div>
                    <div className="mt-0.5 text-amber-100/75">{playbackWarning}</div>
                  </div>
                )}

                <div className="w-full mb-5 group cursor-pointer">
                  <input 
                    type="range"
                    min={0}
                    max={duration || 100}
                    value={currentTime}
                    onChange={(e) => seek(Number(e.target.value))}
                    className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-[#FFBB22] [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:opacity-0 group-hover:[&::-webkit-slider-thumb]:opacity-100 transition-all"
                    style={{
                      background: `linear-gradient(to right, #FFBB22 ${(currentTime / (duration || 1)) * 100}%, rgba(255,255,255,0.1) ${(currentTime / (duration || 1)) * 100}%)`
                    }}
                  />
                  <div className="flex justify-between text-[10px] font-mono opacity-50 mt-2">
                     <span>{formatTime(currentTime)}</span>
                     <span>{formatTime(duration)}</span>
                  </div>
                </div>

                <div className="w-full flex items-center justify-between gap-2 mb-5">
                   <button onClick={() => setIsShuffle(!isShuffle)} className={`p-2 transition-all ${isShuffle ? 'text-[#FFBB22]' : 'text-white/40 hover:text-white/80'}`}>
                      <Shuffle className="w-5 h-5" />
                   </button>
                   <button onClick={playPrev} className="p-2 text-white/80 hover:text-white transition-all hover:scale-110 active:scale-95">
                      <SkipBack className="w-6 h-6 fill-current" />
                   </button>

                   <button onClick={togglePlayPause} className="w-14 h-14 bg-[#FFBB22] text-black rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-[0_10px_24px_rgba(255,187,34,0.26)] shrink-0">
                      {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-1" />}
                   </button>

                   <button onClick={playNext} className="p-2 text-white/80 hover:text-white transition-all hover:scale-110 active:scale-95">
                      <SkipForward className="w-6 h-6 fill-current" />
                   </button>
                   <button 
                    onClick={() => setRepeatMode(repeatMode === 'none' ? 'all' : repeatMode === 'all' ? 'one' : 'none')} 
                    className={`p-2 transition-all ${repeatMode !== 'none' ? 'text-[#FFBB22]' : 'text-white/40 hover:text-white/80'}`}
                   >
                      {repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
                   </button>
                </div>

                <div className="w-full pt-3 border-t border-white/10 flex items-center gap-3 group">
                   <button onClick={toggleMute} className="text-white/50 hover:text-white">
                      {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                   </button>
                   <input 
                      type="range"
                      min={0} max={1} step={0.01}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      className="w-full h-1 bg-white/10 rounded-full appearance-none cursor-pointer outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:opacity-0 group-hover:[&::-webkit-slider-thumb]:opacity-100 transition-all"
                      style={{
                        background: `linear-gradient(to right, white ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.1) ${(isMuted ? 0 : volume) * 100}%)`
                      }}
                   />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <SunoTrackDetailModal
        open={localDetailsOpen}
        track={{
          ...currentTrack,
          creatorDisplayId: artistDisplay,
          lyrics: lyricsText || currentTrack.lyrics || currentTrack.parent?.lyrics,
          style: currentTrack.parent?.style || currentTrack.parent?.prompt || currentTrack.style || currentTrack.prompt,
          status: currentTrack.parent?.status || currentTrack.status || 'Completed',
          createdAt: currentTrack.parent?.createdAt || currentTrack.createdAt,
          taskId: currentTrack.parent?.taskId || currentTrack.taskId || currentTrack.parent?.id || currentTrack.id,
          requestPayload: currentTrack.parent?.requestPayload || currentTrack.requestPayload,
          audioUrl: currentTrack.audioUrl || currentTrack.url || currentTrack.parent?.audioUrl,
          parent: currentTrack.parent,
        }}
        onClose={() => setLocalDetailsOpen(false)}
      />
    </>
  );
}
