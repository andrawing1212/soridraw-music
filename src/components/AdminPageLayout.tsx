import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Crown, Home, Key, LifeBuoy, SlidersHorizontal, Users } from 'lucide-react';

import { useLocation, useNavigate } from 'react-router-dom';
import { auth } from '../firebase';
import { SUPPORT_INQUIRY_ENABLED } from '../constants/supportInquiry';
import { FULL_ADMIN_PERMISSIONS, SUNO_API_ADMIN_UI_VISIBLE, normalizeAdminPermissions, normalizeStaffRole } from '../constants/adminPermissions';
import type { AdminPermissionKey, AdminPermissions, StaffRole } from '../types';
import { cn } from '../lib/utils';
import { USER_PROFILE_CACHE_EVENT, isUserProfileCacheStorageKey, readUserProfileCache } from '../lib/userProfileCache';

const SORIDRAW_929_SINGLE_USER_PROFILE_SOURCE = true;

type AdminPageLayoutProps = { title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; stackActionsOnMobile?: boolean; keepTitleOnOneLine?: boolean };
type AdminLink = { path: string; label: string; permission?: AdminPermissionKey; masterOnly?: boolean };
type AdminTab = { label: string; icon: React.ElementType; links: AdminLink[] };

// 상단 탭(#1604). 업데이트 관리와 운영·성능 설정은 앱 설정의 하위 메뉴다. 링크마다 기존 라우트 권한을 그대로 쓰고, 볼 수 있는 링크가 없으면 탭도 숨긴다.
const ADMIN_TABS: AdminTab[] = [
  { label: '마스터 권한', icon: Crown, links: [{ path: '/admin/master', label: '마스터 권한', masterOnly: true }] },
  { label: '회원 관리', icon: Users, links: [{ path: '/admin/users', label: '회원 관리', permission: 'userManagement' }] },
  ...(SUNO_API_ADMIN_UI_VISIBLE ? [{ label: 'Suno API', icon: Key, links: [{ path: '/admin/suno-api', label: 'Suno API', permission: 'sunoApiManagement' as const }] }] : []),
  {
    label: '앱 설정',
    icon: SlidersHorizontal,
    links: [
      { path: '/admin/app-settings', label: '기본 설정', permission: 'appSettings' },
      { path: '/admin/updates', label: '업데이트 관리', permission: 'appSettings' },
      { path: '/admin/operations', label: '운영·성능 설정', permission: 'appSettings' },
    ],
  },
  {
    label: '고객지원',
    icon: LifeBuoy,
    links: [
      { path: '/admin/support', label: 'FAQ·공지', permission: 'appSettings' },
      ...(SUPPORT_INQUIRY_ENABLED ? [{ path: '/admin/inquiries', label: '1:1 문의', permission: 'userManagement' as const }] : []),
    ],
  },
  {
    label: 'Gemini 관리',
    icon: Activity,
    links: [
      { path: '/admin/gemini-audit', label: '호출 기록', permission: 'geminiAudit' },
      { path: '/admin/gemini-diagnostics', label: '곡 생성 진단', permission: 'appSettings' },
    ],
  },
];

const readCachedAdminLayoutHint = (): { staffRole: StaffRole; permissions: AdminPermissions } => {
  try {
    const uid = auth.currentUser?.uid;
    if (!uid) return { staffRole: null, permissions: normalizeAdminPermissions(null) };
    const raw = window.localStorage.getItem('soridraw_cached_user_role_v1');
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed?.uid === uid && parsed?.role === 'admin') {
      // Navigation-only fallback. Route authorization is still enforced by App's
      // live/current-user admin gate; this cannot grant access to an admin route.
      return { staffRole: 'admin', permissions: { ...FULL_ADMIN_PERMISSIONS } };
    }
  } catch {
    // Storage is optional; the live Firestore snapshot remains the normal source.
  }
  return { staffRole: null, permissions: normalizeAdminPermissions(null) };
};

export default function AdminPageLayout({ title, description, actions, children, stackActionsOnMobile = false, keepTitleOnOneLine = false }: AdminPageLayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const cachedAdminHint = readCachedAdminLayoutHint();
  const [staffRole, setStaffRole] = useState<StaffRole>(cachedAdminHint.staffRole);
  const [permissions, setPermissions] = useState<AdminPermissions>(cachedAdminHint.permissions);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;

    const applyCachedProfile = () => {
      const profile = readUserProfileCache(uid);
      if (!profile) return;
      setStaffRole(normalizeStaffRole(profile));
      setPermissions(normalizeAdminPermissions(profile));
    };

    applyCachedProfile();

    const handleProfileCache = (event: Event) => {
      const detail = (event as CustomEvent<{ uid?: string }>).detail;
      if (!detail || detail.uid !== uid) return;
      applyCachedProfile();
    };
    const handleStorage = (event: StorageEvent) => {
      if (isUserProfileCacheStorageKey(event.key, uid)) applyCachedProfile();
    };

    window.addEventListener(USER_PROFILE_CACHE_EVENT, handleProfileCache as EventListener);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(USER_PROFILE_CACHE_EVENT, handleProfileCache as EventListener);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const visibleTabs = useMemo(() => ADMIN_TABS.map((tab) => ({
    ...tab,
    links: tab.links.filter((link) => {
      if (link.masterOnly) return staffRole === 'master';
      if (staffRole === 'master') return true;
      return Boolean(link.permission && permissions[link.permission]);
    }),
  })).filter((tab) => tab.links.length > 0), [permissions, staffRole]);
  const subLinks = visibleTabs.find((tab) => tab.links.some((link) => link.path === location.pathname))?.links ?? [];

  return (
    <div data-soridraw-account-page="" className="min-h-screen bg-[var(--bg-primary)] px-4 md:px-6 pt-24 pb-16">
      <div className="max-w-7xl mx-auto space-y-5">
        <nav aria-label="관리자 메뉴" data-testid="admin-tabs" className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = tab.links.some((link) => link.path === location.pathname);
            return <button key={tab.label} type="button" aria-current={active ? 'page' : undefined} onClick={() => { if (!active) navigate(tab.links[0].path); }} className={cn('inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap px-1.5 py-2.5 sm:px-3.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all', active ? 'bg-brand-orange text-white shadow-[0_8px_18px_rgba(249,115,22,0.18)]' : 'bg-btn-bg text-[var(--text-secondary)] hover:bg-btn-hover hover:text-[var(--text-primary)] shadow-btn')}><Icon className="w-3.5 h-3.5 shrink-0" />{tab.label}</button>;
          })}
        </nav>
        {subLinks.length > 1 && (
          <nav aria-label="관리자 하위 메뉴" data-testid="admin-subtabs" className="flex flex-wrap gap-1 rounded-2xl bg-black/20 p-1 sm:w-fit">
            {subLinks.map((link) => {
              const active = link.path === location.pathname;
              return <button key={link.path} type="button" aria-current={active ? 'page' : undefined} onClick={() => navigate(link.path)} className={cn('flex-1 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-black transition-all sm:flex-none', active ? 'bg-white/[0.12] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]')}>{link.label}</button>;
            })}
          </nav>
        )}
        <div className={cn('flex gap-4', stackActionsOnMobile ? 'flex-col md:flex-row md:items-start md:justify-between' : 'items-start justify-between')}>
          <div className="flex min-w-0 items-start gap-3 md:gap-4">
            <button onClick={() => navigate('/')} className="w-12 h-12 md:w-13 md:h-13 rounded-2xl bg-btn-bg border border-btn-border text-[var(--text-secondary)] hover:text-brand-orange hover:bg-btn-hover transition-all flex items-center justify-center shadow-btn shrink-0" aria-label="홈으로 이동"><Home className="w-5 h-5" /></button>
            <div className="min-w-0 pt-0.5"><h1 className={cn('text-2xl md:text-4xl font-black text-[var(--text-primary)] tracking-tight break-keep', keepTitleOnOneLine && 'whitespace-nowrap')}>{title}</h1>{description && <p className="mt-1 text-sm md:text-base text-[var(--text-secondary)] break-keep">{description}</p>}</div>
          </div>
          {actions && <div className={cn('shrink-0', stackActionsOnMobile && 'w-full md:w-auto')}>{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}
