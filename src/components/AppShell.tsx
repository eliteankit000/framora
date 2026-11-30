import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Icon } from './Icons';
import { Logo } from './logo';
import { Avatar, Badge, ButtonLink, Dropdown, EmptyState, IconButton, Input, Modal, Skeleton, cx, useDialogA11y } from './ui';
import { useAuth } from '../lib/auth';
import { useApi } from '../lib/hooks';
import { workspaceApi, createModeApi, editModeApi, type SearchResult } from '../lib/api';
import { timeAgo } from '../lib/format';

type RecentProject = { id: string; name: string; updated_at: string };

/** Primary navigation destinations */
const PRIMARY_NAV = [
  { to: '/legacy-ui',                 label: 'New Chat',  icon: 'sparkles', end: true },
  { to: '/app/studios/projects',      label: 'Projects',  icon: 'folder',   end: false },
  { to: '/app/studios/templates',     label: 'Templates', icon: 'image',    end: false },
] as const;

/** Studios navigation destinations */
const STUDIOS_NAV = [
  { to: '/app/studios/script',     label: 'Script Studio',    icon: 'pen'    },
  { to: '/app/studios/dna',        label: 'DNA Analyzer',     icon: 'dna'    },
  { to: '/app/studios/references', label: 'Reverse Engineering', icon: 'layers' },
  { to: '/app/studios/create',     label: 'Create Studio',    icon: 'sparkles' },
  { to: '/app/studios/edit',       label: 'Edit Studio',      icon: 'edit'   },
  { to: '/app/studios/video',      label: 'Video Studio',     icon: 'video'  },
  { to: '/app/studios/library',    label: 'Library',          icon: 'film'   },
] as const;

const PROJECT_SCOPED_STUDIOS = new Set([
  '/app/studios/script',
  '/app/studios/references',
  '/app/studios/video',
]);

type NavDestination = { to: string; label: string; icon: string; end?: boolean };

/* ─── Accessible Hover Tooltip (Active only in collapsed rail) ────────────── */
function NavTooltip({
  label,
  collapsed,
  children,
}: {
  label: string;
  collapsed: boolean;
  children: React.ReactNode;
}) {
  const [show, setShow] = useState(false);
  if (!collapsed) return <>{children}</>;

  return (
    <div
      className="relative flex justify-center"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
    >
      {children}
      {show && (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-[250] -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2.5 py-1 text-[11.5px] font-medium text-white shadow-md animate-fadeIn"
        >
          {label}
          <span className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-ink" />
        </div>
      )}
    </div>
  );
}

export default function AppShell() {
  const { user, signOut } = useAuth();
  const [createModeAuthorized, setCreateModeAuthorized] = useState(false);
  const [editModeAuthorized, setEditModeAuthorized] = useState(false);

  useEffect(() => {
    let active = true;
    createModeApi.getCapabilities().then((caps) => {
      if (active) setCreateModeAuthorized(Boolean(caps?.authorized));
    }).catch(() => {
      if (active) setCreateModeAuthorized(false);
    });
    editModeApi.getCapabilities().then((caps) => {
      if (active) setEditModeAuthorized(Boolean(caps?.authorized));
    }).catch(() => {
      if (active) setEditModeAuthorized(false);
    });
    return () => { active = false; };
  }, [user?.id]);

  const visibleStudiosNav = STUDIOS_NAV.filter((item) => {
    if (item.to === '/app/studios/create') return createModeAuthorized;
    if (item.to === '/app/studios/edit') return editModeAuthorized;
    return true;
  });
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('framora.nav') === 'collapsed');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedProjects, setExpandedProjects] = useState<string[]>([]);
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  const location = useLocation();
  const { projectId: routeProjectId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const recent = useApi<{ projects: RecentProject[] }>('/api/projects');

  /* Persist collapsed preference */
  useEffect(() => {
    localStorage.setItem('framora.nav', collapsed ? 'collapsed' : 'open');
  }, [collapsed]);

  const lastRecentSyncRef = useRef(0);

  /* Close mobile drawer and refresh project state on navigation */
  useEffect(() => {
    setMobileOpen(false);
    const nowMs = Date.now();
    // Skip redundant initial-mount / StrictMode duplicate reloads within 300ms.
    if (lastRecentSyncRef.current === 0 || nowMs - lastRecentSyncRef.current < 300) {
      lastRecentSyncRef.current = nowMs;
      return;
    }
    const targetProject = params.get('project') ?? routeProjectId ?? '';
    const missingProject = Boolean(targetProject && recent.data?.projects && !recent.data.projects.some(p => p.id === targetProject));
    const onProjectsList = location.pathname === '/app/studios/projects';
    if (!missingProject && !onProjectsList && nowMs - lastRecentSyncRef.current < 5000) {
      return;
    }
    lastRecentSyncRef.current = nowMs;
    void recent.reload(true);
  }, [location.pathname, location.search]);

  /* Desktop breakpoint listener */
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const handler = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) setMobileOpen(false);
    };
    handler();
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  /* Global Keyboard Shortcuts (Ctrl+B / Cmd+B sidebar, Ctrl+K / Cmd+K search) */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !e.shiftKey && !e.altKey) {
        const target = e.target as HTMLElement;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        e.preventDefault();
        setCollapsed(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const isChat = location.pathname === '/app' || location.pathname === '/legacy-ui';
  const activeProjectId = params.get('project') ?? routeProjectId ?? '';
  const drawerRef = useRef<HTMLElement>(null);
  const mainPaneRef = useRef<HTMLDivElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchInputId = useId();
  useDialogA11y(mobileOpen, () => setMobileOpen(false), drawerRef, mainPaneRef);

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
      setSearchError(null);
      setSearching(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await workspaceApi.search(trimmed);
        setSearchResults(res);
      } catch (err: any) {
        setSearchError(err?.message ?? 'Search failed');
      } finally {
        setSearching(false);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchOpen, searchQuery]);
  const activeProject = recent.data?.projects.find(p => p.id === activeProjectId);
  const projectList = recent.data?.projects ?? [];
  const withActiveProject = (to: string) =>
    activeProjectId && PROJECT_SCOPED_STUDIOS.has(to)
      ? `${to}?project=${encodeURIComponent(activeProjectId)}`
      : to;

  /* Auto-expand sidebar group for active project */
  useEffect(() => {
    if (activeProjectId && !expandedProjects.includes(activeProjectId)) {
      setExpandedProjects(c => [...c, activeProjectId]);
    }
  }, [activeProjectId]);

  const toggleProject = (id: string) =>
    setExpandedProjects(c => c.includes(id) ? c.filter(x => x !== id) : [...c, id]);

  const accountItems = [
    ...(user?.role === 'admin'
      ? [{ label: 'Admin console', icon: <Icon.shield size={14} />, onClick: () => navigate('/app/studios/admin') }]
      : []),
    { label: 'Account settings', icon: <Icon.settings size={14} />, onClick: () => navigate('/app/studios/settings') },
    { label: 'Sign out', icon: <Icon.logout size={14} />, onClick: async () => { await signOut(); navigate('/'); } },
  ];

  /* ─── Unified NavItem component (transitions icon & label cleanly) ──────── */
  function NavItem({
    item,
    isActive,
    isCollapsed,
    onClick,
  }: {
    item: NavDestination;
    isActive: boolean;
    isCollapsed: boolean;
    onClick?: () => void;
  }) {
    const Ico = Icon[item.icon as keyof typeof Icon];
    return (
      <NavTooltip label={item.label} collapsed={isCollapsed}>
        <NavLink
          to={item.to}
          end={item.end ?? false}
          onClick={onClick}
          aria-current={isActive ? 'page' : undefined}
          aria-label={isCollapsed ? item.label : undefined}
          className={cx(
            'group relative flex h-9 items-center rounded-lg transition-colors duration-150',
            isCollapsed ? 'w-10 justify-center px-0 mx-auto' : 'w-full gap-2.5 px-2.5',
            isActive
              ? 'bg-subtle font-medium text-ink'
              : 'text-muted hover:bg-hover hover:text-ink',
          )}
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center">
            <Ico size={16} />
          </span>

          <span
            className={cx(
              'sidebar-label',
              isCollapsed ? 'sidebar-label-collapsed' : 'sidebar-label-expanded text-[13px] font-medium',
            )}
          >
            {item.label}
          </span>

          {isCollapsed && isActive && (
            <span
              className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r-full bg-accent rail-indicator"
              aria-hidden="true"
            />
          )}
        </NavLink>
      </NavTooltip>
    );
  }

  /* ─── Single canonical sidebar rendering ────────────────────────────────── */
  function Sidebar({ mobile = false }: { mobile?: boolean }) {
    const isCol = !mobile && collapsed;
    const onNav = mobile ? () => setMobileOpen(false) : undefined;

    return (
      <div className="flex h-full min-h-0 flex-col bg-sidebar select-none">

        {/* ── 1. Top Section (ChatGPT Desktop header) ───────────────────────── */}
        <div
          className={cx(
            'shrink-0 border-b border-line/60 overflow-hidden transition-[height,padding] duration-250 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
            isCol
              ? 'h-[92px] flex flex-col items-center justify-center gap-1.5 px-2 py-2'
              : 'h-[52px] flex flex-row items-center justify-between px-3',
          )}
        >
          {/* Brand Logo */}
          <Link
            to="/legacy-ui"
            onClick={onNav}
            aria-label="FRAMORA home"
            title="FRAMORA"
            className={cx(
              'flex shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-hover',
              isCol ? 'h-8 w-8' : 'min-w-0 overflow-hidden py-1 px-1',
            )}
          >
            <Logo size={22} showWord={!isCol} />
          </Link>

          {/* Action icons */}
          {!isCol && (
            <div className="flex shrink-0 items-center gap-0.5">
              <IconButton
                label="Search projects & chats"
                onClick={() => { onNav?.(); setSearchOpen(true); }}
                className="h-8 w-8 text-muted hover:text-ink"
              >
                <Icon.search size={15} />
              </IconButton>
              <IconButton
                label={mobile ? 'Close navigation' : 'Close sidebar (Ctrl+B)'}
                aria-expanded={mobile ? undefined : true}
                onClick={() => mobile ? setMobileOpen(false) : setCollapsed(true)}
                className="h-8 w-8 text-muted hover:text-ink"
              >
                {mobile ? <Icon.x size={15} /> : <Icon.sidebar size={16} />}
              </IconButton>
            </div>
          )}

          {isCol && (
            <NavTooltip label="Open sidebar (Ctrl+B)" collapsed={isCol}>
              <button
                type="button"
                aria-label="Expand navigation"
                aria-expanded="false"
                onClick={() => setCollapsed(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                <Icon.sidebar size={16} />
              </button>
            </NavTooltip>
          )}
        </div>

        {/* ── 2. Primary Navigation ─────────────────────────────────────────── */}
        <nav
          aria-label="Primary navigation"
          className={cx('flex shrink-0 flex-col gap-0.5 pt-2.5 pb-1', isCol ? 'px-2' : 'px-2.5')}
        >
          {PRIMARY_NAV.map(item => {
            const isActive =
              location.pathname === item.to ||
              (item.to !== '/legacy-ui' && location.pathname.startsWith(`${item.to}/`)) ||
              (item.to === '/legacy-ui' && location.pathname === '/app');
            return (
              <NavItem
                key={item.to}
                item={item}
                isActive={isActive}
                isCollapsed={isCol}
                onClick={onNav}
              />
            );
          })}
        </nav>

        {/* Divider in collapsed mode */}
        {isCol && <div className="mx-auto my-1.5 h-px w-8 bg-line/60 shrink-0" />}

        {/* ── 3. Middle Scroll Area ─────────────────────────────────────────── */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4 scroll-thin">

          {/* Expanded Projects section */}
          <div className={cx('sidebar-section', isCol ? 'sidebar-section-collapsed' : 'mt-4 px-2.5')}>
            <div className="mb-1 flex h-7 items-center justify-between px-2">
              <h2 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Projects</h2>
              <Link
                to="/app/studios/projects"
                onClick={onNav}
                className="rounded px-1 text-[10.5px] text-muted transition-colors hover:text-ink"
                aria-label="View all projects"
              >
                View all
              </Link>
            </div>

            {recent.loading ? (
              <div className="space-y-1 py-1">
                {[72, 56, 64].map(w => (
                  <div key={w} className="flex h-8 items-center gap-2 rounded-lg px-2" aria-hidden="true">
                    <Skeleton className="h-3.5 w-3.5 rounded" />
                    <Skeleton className="h-3 rounded" />
                  </div>
                ))}
              </div>
            ) : recent.error ? (
              <p className="px-2 py-1.5 text-[11px] leading-4 text-muted">Projects unavailable.</p>
            ) : projectList.length ? (
              <div className="space-y-0.5">
                {projectList.slice(0, 10).map(project => {
                  const expanded = expandedProjects.includes(project.id);
                  const selected = activeProjectId === project.id;
                  const chatSelected = selected && isChat;
                  const workspaceSelected = location.pathname === `/app/studios/projects/${project.id}`;
                  return (
                    <div key={project.id}>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={`proj-${project.id}`}
                        onClick={() => toggleProject(project.id)}
                        title={project.name}
                        className={cx(
                          'flex min-h-[32px] w-full items-center gap-2 rounded-lg px-2 text-left text-[12.5px] transition-colors',
                          selected ? 'bg-subtle text-ink' : 'text-muted hover:bg-hover hover:text-ink',
                        )}
                      >
                        <Icon.chevronRight
                          size={11}
                          className={cx(
                            'shrink-0 text-muted transition-transform duration-150 motion-reduce:transition-none',
                            expanded && 'rotate-90',
                          )}
                        />
                        <Icon.folder size={13} className="shrink-0" />
                        <span className="flex-1 truncate">{project.name}</span>
                      </button>

                      {expanded && (
                        <div id={`proj-${project.id}`} className="ml-4 border-l border-line/70 pl-2 py-0.5 space-y-0.5">
                          <Link
                            to={`/legacy-ui?project=${encodeURIComponent(project.id)}`}
                            onClick={onNav}
                            aria-current={chatSelected ? 'page' : undefined}
                            className={cx(
                              'flex min-h-[30px] items-center gap-2 rounded-md px-2 text-[11.5px] transition-colors',
                              chatSelected ? 'font-medium text-accent' : 'text-muted hover:bg-hover hover:text-ink',
                            )}
                          >
                            <Icon.sparkles size={11} className="shrink-0" />
                            <span className="truncate">Conversation</span>
                          </Link>
                          <Link
                            to={`/app/studios/projects/${project.id}`}
                            onClick={onNav}
                            aria-current={workspaceSelected ? 'page' : undefined}
                            className={cx(
                              'flex min-h-[30px] items-center gap-2 rounded-md px-2 text-[11.5px] transition-colors',
                              workspaceSelected ? 'font-medium text-accent' : 'text-muted hover:bg-hover hover:text-ink',
                            )}
                          >
                            <Icon.layers size={11} className="shrink-0" />
                            <span className="truncate">Workspace</span>
                          </Link>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="px-2 py-1.5 text-[11px] leading-4 text-muted">Create a project to get started.</p>
            )}
          </div>

          {/* Expanded Recents section */}
          {!isCol && projectList.length > 0 && (
            <div className="sidebar-section mt-4 px-2.5">
              <div className="mb-1 px-2">
                <h2 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Recents</h2>
              </div>
              <div className="space-y-0.5">
                {projectList.slice(0, 8).map(project => {
                  const selected = activeProjectId === project.id && isChat;
                  return (
                    <Link
                      key={project.id}
                      to={`/legacy-ui?project=${encodeURIComponent(project.id)}`}
                      onClick={onNav}
                      aria-current={selected ? 'page' : undefined}
                      title={project.name}
                      className={cx(
                        'flex min-h-[32px] items-center gap-2.5 rounded-lg px-2.5 text-[12px] transition-colors',
                        selected ? 'bg-subtle font-medium text-ink' : 'text-muted hover:bg-hover hover:text-ink',
                      )}
                    >
                      <span
                        className={cx('h-1.5 w-1.5 shrink-0 rounded-full', selected ? 'bg-accent' : 'bg-line-strong')}
                        aria-hidden="true"
                      />
                      <span className="truncate">{project.name}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* Collapsed Studios Icon Stack */}
          {isCol && (
            <nav aria-label="Studios" className="flex flex-col gap-0.5 px-2">
              {visibleStudiosNav.map(item => {
                const isActive = location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
                return (
                  <NavItem
                    key={item.to}
                    item={{ ...item, to: withActiveProject(item.to) }}
                    isActive={isActive}
                    isCollapsed={isCol}
                    onClick={onNav}
                  />
                );
              })}
            </nav>
          )}

          {/* Expanded Studios Section */}
          {!isCol && (
            <div className="sidebar-section mt-4 px-2.5">
              <div className="mb-1 px-2">
                <h2 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Studios</h2>
              </div>
              <nav aria-label="Studios" className="space-y-0.5">
                {visibleStudiosNav.map(item => {
                  const isActive = location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
                  return (
                    <NavItem
                      key={item.to}
                      item={{ ...item, to: withActiveProject(item.to) }}
                      isActive={isActive}
                      isCollapsed={isCol}
                      onClick={onNav}
                    />
                  );
                })}
              </nav>
            </div>
          )}
        </div>

        {/* ── 4. Bottom Profile Section (ChatGPT Desktop style) ─────────────── */}
        <div
          className={cx(
            'shrink-0 border-t border-line/60 bg-sidebar',
            isCol ? 'px-2 py-2.5 flex justify-center' : 'px-3 py-2.5',
          )}
        >
          <div className={cx('flex items-center', isCol ? 'justify-center' : 'justify-between gap-2.5')}>
            <Dropdown
              align="left"
              side="top"
              trigger={(
                <button
                  type="button"
                  className={cx(
                    'group flex items-center rounded-lg transition-colors hover:bg-hover text-left',
                    isCol ? 'h-9 w-9 justify-center' : 'w-full gap-2.5 px-1 py-1',
                  )}
                  aria-label="Open account menu"
                  title={user?.displayName ?? 'Account'}
                >
                  <NavTooltip
                    label={`${user?.displayName ?? 'Account'} (${user?.email ?? ''})`}
                    collapsed={isCol}
                  >
                    <Avatar
                      name={user?.displayName ?? 'F'}
                      color={user?.avatarColor}
                      size={isCol ? 32 : 30}
                    />
                  </NavTooltip>

                  <span
                    className={cx(
                      'sidebar-label min-w-0 flex-1',
                      isCol ? 'sidebar-label-collapsed' : 'sidebar-label-expanded',
                    )}
                  >
                    <p className="truncate text-[12.5px] font-medium leading-tight text-ink">
                      {user?.displayName ?? 'Account'}
                    </p>
                    <p className="truncate text-[11px] leading-tight text-muted">
                      {user?.email ?? ''}
                    </p>
                  </span>

                  {!isCol && (
                    <Icon.more size={14} className="shrink-0 text-muted group-hover:text-ink mr-1" />
                  )}
                </button>
              )}
              items={accountItems}
            />
          </div>
        </div>
      </div>
    );
  }

  /* ─── Page title lookup ──────────────────────────────────────────────────── */
  const pageTitle =
    location.pathname.includes('/admin') ? 'Admin Console'
    : location.pathname.includes('/settings') ? 'Settings'
    : location.pathname.includes('/dashboard') ? 'Dashboard'
    : location.pathname.includes('/projects') ? 'Projects'
    : location.pathname.includes('/templates') ? 'Templates'
    : location.pathname.includes('/script') ? 'Script Studio'
    : location.pathname.includes('/dna') ? 'DNA Analyzer'
    : location.pathname.includes('/references') ? 'Reference Studio'
    : location.pathname.includes('/create') ? 'Create Studio'
    : location.pathname.includes('/video') ? 'Video Studio'
    : location.pathname.includes('/library') ? 'Library'
    : location.pathname.includes('/queue') ? 'Render Queue'
    : 'FRAMORA';

  const mobileMenuButton = (
    <button
      type="button"
      aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
      aria-expanded={mobileOpen}
      onClick={() => setMobileOpen(v => !v)}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-muted shadow-xs transition-colors hover:bg-hover hover:text-ink lg:hidden"
    >
      <Icon.menu size={16} />
    </button>
  );

  /* ─── Render ─────────────────────────────────────────────────────────────── */
  return (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-bg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-md focus:border focus:border-accent focus:bg-surface focus:px-3 focus:py-2 focus:text-[13px] focus:font-medium focus:text-ink focus:shadow-md"
      >
        Skip to main content
      </a>

      {/* ── Desktop: ONE canonical sidebar with animated width ──────────────── */}
      <aside
        aria-label="FRAMORA navigation"
        className={cx(
          'sidebar-container relative z-40 hidden shrink-0 overflow-hidden border-r border-line/60 bg-sidebar lg:block',
          collapsed ? 'w-[68px]' : 'w-[280px]',
        )}
      >
        <div className={cx('h-full', collapsed ? 'w-[68px]' : 'w-[280px]')}>
          <Sidebar />
        </div>
      </aside>

      {/* ── Mobile: Drawer overlay ───────────────────────────────────────────── */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            tabIndex={-1}
            className="sidebar-backdrop absolute inset-0 bg-ink/20"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="sidebar-drawer absolute inset-y-0 left-0 w-[min(80vw,288px)] border-r border-line/60 shadow-2xl focus:outline-none"
          >
            <Sidebar mobile />
          </aside>
        </div>
      )}

      {/* ── Main Workspace ───────────────────────────────────────────────────── */}
      <div ref={mainPaneRef} className="flex min-h-0 min-w-0 flex-1 flex-col">

        {/* Conversation Header (chat route) */}
        {isChat && (
          <header className="z-30 flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-line/60 bg-bg px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {mobileMenuButton}
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accentsoft text-accent"
                aria-hidden="true"
              >
                <Icon.sparkles size={14} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                  {activeProject ? 'Project' : 'Workspace'}
                </p>
                <h1 className="truncate text-[14px] font-semibold leading-tight text-ink">
                  {activeProject?.name ?? 'New Chat'}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {activeProjectId && (
                <Link
                  to={`/app/studios/projects/${activeProjectId}`}
                  className="flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12px] text-muted shadow-xs transition-colors hover:bg-hover hover:text-ink"
                  title="Project workspace"
                >
                  <Icon.folder size={13} />
                  <span className="hidden sm:inline">Workspace</span>
                </Link>
              )}
              <Link
                to={withActiveProject('/app/studios/video')}
                className="flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12px] text-muted shadow-xs transition-colors hover:bg-hover hover:text-ink"
                title="Video Studio"
              >
                <Icon.video size={13} />
                <span className="hidden sm:inline">Video Studio</span>
              </Link>
              <Link
                to="/app/studios/queue"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface text-muted shadow-xs transition-colors hover:bg-hover hover:text-ink"
                aria-label="Render queue"
                title="Render queue"
              >
                <Icon.list size={14} />
              </Link>
            </div>
          </header>
        )}

        {/* Non-chat Header */}
        {!isChat && (
          <header className="z-30 flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-line/60 bg-bg px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {mobileMenuButton}
              <span className="truncate text-[14px] font-semibold text-ink">{pageTitle}</span>
            </div>
            <Link
              to="/legacy-ui"
              className="flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12px] text-muted shadow-xs transition-colors hover:bg-hover hover:text-ink"
            >
              <Icon.sparkles size={13} />
              <span className="hidden sm:inline">New Chat</span>
            </Link>
          </header>
        )}

        {/* Main Content Pane */}
        <main
          id="main-content"
          tabIndex={-1}
          className={cx(
            'min-h-0 min-w-0 flex-1 focus:outline-none',
            isChat ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden',
          )}
        >
          <div
            className={cx(
              'mx-auto w-full transition-[max-width] duration-250 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
              isChat
                ? 'flex h-full max-w-[1200px] min-h-0 flex-col px-3 py-3 sm:px-5 sm:py-4'
                : 'max-w-[1280px] px-4 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6',
            )}
          >
            <Outlet />
          </div>
        </main>
      </div>

      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search workspace"
        description="Find projects, conversations, and messages across your account."
        width="max-w-xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <label htmlFor={searchInputId} className="sr-only">Search projects, conversations, and messages</label>
            <Icon.search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input
              id={searchInputId}
              autoFocus
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by project title, conversation, or message text…"
              className="pl-9"
            />
          </div>

          {searchQuery.trim().length < 2 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg px-3 py-2.5 text-[12px] text-muted">
              <span>Type at least 2 characters to search, or browse all projects.</span>
              <ButtonLink to="/app/studios/projects" size="sm" onClick={() => setSearchOpen(false)}>All projects</ButtonLink>
            </div>
          ) : searching ? (
            <div className="space-y-2">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : searchError ? (
            <p role="alert" className="text-[12.5px] text-danger-ink">{searchError}</p>
          ) : !searchResults || searchResults.total === 0 ? (
            <EmptyState
              icon={<Icon.search size={16} />}
              title="No matching items"
              description={`Nothing matched “${searchQuery.trim()}”. Try another keyword.`}
            />
          ) : (
            <div className="space-y-4">
              {searchResults.projects.length > 0 && (
                <div>
                  <h3 className="mb-1.5 text-[12px] font-medium text-muted">Projects</h3>
                  <div className="space-y-1">
                    {searchResults.projects.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => { setSearchOpen(false); navigate(`/legacy-ui?project=${encodeURIComponent(item.id)}`); }}
                        className="flex w-full items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-left transition-colors hover:bg-hover"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-ink">{item.title}</div>
                          {item.snippet && <div className="truncate text-[11.5px] text-muted">{item.snippet}</div>}
                        </div>
                        <Badge>Project</Badge>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.conversations.length > 0 && (
                <div>
                  <h3 className="mb-1.5 text-[12px] font-medium text-muted">Conversations</h3>
                  <div className="space-y-1">
                    {searchResults.conversations.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/legacy-ui?project=${encodeURIComponent(item.projectId)}&conversation=${encodeURIComponent(item.id)}`);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-left transition-colors hover:bg-hover"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-ink">{item.title}</div>
                          <div className="truncate text-[11.5px] text-muted">{item.projectTitle} · {timeAgo(item.updatedAt)}</div>
                        </div>
                        <Badge tone="accent">Thread</Badge>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.messages.length > 0 && (
                <div>
                  <h3 className="mb-1.5 text-[12px] font-medium text-muted">Messages</h3>
                  <div className="space-y-1">
                    {searchResults.messages.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/legacy-ui?project=${encodeURIComponent(item.projectId)}&conversation=${encodeURIComponent(item.conversationId)}`);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-left transition-colors hover:bg-hover"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] text-ink">{item.snippet}</div>
                          <div className="truncate text-[11px] text-muted">{item.projectTitle} · {item.role}</div>
                        </div>
                        <Badge>Message</Badge>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
