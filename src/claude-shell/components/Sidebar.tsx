import React, { useState, useRef, useEffect } from 'react';
import {
  PanelLeftClose,
  Plus,
  Search,
  Check,
  MoreHorizontal,
  Settings,
  Plug,
  BarChart2,
  BookOpen,
  Sun,
  Moon,
  LogOut,
  Trash2,
  Archive,
  Edit2,
  ChevronDown,
  Film,
  Clapperboard,
  Layers,
} from 'lucide-react';
import { FramoraLogo } from './Logo';
import { AnimatedIcon, IconActionButton } from '../../components/Icons';
import { Session, SessionFilter, UserProfile, ThemeMode } from '../types';

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  sessions: Session[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onArchiveSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onRenameSession: (id: string, newTitle: string) => void;
  user: UserProfile;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: (tab?: string) => void;
  onOpenAnimationLibrary?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onToggle,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onArchiveSession,
  onDeleteSession,
  onRenameSession,
  user,
  theme,
  onToggleTheme,
  onOpenSettings,
  onOpenAnimationLibrary,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<SessionFilter>('all');
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [rowMenuSessionId, setRowMenuSessionId] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close user popover on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter projects
  const filteredSessions = sessions.filter((s) => {
    if (filter === 'running' && s.status !== 'running') return false;
    if (filter === 'archived' && !s.isArchived) return false;
    if (filter !== 'archived' && s.isArchived) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        s.repo.toLowerCase().includes(q) ||
        s.branch.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Group filtered projects
  const groups: { key: Session['group']; label: string }[] = [
    { key: 'today', label: 'Today' },
    { key: 'yesterday', label: 'Yesterday' },
    { key: 'previous_7_days', label: 'Previous 7 days' },
    { key: 'older', label: 'Older' },
  ];

  const handleStartRename = (session: Session) => {
    setEditingSessionId(session.id);
    setEditTitle(session.title);
    setRowMenuSessionId(null);
  };

  const handleSaveRename = (id: string) => {
    if (editTitle.trim()) {
      onRenameSession(id, editTitle.trim());
    }
    setEditingSessionId(null);
  };

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={onToggle}
          className="fixed inset-0 bg-black/45 z-20 md:hidden"
        />
      )}
      <aside
        className="fixed inset-y-0 left-0 md:relative md:inset-auto flex flex-col h-full shrink-0 select-none transition-all duration-200 ease-out z-30 md:z-20"
        style={{
          width: isOpen ? 280 : 0,
          backgroundColor: 'var(--cc-sidebar)',
          borderRight: isOpen ? '1px solid var(--cc-border)' : 'none',
          overflow: 'hidden',
          opacity: isOpen ? 1 : 0,
        }}
      >
      <div className="flex flex-col h-full w-[280px]">
        {/* Top Header */}
        <div className="h-12 px-3.5 flex items-center justify-between claude-hairline-b shrink-0">
          <FramoraLogo size={22} />
          <IconActionButton
            name="sidebar"
            variant="minimal"
            animation="sidebar"
            label="Collapse sidebar"
            tooltip="Collapse sidebar (Ctrl+B)"
            onClick={onToggle}
          />
        </div>

        {/* Primary Action & Search */}
        <div className="p-3 space-y-2 shrink-0">
          <button
            onClick={onNewSession}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150 group btn-primary-sheen"
            style={{
              backgroundColor: 'var(--cc-card)',
              border: '1px solid var(--cc-border)',
              color: 'var(--cc-text)',
            }}
          >
            <div className="flex items-center gap-2">
              <Clapperboard
                size={15}
                strokeWidth={1.75}
                style={{ color: 'var(--cc-accent)' }}
                className="transition-transform group-hover:rotate-12 duration-200"
              />
              <span className="font-medium">New video</span>
            </div>
            <kbd className="px-1.5 py-0.5 rounded text-[10px] font-mono opacity-60 bg-[var(--cc-page)] border border-[var(--cc-border)]">
              ⌘K
            </kbd>
          </button>

          {/* Search your videos */}
          <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cc-icon)]">
              <AnimatedIcon name="search" size="xs" animation="search" />
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your videos"
              className="w-full pl-8 pr-2.5 py-1.5 text-[13px] rounded-lg bg-[var(--cc-card)] border border-[var(--cc-border)] text-[var(--cc-text)] placeholder-[var(--cc-muted)] focus:outline-none transition-colors"
            />
          </div>

          {/* Filter Dropdown */}
          <div className="flex items-center justify-between pt-1 px-0.5 text-[11px] font-medium text-[var(--cc-muted)] uppercase tracking-wider">
            <div className="flex items-center gap-1.5">
              <Layers size={11} strokeWidth={1.75} />
              <span>Projects</span>
            </div>
            <div className="relative">
              <button
                onClick={() => setFilterDropdownOpen(!filterDropdownOpen)}
                className="flex items-center gap-1 hover:text-[var(--cc-text)] capitalize px-1 py-0.5 rounded transition-colors"
              >
                <span>{filter}</span>
                <ChevronDown size={11} strokeWidth={1.75} />
              </button>
              {filterDropdownOpen && (
                <div
                  className="absolute right-0 top-6 w-28 py-1 rounded-md shadow-lg z-50 text-[12px] normal-case"
                  style={{
                    backgroundColor: 'var(--cc-card)',
                    border: '1px solid var(--cc-border-strong)',
                  }}
                >
                  {(['all', 'running', 'archived'] as SessionFilter[]).map((f) => (
                    <button
                      key={f}
                      onClick={() => {
                        setFilter(f);
                        setFilterDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[var(--cc-sidebar)] capitalize flex items-center justify-between text-[var(--cc-text)]"
                    >
                      {f}
                      {filter === f && <Check size={12} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Video Projects Scrollable List */}
        <div className="flex-1 overflow-y-auto px-2 space-y-4 claude-scroll">
          {groups.map(({ key, label }) => {
            const groupSessions = filteredSessions.filter((s) => s.group === key);
            if (groupSessions.length === 0) return null;

            return (
              <div key={key} className="space-y-0.5">
                <div className="px-2 py-1 text-[11px] font-medium text-[var(--cc-muted)] tracking-wider">
                  {label}
                </div>
                {groupSessions.map((session) => {
                  const isActive = session.id === activeSessionId;
                  const isEditing = editingSessionId === session.id;

                  return (
                    <div
                      key={session.id}
                      onClick={() => onSelectSession(session.id)}
                      className={`group relative flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer project-row-item ${
                        isActive
                          ? 'active-row bg-[var(--cc-card)] font-medium shadow-xs border border-[var(--cc-border)]'
                          : 'hover:bg-[var(--cc-card)]/60 text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-6">
                        {/* Status Dot with waveform for rendering */}
                        {session.status === 'running' && (
                          <div className="relative flex items-center justify-center shrink-0">
                            {/* Animated Equalizer Waveform */}
                            <div className="flex items-end gap-[1.5px] h-3 mr-0.5">
                              <span className="waveform-bar" />
                              <span className="waveform-bar" />
                              <span className="waveform-bar" />
                            </div>
                          </div>
                        )}
                        {session.status === 'done' && (
                          <Film
                            size={12}
                            strokeWidth={1.75}
                            className="shrink-0 text-emerald-500"
                          />
                        )}
                        {session.status === 'idle' && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--cc-muted)]/40 shrink-0" />
                        )}

                        {/* Title and Format Badge */}
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onBlur={() => handleSaveRename(session.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveRename(session.id);
                                if (e.key === 'Escape') setEditingSessionId(null);
                              }}
                              autoFocus
                              className="w-full text-[13px] bg-transparent border-b border-[var(--cc-accent)] focus:outline-none text-[var(--cc-text)]"
                            />
                          ) : (
                            <>
                              <div
                                className="truncate text-[13px] leading-tight"
                                style={{
                                  color: isActive ? 'var(--cc-text)' : 'inherit',
                                }}
                              >
                                {session.title}
                              </div>
                              <div className="flex items-center gap-1.5 truncate text-[11px] text-[var(--cc-muted)] mt-0.5">
                                <span>{session.repo}</span>
                                <span className="opacity-40">•</span>
                                <span className="font-mono text-[10px] text-[var(--cc-accent)] font-medium">
                                  {session.branch}
                                </span>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Hover action menu trigger */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setRowMenuSessionId(
                            rowMenuSessionId === session.id ? null : session.id
                          );
                        }}
                        className={`opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[var(--cc-sidebar)] transition-opacity ${
                          rowMenuSessionId === session.id ? '!opacity-100' : ''
                        }`}
                      >
                        <MoreHorizontal size={14} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
                      </button>

                      {/* Row Popover Menu */}
                      {rowMenuSessionId === session.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-2 top-8 w-32 py-1 rounded-md shadow-xl z-50 text-[12px] animate-fadeIn"
                          style={{
                            backgroundColor: 'var(--cc-card)',
                            border: '1px solid var(--cc-border-strong)',
                          }}
                        >
                          <button
                            onClick={() => handleStartRename(session)}
                            className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
                          >
                            <Edit2 size={12} strokeWidth={1.75} />
                            Rename
                          </button>
                          <button
                            onClick={() => {
                              onArchiveSession(session.id);
                              setRowMenuSessionId(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
                          >
                            <Archive size={12} strokeWidth={1.75} />
                            {session.isArchived ? 'Unarchive' : 'Archive'}
                          </button>
                          <button
                            onClick={() => {
                              onDeleteSession(session.id);
                              setRowMenuSessionId(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-500/10 text-rose-500"
                          >
                            <Trash2 size={12} strokeWidth={1.75} />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}

          {filteredSessions.length === 0 && (
            <div className="py-8 text-center text-[12px] text-[var(--cc-muted)]">
              No videos found
            </div>
          )}
        </div>

        {/* Pinned Bottom User Profile Bar */}
        <div className="p-3 claude-hairline-t shrink-0 relative" ref={userMenuRef}>
          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="w-full flex items-center justify-between p-1.5 rounded-lg hover:bg-[var(--cc-card)] transition-colors group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0 shadow-xs"
                style={{ backgroundColor: 'var(--cc-accent)' }}
              >
                {user.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 text-left">
                <div className="text-[13px] font-medium truncate text-[var(--cc-text)]">
                  {user.name}
                </div>
                <div className="text-[11px] text-[var(--cc-muted)] truncate">{user.email}</div>
              </div>
            </div>
            <span
              className="text-[10px] font-medium px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: 'var(--cc-accent-subtle)',
                color: 'var(--cc-accent)',
              }}
            >
              {user.plan}
            </span>
          </button>

          {/* User Popover Menu */}
          {userMenuOpen && (
            <div
              className="absolute bottom-16 left-3 right-3 py-1.5 rounded-xl shadow-xl z-50 text-[13px] animate-fadeIn"
              style={{
                backgroundColor: 'var(--cc-card)',
                border: '1px solid var(--cc-border-strong)',
              }}
            >
              <div className="px-3 py-2 claude-hairline-b text-[12px] text-[var(--cc-muted)]">
                <div>Monthly render quota</div>
                <div className="mt-1 h-1.5 w-full bg-[var(--cc-sidebar)] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${(user.tokensUsed / user.tokenLimit) * 100}%`,
                      backgroundColor: 'var(--cc-accent)',
                    }}
                  />
                </div>
                <div className="mt-1 text-[10px]">
                  {Math.round(user.tokensUsed / 1000)} / {Math.round(user.tokenLimit / 1000)} video seconds
                </div>
              </div>

              {user.role === 'admin' && (
                <button
                  onClick={() => {
                    onOpenAnimationLibrary?.();
                    setUserMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-accent)] font-medium"
                >
                  <Layers size={14} strokeWidth={1.75} className="text-[var(--cc-accent)]" />
                  Animation library
                </button>
              )}

              <button
                onClick={() => {
                  onOpenSettings('general');
                  setUserMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                <Settings size={14} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
                Settings
              </button>

              <button
                onClick={() => {
                  onOpenSettings('connectors');
                  setUserMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                <Plug size={14} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
                Integrations
              </button>

              <button
                onClick={() => {
                  onOpenSettings('usage');
                  setUserMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                <BarChart2 size={14} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
                Usage & Renders
              </button>

              <a
                href="#docs"
                onClick={(e) => {
                  e.preventDefault();
                  window.open('https://framora.video', '_blank');
                  setUserMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                <BookOpen size={14} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
                Creator Guides
              </a>

              <button
                onClick={onToggleTheme}
                className="w-full flex items-center justify-between px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                <div className="flex items-center gap-2.5">
                  {theme === 'dark' ? (
                    <Sun size={14} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
                  ) : (
                    <Moon size={14} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
                  )}
                  <span>Theme</span>
                </div>
                <span className="text-[11px] text-[var(--cc-muted)] capitalize">{theme}</span>
              </button>

              <div className="claude-hairline-t my-1" />

              <button
                onClick={() => {
                  window.location.href = '/signin';
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-rose-500/10 text-rose-500"
              >
                <LogOut size={14} strokeWidth={1.75} />
                Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
    </>
  );
};
