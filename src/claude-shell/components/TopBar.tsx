import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Share2,
  ExternalLink,
  Sidebar as SidebarIcon,
  MoreHorizontal,
  Check,
  Clapperboard,
  Download,
  Share,
  Sparkles,
  PanelLeft,
  Tv,
  Video,
  Layers,
} from 'lucide-react';
import { Session } from '../types';

interface TopBarProps {
  session: Session;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  isRightPanelOpen: boolean;
  onToggleRightPanel: () => void;
  onRenameSession: (id: string, newTitle: string) => void;
  onShare: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  session,
  isSidebarOpen,
  onToggleSidebar,
  isRightPanelOpen,
  onToggleRightPanel,
  onRenameSession,
  onShare,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(session.title);
  const [openInMenu, setOpenInMenu] = useState(false);
  const [sessionMenu, setSessionMenu] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const openInRef = useRef<HTMLDivElement>(null);
  const sessionMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitle(session.title);
  }, [session.title]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (openInRef.current && !openInRef.current.contains(event.target as Node)) {
        setOpenInMenu(false);
      }
      if (sessionMenuRef.current && !sessionMenuRef.current.contains(event.target as Node)) {
        setSessionMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleTitleSubmit = () => {
    if (title.trim() && title !== session.title) {
      onRenameSession(session.id, title.trim());
    }
    setIsEditing(false);
  };

  const handleExportClick = () => {
    onShare();
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  return (
    <header
      className="h-12 w-full px-4 flex items-center justify-between shrink-0 claude-hairline-b select-none z-10"
      style={{
        backgroundColor: 'var(--cc-page)',
      }}
    >
      {/* Left: Sidebar toggle (if closed), Editable Video Title & Format Chip */}
      <div className="flex items-center gap-2.5 min-w-0">
        {!isSidebarOpen && (
          <button
            onClick={onToggleSidebar}
            title="Open sidebar (Ctrl+B)"
            aria-label="Open sidebar"
            className="p-1.5 rounded-md text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-card)] transition-colors shrink-0 icon-float-hover"
          >
            <PanelLeft size={16} strokeWidth={1.75} />
          </button>
        )}

        {/* Video project title with inline edit */}
        <div className="flex items-center gap-2 min-w-0">
          <Clapperboard
            size={15}
            strokeWidth={1.75}
            style={{ color: 'var(--cc-accent)' }}
            className="shrink-0 hidden xs:inline"
          />

          {isEditing ? (
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={handleTitleSubmit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleTitleSubmit();
                if (e.key === 'Escape') {
                  setTitle(session.title);
                  setIsEditing(false);
                }
              }}
              autoFocus
              className="px-2 py-0.5 text-[14px] font-medium rounded bg-[var(--cc-card)] border border-[var(--cc-accent)] text-[var(--cc-text)] focus:outline-none"
            />
          ) : (
            <button
              onClick={() => setIsEditing(true)}
              className="flex items-center gap-1 text-[14px] font-medium text-[var(--cc-text)] hover:text-[var(--cc-accent)] transition-colors truncate max-w-[280px] sm:max-w-[340px] text-left"
              title="Click to rename video project"
            >
              <span className="truncate">{session.title}</span>
              <ChevronDown size={13} strokeWidth={1.75} className="shrink-0 text-[var(--cc-muted)]" />
            </button>
          )}

          {/* Format & Aspect Ratio Badge */}
          <div
            className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11.5px] shrink-0 border"
            style={{
              backgroundColor: 'var(--cc-card)',
              borderColor: 'var(--cc-border)',
              color: 'var(--cc-muted)',
            }}
          >
            <Tv size={11} strokeWidth={1.75} />
            <span className="text-[var(--cc-text)] font-medium">
              {session.repo}
            </span>
            <span className="opacity-40">•</span>
            <span className="font-mono text-[10.5px] text-[var(--cc-accent)] font-semibold">
              {session.branch}
            </span>
          </div>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Export Button (Primary Video Action) */}
        <button
          onClick={handleExportClick}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all text-white shadow-xs btn-primary-sheen"
          style={{ backgroundColor: 'var(--cc-accent)' }}
          title="Export video render"
        >
          {copiedShare ? (
            <>
              <Check size={13} strokeWidth={2} />
              <span>Link Copied!</span>
            </>
          ) : (
            <>
              <Download size={13} strokeWidth={1.75} className="icon-float-hover" />
              <span>Export</span>
            </>
          )}
        </button>

        {/* Publish To Dropdown */}
        <div className="relative" ref={openInRef}>
          <button
            onClick={() => setOpenInMenu(!openInMenu)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium hover:bg-[var(--cc-card)] border border-[var(--cc-border)] transition-colors text-[var(--cc-text)]"
          >
            <ExternalLink size={13} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
            <span className="hidden md:inline">Publish to</span>
            <ChevronDown size={11} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
          </button>

          {openInMenu && (
            <div
              className="absolute right-0 top-9 w-48 py-1 rounded-xl shadow-xl z-50 text-[13px] animate-fadeIn"
              style={{
                backgroundColor: 'var(--cc-card)',
                border: '1px solid var(--cc-border-strong)',
              }}
            >
              <button
                onClick={() => {
                  alert('Exporting directly formatted for Instagram Reels (9:16, 1080x1920)...');
                  setOpenInMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                <span className="w-4 h-4 rounded flex items-center justify-center bg-gradient-to-tr from-amber-500 to-rose-500 text-white text-[10px] font-bold">IG</span>
                Instagram Reels
              </button>

              <button
                onClick={() => {
                  alert('Publishing to TikTok draft with synchronized music...');
                  setOpenInMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                <span className="w-4 h-4 rounded flex items-center justify-center bg-black text-cyan-400 text-[10px] font-bold">TT</span>
                TikTok
              </button>

              <button
                onClick={() => {
                  alert('Exporting 1080x1920 video for YouTube Shorts...');
                  setOpenInMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                <Video size={14} strokeWidth={1.75} className="text-red-500" />
                YouTube Shorts
              </button>

              <div className="claude-hairline-t my-1" />

              <button
                onClick={() => {
                  onToggleRightPanel();
                  setOpenInMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                <Download size={14} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
                Download MP4 / ProRes
              </button>
            </div>
          )}
        </div>

        {/* Toggle Right Inspection Panel Button */}
        <button
          onClick={onToggleRightPanel}
          title="Toggle media inspection panel"
          aria-label="Toggle media inspection panel"
          className={`p-1.5 rounded-lg border transition-all duration-150 ${
            isRightPanelOpen
              ? 'bg-[var(--cc-accent-subtle)] border-[var(--cc-accent)] text-[var(--cc-accent)]'
              : 'hover:bg-[var(--cc-card)] border-[var(--cc-border)] text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
          }`}
        >
          <Layers size={16} strokeWidth={1.75} />
        </button>

        {/* More actions menu */}
        <div className="relative" ref={sessionMenuRef}>
          <button
            onClick={() => setSessionMenu(!sessionMenu)}
            aria-label="Project actions"
            className="p-1.5 rounded-lg hover:bg-[var(--cc-card)] border border-[var(--cc-border)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors"
          >
            <MoreHorizontal size={15} strokeWidth={1.75} />
          </button>

          {sessionMenu && (
            <div
              className="absolute right-0 top-9 w-48 py-1 rounded-xl shadow-xl z-50 text-[13px] animate-fadeIn"
              style={{
                backgroundColor: 'var(--cc-card)',
                border: '1px solid var(--cc-border-strong)',
              }}
            >
              <button
                onClick={() => {
                  setIsEditing(true);
                  setSessionMenu(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                Rename video project
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(session.title);
                  setSessionMenu(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                Copy video title
              </button>
              <button
                onClick={() => {
                  onShare();
                  setSessionMenu(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                Share video preview link
              </button>
              <div className="claude-hairline-t my-1" />
              <button
                onClick={() => {
                  alert('Exporting project storyboard and timeline JSON...');
                  setSessionMenu(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]"
              >
                Export storyboard (.json)
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
