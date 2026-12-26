import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useNavigate } from '../../lib/musicNoteLeaveGuard1603';
import { Bell, Check, ChevronRight, Heart, Mail, Megaphone, Music2, Settings2, UserRoundPlus, X } from 'lucide-react';
import { auth } from '../../firebase';
import { AnimatePresence, motion } from '../../lib/scaledMotion';
import { useGlobalPlayerControls } from '../../contexts/GlobalPlayerContext';
import {
  readExploreFollowMembership379, readExploreFollowingExactCount379,
  readExploreProfileConnectionExactCount379, setExploreFollow,
} from '../../services/exploreSocialService';
import { queueExploreFollowFinalState380, readPendingExploreFollowIntents380 } from '../../services/exploreFollowBatchService380';
import {
  NOTIFICATION_EXAMPLE_ROWS, NOTIFICATION_PREFERENCES_DEFAULT,
  isNotificationVisualPreview, collapseRepeatedFollowNoticesByActor554, readNotificationMasterEnabled,
  readNotificationPreferences, saveNotificationMasterEnabled, saveNotificationPreferences,
  notificationSectionFor, type InboxNotification, type NotificationCategory,
  type NotificationPreferences, type NotificationSection,
} from '../../services/notifications/notificationModel';
import {
  NOTIFICATION_ACCOUNT_SYNC_ENABLED_003,
  loadNotificationAccountSettings003, saveNotificationAccountSettings003,
  type NotificationAccountSettings003,
} from '../../services/notifications/notificationAccountSync003';
import {NOTIFICATION_INBOX_ENABLED_004,readOwnNotificationInbox004,invalidateOwnNotificationInbox004,
  readCachedNotificationInbox004,
  projectCompletedExistingGenerations004,findNotificationRecentIndex}
  from '../../services/notifications/notificationInbox004';
import {readCompletedGenerationLog016,mergeCompletedGenerationNotices016,
  notificationRecentLogKey016} from '../../services/notifications/notificationRecentLog016';
import {useNotificationDots017} from '../../services/notifications/useNotificationDots017';
import {NOTIFICATION_DOT_EVENT_017,acknowledgeNotificationTab017} from '../../services/notifications/notificationDotState017';
import { notificationImageCache } from '../../services/notifications/notificationImageCache.mjs';
import { readCachedExplorePublicProfileFirstView684 } from '../../services/exploreProfileFirstViewService';
import { readNotificationFeedImage, readNotificationFeedTrack, restoreNotificationFeedMetadata } from '../../services/exploreSessionCache';
import { EXPLORE_API_BASE } from '../../config/exploreEnvironment';
import { favoritesStore } from '../../hooks/useFavoritesStore';
import { isMusicNoteItemRemoved } from '../../lib/musicNoteSavedState';
import { readCatalogSnapshotFromLocalCache } from '../../lib/userDataEngine';
import { largeCacheAwareStorage } from '../../lib/largeCacheStore';
import { notificationOwnPublishedNote, notificationMedia, notificationHttps, notificationRecentSnapshot, notificationCachedNotes } from '../../services/notifications/notificationLocalLinks.mjs';
import './notificationPanel.css';

type Props = {
  open: boolean;
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  recentHistory?: readonly unknown[];
  onOpenRecentSong?: (noticeId: string) => boolean;
};

const TYPES: Array<{ key: NotificationCategory; label: string; detail: string }> = [
  { key: 'like', label: '내 곡 좋아요', detail: '좋아요 알림 핑크 점 표시' },
  { key: 'follow', label: '새 팔로워', detail: '새 팔로워 핑크 점 표시' },
  { key: 'complete', label: '곡 생성 완료', detail: '생성 완료 핑크 점 표시' },
  { key: 'announcement', label: '공지사항', detail: '운영 공지 핑크 점 표시' },
  { key: 'message', label: '개인 메시지', detail: '개인 메시지 핑크 점 표시' },
];

const iconFor = (type: NotificationCategory) => {
  if (type === 'like') return <Heart size={18} />;
  if (type === 'follow') return <UserRoundPlus size={18} />;
  if (type === 'complete') return <Music2 size={18} />;
  if (type === 'announcement') return <Megaphone size={18} />;
  return <Mail size={18} />;
};
// One native checkbox drives the visual sliding switch for the master setting
// and for every category. Keyboard, touch and screen readers share its state.
function NotificationSwitch({ checked, onChange, label, disabled = false }: {
  checked: boolean; onChange: () => void; label: string; disabled?: boolean;
}) {
  return (
    <span className="soridraw-notification-switch-control">
      <input type="checkbox" role="switch" className="soridraw-notification-switch-input"
        checked={checked} onChange={onChange} disabled={disabled} aria-label={label} />
      <span className="soridraw-notification-switch-track" aria-hidden="true">
        <span className="soridraw-notification-switch-thumb" />
      </span>
    </span>
  );
}
const isPreviewSample = (row: InboxNotification): boolean => row.id.startsWith('example-');

// Only draw existing pixels; never assign a remote image source in the inbox.
const EMPTY_ARTWORK_URLS: readonly string[] = [];
function CachedNotificationImage({ uid, urls, fallback }: {
  uid: string; urls: readonly string[]; fallback: React.ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  // Re-draw only when the actual image sources change, not on array identity.
  const urlKey = urls.join('\n');
  useLayoutEffect(() => {
    let active=true;
    const canvas=canvasRef.current;
    const isActive=()=>active&&canvasRef.current===canvas&&auth.currentUser?.uid===uid;
    const readyNow=Boolean(canvas&&isActive()&&notificationImageCache.draw(uid,urls,canvas));
    setReady(readyNow);
    if(!readyNow&&canvas&&isActive()){
      // Children can commit before the parent's cache attachment.
      void Promise.resolve().then(()=>{
        if(!isActive())return false;
        return notificationImageCache.draw(uid,urls,canvas)||
          notificationImageCache.drawStored(uid,urls,canvas,isActive);
      }).then(found=>{if(isActive())setReady(found)}).catch(()=>{});
    }
    return ()=>{active=false};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, urlKey]);
  return <>
    {!ready && fallback}
    <canvas ref={canvasRef} width={64} height={64} aria-hidden="true"
      style={{ width:'100%', height:'100%', pointerEvents:'none', display:ready?'block':'none' }} />
  </>;
}
const displayElapsedMs = (row: InboxNotification): number =>
  isPreviewSample(row) ? row.createdAt : Math.max(0, Date.now() - row.createdAt);
const hasPlayableSong = (row: InboxNotification): boolean =>
  Boolean(row.song && (/^https:\/\//i.test(row.song.audioUrl || '') ||
    validInternalSharePath(row.song.sharePath)));

const timeLabel = (millisecondsAgo: number): string => {
  if (millisecondsAgo < 60 * 60 * 1000) return '방금 전';
  const hours = Math.floor(millisecondsAgo / (60 * 60 * 1000));
  return hours < 24 ? hours + '시간 전' : Math.floor(hours / 24) + '일 전';
};
const validInternalSharePath = (path: string | undefined): string | null => {
  if (!path) return null;
  // Prevent user-controlled notification payloads from becoming a cross-origin URL.
  if (!/^\/(?:suno-library|explore)(?:\?|$)/.test(path) ||
      path.includes('\\') || path.includes('//')) return null;
  return path;
};

export default function NotificationPanel({ open, anchorRef, onClose, recentHistory: suppliedRecentHistory = [], onOpenRecentSong }: Props) {
  const navigate = useNavigate();
  const location=useLocation();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const detailCloseRef = useRef<HTMLButtonElement>(null);
  const { playTrack } = useGlobalPlayerControls();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const initialSection = NOTIFICATION_INBOX_ENABLED_004 || isNotificationVisualPreview() ? 'activity' : 'creation';
  const [activeSection, setActiveSection] = useState<NotificationSection>(initialSection);
  const [prefs, setPrefs] = useState<NotificationPreferences>(NOTIFICATION_PREFERENCES_DEFAULT);
  const [masterEnabled, setMasterEnabled] = useState(true);
  // Account-wide settings are staged behind the approved shared-backend
  // activation flag. Until then, keep existing local switches untouched.
  const [accountSettings, setAccountSettings] = useState<NotificationAccountSettings003 | null>(null);
  const [remoteInbox, setRemoteInbox] = useState<{
    uid:string;items:InboxNotification[];preferences:NotificationAccountSettings003|null
  }>({uid:'',items:[],preferences:null});
  const [remoteRefreshKey,setRemoteRefreshKey] = useState(0);
  const [remoteLoading, setRemoteLoading] = useState(false);
  // PREVIEW only: explicit user-opened GET reports real verified server success.
  // This status makes no additional network request and stores no credentials.
  const [remoteAuthProof027,setRemoteAuthProof027] = useState<{
    uid:string;state:'idle'|'checking'|'verified'|'failed';count:number;httpCode:string
  }>({uid:'',state:'idle',count:0,httpCode:''});
  const [settingsSyncBusy, setSettingsSyncBusy] = useState(false);
  const syncGenerationRef = useRef(0);
  const [position, setPosition] = useState({ left: 80, top: 12 });
  const [followBusy, setFollowBusy] = useState<string | null>(null);
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState('');
  const [selectedMessage, setSelectedMessage] = useState<InboxNotification | null>(null);
  const uid = auth.currentUser?.uid || '';
  // Last good inbox of this exact account: painted at once on open/refresh while
  // the single existing GET revalidates. Loading text only when nothing is cached.
  const cachedInbox = useMemo(() => (
    open && NOTIFICATION_INBOX_ENABLED_004 && uid && auth.currentUser?.uid === uid
      ? readCachedNotificationInbox004(uid) : null
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [open, uid, remoteRefreshKey]);
  // Stable identity: a fresh object per render would recompute rows/artwork and
  // re-run every avatar canvas effect (visible flicker on first open).
  const inbox = useMemo(() => (
    remoteInbox.uid === uid ? remoteInbox
      : cachedInbox ? { uid, ...cachedInbox } : remoteInbox
  ), [remoteInbox, uid, cachedInbox]);
  const inboxRef = useRef(inbox);
  inboxRef.current = inbox;
  useLayoutEffect(() => {
    if (!uid || typeof document === 'undefined') return;
    return notificationImageCache.attach(uid, document, () => auth.currentUser?.uid === uid);
  }, [uid]);

  useEffect(() => {
    if (!open) return;
    const savedPreferences = readNotificationPreferences(uid);
    setPrefs(savedPreferences);
    setMasterEnabled(readNotificationMasterEnabled(uid, savedPreferences));
    setAccountSettings(null);
    setSettingsSyncBusy(false);
    syncGenerationRef.current += 1;
    setSettingsOpen(false);
    setActiveSection(initialSection);
    setNotice('');
    setSelectedMessage(null);
    setRemoteAuthProof027({uid:'',state:'idle',count:0,httpCode:''});
  }, [open, uid, initialSection]);

  useEffect(() => {
    if (!open || !settingsOpen || !NOTIFICATION_ACCOUNT_SYNC_ENABLED_003) return;
    const user = auth.currentUser;
    if (!user || user.uid !== uid) return;
    const generation = ++syncGenerationRef.current;
    let live = true;
    setSettingsSyncBusy(true);
    setAccountSettings(null);
    setNotice('');
    const local = readNotificationPreferences(uid);
    const localMaster = readNotificationMasterEnabled(uid, local);
    // Exactly one GET on explicit settings-open; old custom local OFF values
    // migrate only if the server still has revision 0. No interval/polling.
    void loadNotificationAccountSettings003(user, {master:localMaster,...local})
      .then(result => {
        if (!live || generation !== syncGenerationRef.current ||
            auth.currentUser?.uid !== uid) return;
        const {revision: _revision, master, ...choices} = result.settings;
        const next=choices as NotificationPreferences;
        setAccountSettings(result.settings);
        setPrefs(next);
        setMasterEnabled(master);
        saveNotificationPreferences(uid, next);
        saveNotificationMasterEnabled(uid, master);
        if(result.status === 'conflict')
          setNotice('다른 기기에서 먼저 저장한 알림 설정을 불러왔습니다. 필요한 항목을 다시 선택해 주세요.');
      })
      .catch(() => {
        if (live && generation === syncGenerationRef.current)
          setNotice('알림 설정 서버 연결에 실패했습니다. 설정을 다시 열어 주세요.');
      })
      .finally(() => {
        if(live && generation === syncGenerationRef.current)
          setSettingsSyncBusy(false);
      });
    return () => { live=false; syncGenerationRef.current+=1; };
  }, [open, settingsOpen, uid]);

  // One account-scoped GET only on explicit inbox open; tab changes reuse rows.
  useEffect(() => {
    if (!open || !NOTIFICATION_INBOX_ENABLED_004) return;
    const current = auth.currentUser;
    if (!current || current.uid !== uid) return;
    let live = true;
    // Drop only a stale result; keep the painted cache rows.
    setRemoteInbox(prev => prev.uid === '' && !prev.items.length ? prev : {uid:'',items:[],preferences:null});
    setRemoteLoading(true);
    setRemoteAuthProof027({uid:current.uid,state:'checking',count:0,httpCode:''});
    void readOwnNotificationInbox004(current).then(({items,preferences}) => {
      if (!live || auth.currentUser !== current) return;
      // Identical to what is already painted (cache hit): keep the same
      // references so nothing re-renders or re-draws; otherwise swap atomically.
      const shown = inboxRef.current;
      const same = shown.uid === current.uid &&
        JSON.stringify(shown.items) === JSON.stringify(items) &&
        JSON.stringify(shown.preferences) === JSON.stringify(preferences);
      setRemoteInbox(same
        ? {uid:current.uid,items:shown.items,preferences:shown.preferences}
        : {uid:current.uid,items,preferences});
      // Reached only after Firebase ID token + AppCheck GET 200 and JSON
      // owner-scoped payload validation. Sample rows are NOT included here.
      setRemoteAuthProof027({uid:current.uid,state:'verified',count:items.length,httpCode:''});
    }).catch((error:unknown) => {
      if (!live || auth.currentUser !== current) return;
      const message=error instanceof Error?error.message:'';
      const httpCode=/^NOTIFICATION_INBOX_HTTP_([1-5][0-9]{2})$/.exec(message)?.[1]||'';
      setRemoteAuthProof027({uid:current.uid,state:'failed',count:0,httpCode});
      setNotice('알림을 불러오지 못했습니다. 다시 열어 확인해 주세요.');
    }).finally(() => {
      if (live) setRemoteLoading(false);
    });
    return () => { live = false; };
  }, [open, uid, remoteRefreshKey]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      const width = Math.min(418, window.innerWidth - 24);
      // The panel sits beside the left rail even when its width is collapsed.
      const left = Math.min(
        window.innerWidth - width - 12,
        Math.max(12, (rect?.right ?? 64) + 10),
      );
      setPosition({ left: Math.round(left), top: Math.min(65, Math.max(12, window.innerHeight - 240)) });
    };
    update();
    // Resizing an external browser window invalidates the anchoring viewport.
    // Close instead of allowing a stale fixed panel at the wrong location.
    window.addEventListener('resize', onClose);
    // The Studio split-bar only moves the rail: reposition without closing.
    window.addEventListener('soridraw-studio-frame-resize', update as EventListener);
    return () => {
      window.removeEventListener('resize', onClose);
      window.removeEventListener('soridraw-studio-frame-resize', update as EventListener);
    };
  }, [open, anchorRef, onClose]);

  useEffect(() => {
    if (open) closeButtonRef.current?.focus();
  }, [open]);

  useEffect(() => {
    setFollowBusy(null);
    setFollowed({});
  }, [uid]);

  useEffect(() => {
    if (selectedMessage) detailCloseRef.current?.focus();
  }, [selectedMessage]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      // Modal backdrop owns dismissal while a message is being read.
      if (selectedMessage) return;
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (selectedMessage) {
        event.stopImmediatePropagation();
        setSelectedMessage(null);
      } else {
        onClose();
        anchorRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, anchorRef, onClose, selectedMessage]);

  // No live subscription, polling, per-user list scan, or backend writes in
  // the UI release. A verified recipient-scoped backend inbox is a separate
  // activation gate. PREVIEW examples are explicitly labelled as examples.
  // Preview-only samples remain testable even though the shared collector is
  // OFF. Never present them as actual users or mix them into real sections.
  const visualExample = isNotificationVisualPreview();
  // Creation history comes from the current account's local Recent data.
  const [localLogVersion,setLocalLogVersion]=useState(0);
  useEffect(()=>{
    if(!open||!uid)return;
    // Other tabs on this browser can finish generating while this inbox is
    // open. Storage events are local-only; they issue no server requests.
    const onStorage=(event:StorageEvent)=>{
      if(event.key===notificationRecentLogKey016(uid))
        setLocalLogVersion(value=>value+1);
    };
    const onLocalChange=()=>setLocalLogVersion(value=>value+1);
    window.addEventListener('storage',onStorage);
    window.addEventListener(NOTIFICATION_DOT_EVENT_017,onLocalChange);
    return ()=>{
      window.removeEventListener('storage',onStorage);
      window.removeEventListener(NOTIFICATION_DOT_EVENT_017,onLocalChange);
    };
  },[open,uid]);
  const recentHistory=useMemo(()=>{
    if(!open||!uid||auth.currentUser?.uid!==uid)return [];
    try{return notificationRecentSnapshot(uid,suppliedRecentHistory,largeCacheAwareStorage,location.pathname!=='/studio');}
    catch{return location.pathname==='/studio'?suppliedRecentHistory:[];}
  },[open,uid,suppliedRecentHistory,location.pathname,localLogVersion]);
  const localCompletions = useMemo(() => (
    open && uid && auth.currentUser?.uid === uid
      ? mergeCompletedGenerationNotices016(
          projectCompletedExistingGenerations004(recentHistory),
          readCompletedGenerationLog016(uid))
      : []
  ), [uid, recentHistory, open, localLogVersion]);
  // The already-authenticated inbox read includes canonical account preferences
  // at no additional D1 query. Never hide its valid rows behind a stale local
  // setting from a different device. Confirmed changes win by revision.
  const serverPreferences = inbox.uid === uid ? inbox.preferences : null;
  // Account settings sync is still OFF: server defaults must not overwrite
  // previously saved device-local pink-dot preferences.
  const effectivePreferences = NOTIFICATION_INBOX_ENABLED_004 && NOTIFICATION_ACCOUNT_SYNC_ENABLED_003
    ? (accountSettings && (!serverPreferences ||
        accountSettings.revision >= serverPreferences.revision)
        ? accountSettings : serverPreferences)
    : null;
  // Pink-dot settings never hide stored notifications or stop delivery.
  // Backend unavailable/slow? Keep the user's genuine local creations.
  // Never reuse remote rows belonging to a different account.
  const allRows=useMemo(()=>{
    const genuineRows=NOTIFICATION_INBOX_ENABLED_004
      ? (inbox.uid===uid ? [...inbox.items,...localCompletions] : [...localCompletions])
      : [...localCompletions];
    // Real inbox only, including during initial loading, empty tabs and errors.
    return collapseRepeatedFollowNoticesByActor554(genuineRows).filter(row=>!isPreviewSample(row));
  },[visualExample,localCompletions,inbox,uid]);
  const rows=useMemo(()=>allRows.filter(row=>
    notificationSectionFor(row.category)===activeSection),[allRows,activeSection]);
  const [noteMediaVersion,setNoteMediaVersion]=useState(0);
  const [localNoteCatalog,setLocalNoteCatalog]=useState<{uid:string;items:any[]|null}>({uid:'',items:null});
  useEffect(()=>{
    if(!open||activeSection!=='activity'||!uid||auth.currentUser?.uid!==uid)return;
    let live=true;
    // Existing account Catalog only: memory/IndexedDB, never remote fallback.
    void readCatalogSnapshotFromLocalCache('musicNote',uid).then(snapshot=>{
      if(live&&auth.currentUser?.uid===uid)setLocalNoteCatalog({uid,items:snapshot?.items??null});
    }).catch(()=>{if(live)setLocalNoteCatalog({uid,items:null});});
    return ()=>{live=false;};
  },[open,activeSection,uid,noteMediaVersion]);
  useEffect(()=>{
    if(!open||!uid||activeSection!=='activity')return;
    return favoritesStore.subscribe(()=>setNoteMediaVersion(v=>v+1));
  },[open,uid,activeSection]);
  const artwork = useMemo(() => {
    const result = new Map<string, { avatar: string[]; cover: string[]; recentIndex: number; audioUrl: string; shareUrl: string; coverUrl: string }>();
    if (!open || !uid || auth.currentUser?.uid !== uid || settingsOpen) return result;
    const profiles = new Map<string, ReturnType<typeof readCachedExplorePublicProfileFirstView684>>();
    const profileFor = (owner: string) => {
      if (!owner) return null;
      if (!profiles.has(owner)) {
        const cached = readCachedExplorePublicProfileFirstView684(owner);
        profiles.set(owner, cached?.profile.uid === owner ? cached : null);
      }
      return profiles.get(owner) || null;
    };
    if(activeSection==='activity')restoreNotificationFeedMetadata(EXPLORE_API_BASE);
    const liveNotes=activeSection==='activity'?favoritesStore.getFavorites():[];
    const scopedNotes=activeSection==='activity'?
      notificationCachedNotes(uid,liveNotes,localNoteCatalog.uid===uid?localNoteCatalog.items:null,largeCacheAwareStorage):
      [];
    const ownNotes=scopedNotes.filter(note=>note?.uid===uid&&!isMusicNoteItemRemoved(note));
    const own = auth.currentUser?.photoURL || '';
    const ownProfile = profileFor(uid);
    for (const row of rows) {
      if (isPreviewSample(row) || !['like','follow','complete'].includes(row.category)) continue;
      const actor = row.category === 'complete' ? uid : row.actorUid || '';
      const actorProfile = profileFor(actor);
      const avatar = [actorProfile?.profile.avatarUrl || '',
        actor === uid ? own : '', actor ? row.actorAvatarUrl || '' : '',
        actor && row.category !== 'complete' ? readNotificationFeedImage(actor) : ''];
      // Creation history is navigation only. No Music Note/media lookup.
      if(row.category==='complete'){
        const recentIndex=findNotificationRecentIndex(recentHistory,row.id);
        result.set(row.id,{avatar,cover:[],recentIndex,audioUrl:'',shareUrl:'',coverUrl:''});
        continue;
      }
      const trackId = row.category === 'like' ? row.song?.id || '' : '';
      const track = trackId ? (ownProfile?.tracks.find(item =>
        String(item.id || item.trackId || '') === trackId &&
        (!item.ownerUid || item.ownerUid === uid)) || readNotificationFeedTrack(uid,trackId)) : undefined;
      const note=track?.sourceType==='music_note' && typeof track.sourceId==='string'
        ? ownNotes.find(item=>String(item.firestoreId||item.id||'')===track.sourceId):
          !track&&trackId?notificationOwnPublishedNote(ownNotes,uid,trackId):null;
      const media=notificationMedia(note||track);
      const cover = [media.coverUrl,row.song?.coverUrl || '',
        typeof track?.coverUrl === 'string' ? track.coverUrl : '',
        trackId ? readNotificationFeedImage(uid, trackId) : ''];
      result.set(row.id, { avatar, cover, recentIndex:-1,
        audioUrl:media.audioUrl||notificationHttps(row.song?.audioUrl),
        shareUrl:media.shareUrl,coverUrl:media.coverUrl||notificationHttps(row.song?.coverUrl) });
    }
    return result;
  }, [open, uid, rows, settingsOpen, recentHistory, noteMediaVersion, localNoteCatalog, activeSection]);

  const {dots,acknowledge,unseenCreationIds}=useNotificationDots017(
    uid,recentHistory,inbox.uid===uid?inbox.items:[],effectivePreferences);
  // Keep creation indicators visible for the entire viewing session. Mark
  // only creation rows actually shown in this panel, once it closes/unmounts.
  const viewedCreations=useRef(new Map<string,InboxNotification>());
  const creationSessionReady=useRef(false);
  useEffect(()=>{
    viewedCreations.current.clear();
    creationSessionReady.current=initialSection==='creation';
    if(!open||!uid)return;
    return ()=>{
      const viewed=[...viewedCreations.current.values()];
      viewedCreations.current.clear();
      if(viewed.length)acknowledgeNotificationTab017(uid,'creation',viewed);
    };
  },[open,uid,initialSection]);
  useEffect(()=>{
    if(!open||!uid||settingsOpen)return;
    // Reopening resets to activity; do not acknowledge a stale creation tab
    // from the previous render before that reset commits.
    if(activeSection==='activity')creationSessionReady.current=true;
    if(activeSection==='creation'&&creationSessionReady.current){
      for(const row of rows)if(row.category==='complete'&&!isPreviewSample(row))
        viewedCreations.current.set(row.id,row);
    }
  },[open,uid,settingsOpen,activeSection,rows]);
  useEffect(()=>{
    if(open&&!settingsOpen&&uid&&activeSection!=='creation')acknowledge(activeSection);
  },[open,settingsOpen,uid,activeSection,allRows]);

  const accountSyncLocked = NOTIFICATION_ACCOUNT_SYNC_ENABLED_003 &&
    (settingsSyncBusy || !accountSettings);
  const commitRemoteSetting = (nextMaster: boolean, nextPrefs: NotificationPreferences) => {
    if (accountSyncLocked || !accountSettings) return;
    const user = auth.currentUser;
    if (!user || user.uid !== uid) return;
    const generation = syncGenerationRef.current;
    setSettingsSyncBusy(true);
    setNotice('');
    // A single in-flight CAS PUT. Never retry an outdated revision, and
    // never claim the local value was saved before the server acknowledges.
    void saveNotificationAccountSettings003(user,
      {master:nextMaster,...nextPrefs},accountSettings.revision)
      .then(result => {
        if(generation !== syncGenerationRef.current || auth.currentUser?.uid !== uid)return;
        const {revision: _revision, master, ...choices} = result.settings;
        const confirmed=choices as NotificationPreferences;
        setAccountSettings(result.settings);
        setMasterEnabled(master);
        setPrefs(confirmed);
        saveNotificationMasterEnabled(uid, master);
        saveNotificationPreferences(uid, confirmed);
        // Refresh only after an actual confirmed user change. This is not
        // a panel-open loop, timer, or cross-account polling.
        if(result.status==='saved'){
          invalidateOwnNotificationInbox004(user);
          setRemoteRefreshKey(value=>value+1);
        }
        if(result.status==='conflict')
          setNotice('다른 기기에서 변경한 알림 설정을 먼저 적용했습니다. 다시 원하는 항목을 선택해 주세요.');
      })
      .catch(() => {
        if(generation===syncGenerationRef.current)
          setNotice('서버에 설정을 저장하지 못했습니다. 현재 선택을 유지하고 다시 시도해 주세요.');
      })
      .finally(() => {
        if(generation === syncGenerationRef.current) setSettingsSyncBusy(false);
      });
  };
  const toggleMaster = () => {
    const nextEnabled = !masterEnabled;
    if(NOTIFICATION_ACCOUNT_SYNC_ENABLED_003){
      commitRemoteSetting(nextEnabled, prefs);
      return;
    }
    setMasterEnabled(nextEnabled);
    saveNotificationMasterEnabled(uid, nextEnabled);
  };
  const updatePreference = (category: NotificationCategory) => {
    if (!masterEnabled || accountSyncLocked) return;
    const next = { ...prefs, [category]: !prefs[category] };
    if(NOTIFICATION_ACCOUNT_SYNC_ENABLED_003){
      commitRemoteSetting(masterEnabled, next);
      return;
    }
    setPrefs(next);
    saveNotificationPreferences(uid, next);
  };
  const closeAndNavigate = (path: string) => {
    onClose();
    navigate(path);
  };
  const openProfile = (row: InboxNotification) => {
    // PREVIEW examples are not real people. Never invent a UID or redirect
    // to a different user's profile to simulate a notification.
    if (visualExample && isPreviewSample(row)) {
      setNotice('예시 사용자에게 연결된 실제 공개 프로필은 없습니다.');
      return;
    }
    const actorUid = String(row.actorUid || '').trim();
    if (actorUid) closeAndNavigate('/explore?profile=' + encodeURIComponent(actorUid));
  };
  const follow = async (row: InboxNotification) => {
    const user = auth.currentUser;
    const targetUid = row.actorUid?.trim();
    if (isPreviewSample(row) || !user || user.uid !== uid || !targetUid || targetUid === uid ||
        followBusy || followed[targetUid]) return;
    const target = readCachedExplorePublicProfileFirstView684(targetUid)?.profile;
    const pending = readPendingExploreFollowIntents380(uid).find(intent => intent.targetUid === targetUid);
    if (pending?.desiredFollowing) return;
    const localFollowing = readExploreFollowMembership379(uid, targetUid);
    if (localFollowing === true && !pending) {
      setFollowed(previous => ({ ...previous, [targetUid]: true }));
      return;
    }
    const targetProfile = pending?.targetProfile ?? {
      uid: targetUid,
      nickname: target?.nickname || row.actorName,
      avatarUrl: target?.avatarUrl || '',
      handle: target?.handle || '',
    };
    setFollowBusy(targetUid);
    setNotice('');
    const reportFailure = () => {
      if (auth.currentUser !== user) return;
      setFollowBusy(null);
      setNotice('팔로우를 처리하지 못했습니다. 프로필에서 다시 시도해 주세요.');
    };
    const showFollowing = (following: boolean) => {
      if (auth.currentUser === user) setFollowed(previous => ({ ...previous, [targetUid]: following }));
    };
    const followerCount = target?.followerCount;
    const followingCount = target?.followingCount;
    // First-view profiles normalize missing counts to zero. A complete local
    // connection list distinguishes a recorded zero from an unknown count.
    const knownCount = (count: number | undefined, direction: 'followers' | 'following'): count is number =>
      typeof count === 'number' && Number.isSafeInteger(count) &&
      (count > 0 || (count === 0 && readExploreProfileConnectionExactCount379(targetUid, direction) === 0));
    // A newer choice for an existing pair must update its queued intent.
    const base = pending ?? (localFollowing !== null && target?.uid === targetUid &&
      knownCount(followerCount, 'followers') && knownCount(followingCount, 'following')
      ? {
          baseFollowing: localFollowing,
          baseTargetFollowerCount: followerCount,
          baseTargetFollowingCount: followingCount,
          baseActorFollowingCount: readExploreFollowingExactCount379(uid),
        }
      : null);
    if (!base) {
      try {
        const result = await setExploreFollow(user, targetUid, true, targetProfile);
        showFollowing(result.isFollowing);
      } catch {
        reportFailure();
      } finally {
        if (auth.currentUser === user) setFollowBusy(null);
      }
      return;
    }
    queueExploreFollowFinalState380({
      viewerUid: uid,
      targetUid,
      desiredFollowing: true,
      baseFollowing: base.baseFollowing,
      baseTargetFollowerCount: base.baseTargetFollowerCount,
      baseTargetFollowingCount: base.baseTargetFollowingCount,
      baseActorFollowingCount: base.baseActorFollowingCount,
      targetProfile,
      commit: (following) => auth.currentUser === user
        ? setExploreFollow(user, targetUid, following, targetProfile)
        : Promise.reject(new Error('NOTIFICATION_FOLLOW_ACCOUNT_CHANGED')),
      onBusy: (busy) => {
        if (!busy && auth.currentUser === user) setFollowBusy(null);
      },
      onSettled: ({ result }) => showFollowing(result.isFollowing),
      onError: reportFailure,
    });
  };
  const playSong = (row: InboxNotification) => {
    if (row.category==='complete'||isPreviewSample(row) || auth.currentUser?.uid !== uid) return;
    const media=artwork.get(row.id);
    const audioUrl=media?.audioUrl||notificationHttps(row.song?.audioUrl);
    const title=row.song?.title||row.text.replace(/ 생성이 완료되었습니다\.$/,'');
    if (audioUrl) {
      playTrack({ id: row.song?.id||row.id, url: audioUrl, audioUrl, title,
        imageUrl: media?.coverUrl||row.song?.coverUrl });
      onClose();
      return;
    }
    // Suno share links use the same explicit new-tab playback path as Music Note.
    if(media?.shareUrl){
      window.open(media.shareUrl,'_blank','noopener,noreferrer');
      onClose();
      return;
    }
    const path = validInternalSharePath(row.song?.sharePath);
    if (path) closeAndNavigate(path);
    else setNotice('이 곡의 재생 주소를 확인할 수 없습니다.');
  };
  const canPlayRow=(row:InboxNotification)=>row.category!=='complete'&&Boolean(artwork.get(row.id)?.audioUrl||
    artwork.get(row.id)?.shareUrl||hasPlayableSong(row));
  const openRecent=(row:InboxNotification)=>{
    if(auth.currentUser?.uid!==uid||findNotificationRecentIndex(recentHistory,row.id)<0)return;
    if(onOpenRecentSong?.(row.id))onClose();
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
    {open && (
    <motion.div key="panel" popup="menu" ref={panelRef} className="soridraw-notification-panel" style={position}
      role="dialog" aria-modal="false" aria-label={settingsOpen ? '알림 설정' : '알림'}
      data-inbox-auth={remoteAuthProof027.uid === uid ? remoteAuthProof027.state : 'idle'}
      data-inbox-count={remoteAuthProof027.uid === uid ? remoteAuthProof027.count : 0}
      data-inbox-http={remoteAuthProof027.uid === uid && remoteAuthProof027.httpCode || undefined}>
      <div className="soridraw-notification-header">
        <div className="soridraw-notification-heading">
          <Bell size={20} aria-hidden="true" />
          <strong>{settingsOpen ? '알림 설정' : '알림'}</strong>
        </div>
        <div className="soridraw-notification-header-actions">
          {settingsOpen ? (
            <button type="button" className="soridraw-notification-header-button"
              onClick={() => setSettingsOpen(false)} aria-label="알림 목록으로 돌아가기">
              <Check size={18} />
            </button>
          ) : (
            <button type="button" className="soridraw-notification-header-button"
              onClick={() => {
                if (NOTIFICATION_ACCOUNT_SYNC_ENABLED_003) setAccountSettings(null);
                setSettingsOpen(true);
              }} aria-label="알림 설정 열기">
              <Settings2 size={19} />
            </button>
          )}
          <button type="button" className="soridraw-notification-header-button"
            ref={closeButtonRef} onClick={() => { onClose(); anchorRef.current?.focus(); }} aria-label="알림 닫기"><X size={20} /></button>
        </div>
      </div>

      {settingsOpen ? (
        <div className="soridraw-notification-settings">
          <label className="soridraw-notification-setting-master">
            <span className="soridraw-notification-category-icon" aria-hidden="true">
              <Bell size={18} />
            </span>
            <span className="soridraw-notification-setting-copy">
              <strong>전체 알림</strong>
              <small>{masterEnabled ? '새 알림의 핑크 점이 표시됩니다' :
                '핑크 점만 숨깁니다 · 알림 내용은 유지됩니다'}</small>
            </span>
            <NotificationSwitch checked={masterEnabled} onChange={toggleMaster}
              disabled={accountSyncLocked} label="전체 알림" />
          </label>
          <div className="soridraw-notification-settings-divider" aria-hidden="true" />
          {TYPES.map((item) => (
            <label key={item.key}
              className={`soridraw-notification-setting-row${masterEnabled && !accountSyncLocked ? '' : ' is-disabled'}`}
              aria-disabled={!masterEnabled || accountSyncLocked}>
              <span className="soridraw-notification-category-icon" data-type={item.key}>
                {iconFor(item.key)}
              </span>
              <span className="soridraw-notification-setting-copy">
                <strong>{item.label}</strong>
                <small>{item.detail}</small>
              </span>
              <NotificationSwitch checked={prefs[item.key]} disabled={!masterEnabled || accountSyncLocked}
                onChange={() => updatePreference(item.key)} label={item.label} />
            </label>
          ))}

        </div>
      ) : (
        <>
        <div className="soridraw-notification-tabs" role="group" aria-label="알림 카테고리">
          {([
            ['activity','활동·소식'],
            ['creation','생성 기록'],
            ['announcement','공지'],
          ] as const).map(([section,label])=>(
            <button key={section} type="button"
              className={`soridraw-notification-tab${activeSection===section?' is-active':''}`}
              aria-pressed={activeSection===section}
              disabled={!NOTIFICATION_INBOX_ENABLED_004 && !visualExample && section!=='creation'}
              onClick={()=>setActiveSection(section)}>
              {label}
              {dots[section] && <span className="soridraw-notification-pink-dot" aria-label="새 알림" />}
            </button>
          ))}
        </div>
        <div className="soridraw-notification-list"
          aria-label={activeSection==='activity'?'활동·소식 알림':
            activeSection==='creation'?'생성 기록 알림':'공지 알림'}>
          {rows.length ? rows.map((row) => (
            <div className={`soridraw-notification-row${row.category==='complete'&&(artwork.get(row.id)?.recentIndex??-1)<0?' is-archived-creation':''}`} key={row.id}>
              {row.category === 'announcement' || row.category === 'message' ? (
                <span className="soridraw-notification-avatar-icon" data-type={row.category} aria-hidden="true">
                  {iconFor(row.category)}
                </span>
              ) : (
                <button className="soridraw-notification-avatar" type="button"
                  aria-label={row.actorName + ' 프로필'} onClick={() => openProfile(row)}
                  disabled={(visualExample && isPreviewSample(row)) || !row.actorUid}>
                  <CachedNotificationImage uid={uid} urls={artwork.get(row.id)?.avatar || EMPTY_ARTWORK_URLS}
                    fallback={<span>{row.actorName.slice(0, 1)}</span>} />
                </button>
              )}
              <div className="soridraw-notification-content">
                <span>
                  {row.category === 'like' || row.category === 'follow' ? (
                    <>
                      <button type="button" className="soridraw-notification-actor-link"
                        disabled={!(visualExample && isPreviewSample(row)) && !row.actorUid}
                        aria-label={row.actorName + ' 공개 프로필 열기'}
                        onClick={() => openProfile(row)}>
                        {row.actorName}{' 님이'}
                      </button>
                      {' '}{row.text}
                    </>
                  ) : row.category==='complete'&&onOpenRecentSong&&(artwork.get(row.id)?.recentIndex??-1)>=0 ? (
                    <>
                      <button type="button" className="soridraw-notification-recent-link"
                        onClick={()=>openRecent(row)}>{row.text.replace(/ 생성이 완료되었습니다\.$/,'')}</button>
                      {row.text.endsWith(' 생성이 완료되었습니다.')?' 생성이 완료되었습니다.':''}
                    </>
                  ) : row.category==='complete' ? (
                    <>
                      <span className="soridraw-notification-creation-title">{row.text.replace(/ 생성이 완료되었습니다\.$/,'')}</span>
                      {row.text.endsWith(' 생성이 완료되었습니다.')?' 생성이 완료되었습니다.':''}
                    </>
                  ) : row.text}
                </span>
                {row.category!=='complete'&&row.song && <small className="soridraw-notification-song-title">{row.song.title}</small>}
                <small>{timeLabel(displayElapsedMs(row))}</small>
              </div>
              {row.category === 'announcement' || row.category === 'message' ? (
                <button type="button" className="soridraw-notification-detail-open"
                  aria-label={row.category === 'announcement' ? '공지사항 자세히 보기' : '개인 메시지 자세히 보기'}
                  onClick={() => setSelectedMessage(row)}>
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              ) : row.category === 'follow' ? (
                <button type="button" className="soridraw-notification-follow"
                  disabled={isPreviewSample(row) || !row.actorUid || row.actorUid === uid || followed[row.actorUid] || Boolean(followBusy)}
                  onClick={() => void follow(row)}>
                  {row.actorUid && followed[row.actorUid] ? '팔로잉' : '팔로우'}
                </button>
              ) : row.category==='complete' ? (
                <span className="soridraw-notification-end-icon" data-type={row.category}
                  data-recent={(artwork.get(row.id)?.recentIndex??-1)>=0} aria-hidden="true">
                  {iconFor(row.category)}
                  {unseenCreationIds.has(row.id)&&<span className="soridraw-notification-pink-dot soridraw-notification-creation-dot" />}
                </span>
              ) : (row.song||artwork.get(row.id)?.coverUrl||canPlayRow(row)) ? (
                <button type="button" className="soridraw-notification-cover" onClick={() => playSong(row)}
                  disabled={isPreviewSample(row) || !canPlayRow(row)} aria-label={(row.song?.title||row.text) + ' 재생'}>
                  <CachedNotificationImage uid={uid} urls={artwork.get(row.id)?.cover || EMPTY_ARTWORK_URLS}
                    fallback={<Music2 size={22} aria-hidden="true" />} />
                  {canPlayRow(row)&&<span className="soridraw-notification-play">▶</span>}
                </button>
              ) : <span className="soridraw-notification-end-icon" data-type={row.category} aria-hidden="true">{iconFor(row.category)}</span>}
            </div>
          )) : (
            <p className="soridraw-notification-empty">
              {remoteLoading && !cachedInbox ? '알림을 불러오는 중입니다.' :
                activeSection === 'creation' ? '아직 표시할 생성 알림이 없습니다.' : '아직 표시할 알림이 없습니다.'}
            </p>
          )}
        </div>
        </>
      )}
      {notice && <div role="status" className="soridraw-notification-error">{notice}</div>}
    </motion.div>
    )}
    {open && selectedMessage && (selectedMessage.category === 'announcement' || selectedMessage.category === 'message') && (
      <motion.div key="detail" popup="backdropFast" className="soridraw-notification-detail-backdrop"
        onMouseDown={(event) => {
          // Do not let the panel's outside-click listener close the inbox too.
          event.stopPropagation();
          if (event.target === event.currentTarget) setSelectedMessage(null);
        }}>
        <motion.div popup="noteDialog" className="soridraw-notification-detail-modal" role="dialog" aria-modal="true"
          aria-label={selectedMessage.category === 'announcement' ? '공지사항 내용' : '개인 메시지 내용'}>
          <div className="soridraw-notification-detail-header">
            <span className="soridraw-notification-detail-type" data-type={selectedMessage.category}>
              {iconFor(selectedMessage.category)}
              {selectedMessage.category === 'announcement' ? '공지사항' : '개인 메시지'}
              {visualExample && isPreviewSample(selectedMessage) && <small className="soridraw-notification-preview-tag">예시</small>}
            </span>
            <button type="button" ref={detailCloseRef} className="soridraw-notification-detail-close"
              aria-label="메시지 닫기" onClick={() => setSelectedMessage(null)}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <div className="soridraw-notification-detail-content">
            <h2>{selectedMessage.text}</h2>
            <div className="soridraw-notification-detail-body">
              {selectedMessage.body?.trim() || selectedMessage.text}
            </div>
          </div>
          <div className="soridraw-notification-detail-footer">
            <button type="button" className="soridraw-notification-detail-confirm"
              onClick={() => setSelectedMessage(null)}>확인</button>
          </div>
        </motion.div>
      </motion.div>
    )}
    </AnimatePresence>,
    document.body,
  );
}
