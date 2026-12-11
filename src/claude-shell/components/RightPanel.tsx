import React, { useState, useEffect } from 'react';
import {
  X,
  SplitSquareHorizontal,
  FolderOpen,
  Play,
  ScrollText,
  Scissors,
  ScanSearch,
  Clapperboard,
} from 'lucide-react';
import { RightPanelTab, FileDiffSummary } from '../types';
import { DiffViewer } from './DiffViewer';
import { FileTree } from './FileTree';
import { PreviewPane } from './PreviewPane';
import { TerminalPane } from './TerminalPane';
import { LivePreviewPane } from './LivePreviewPane';
import { ReverseEngineeringPanel } from './ReverseEngineeringPanel';
import { SceneInspectorPanel } from './SceneInspectorPanel';

interface RightPanelProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: RightPanelTab;
  onSelectTab: (tab: RightPanelTab) => void;
  activeDiff?: FileDiffSummary;
  onCreatePR: () => void;
  isProcessing?: boolean;
  projectId?: string;
  reActiveJobId?: string | null;
  reActiveSetId?: string | null;
  reActiveStyleId?: string | null;
  userRole?: 'admin' | 'user';
  onSelectReStyle?: (styleId: string | null) => void;
  onToast?: (title: string, description?: string, type?: 'success' | 'info' | 'error') => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  isOpen,
  onClose,
  activeTab,
  onSelectTab,
  activeDiff,
  onCreatePR,
  isProcessing = false,
  projectId,
  reActiveJobId,
  reActiveSetId,
  reActiveStyleId,
  userRole = 'user',
  onSelectReStyle,
  onToast,
}) => {
  const [width, setWidth] = useState(480);
  const [isResizing, setIsResizing] = useState(false);

  // Resize handler on dragging the left edge
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      const newWidth = window.innerWidth - e.clientX;
      const minWidth = 320;
      const maxWidth = Math.round(window.innerWidth * 0.6);

      if (newWidth >= minWidth && newWidth <= maxWidth) {
        setWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  if (!isOpen) return null;

  return (
    <div
      className="relative flex flex-col h-full shrink-0 claude-hairline-l select-none z-20"
      style={{
        width: `${width}px`,
        backgroundColor: 'var(--cc-card)',
      }}
    >
      {/* Resizer Handle Bar */}
      <div
        onMouseDown={() => setIsResizing(true)}
        className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-[var(--cc-accent)] transition-colors z-30"
        title="Drag to resize inspection panel"
      />

      {/* Top Tab Bar: Live preview (when editing), Changes, Assets, Video, Render log */}
      <div className="h-12 px-3 flex items-center justify-between claude-hairline-b bg-[var(--cc-sidebar)] shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto claude-scroll">
          {[
            ...(activeTab === 'live-preview'
              ? [
                  {
                    id: 'live-preview',
                    label: 'Live preview',
                    icon: <Scissors size={13} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />,
                  },
                ]
              : []),
            {
              id: 'reverse-engineering',
              label: 'Style Lab',
              icon: <ScanSearch size={13} strokeWidth={1.75} style={activeTab === 'reverse-engineering' ? { color: 'var(--cc-accent)' } : undefined} />,
            },
            {
              id: 'scene-inspector',
              label: 'Scenes',
              icon: <Clapperboard size={13} strokeWidth={1.75} style={activeTab === 'scene-inspector' ? { color: 'var(--cc-accent)' } : undefined} />,
            },
            {
              id: 'diff',
              label: 'Changes',
              icon: <SplitSquareHorizontal size={13} strokeWidth={1.75} />,
            },
            {
              id: 'files',
              label: 'Assets',
              icon: <FolderOpen size={13} strokeWidth={1.75} />,
            },
            {
              id: 'preview',
              label: 'Video',
              icon: <Play size={13} strokeWidth={1.75} className="icon-play-hover" />,
            },
            {
              id: 'terminal',
              label: 'Render log',
              icon: <ScrollText size={13} strokeWidth={1.75} />,
            },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectTab(tab.id as RightPanelTab)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-all relative ${
                  isActive
                    ? 'bg-[var(--cc-card)] text-[var(--cc-text)] font-semibold shadow-xs border border-[var(--cc-border)]'
                    : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {isActive && (
                  <span
                    className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--cc-accent)' }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Close Button */}
        <button
          onClick={onClose}
          title="Close panel"
          className="p-1.5 rounded-lg text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-card)] transition-colors"
        >
          <X size={15} strokeWidth={1.75} />
        </button>
      </div>

      {/* Tab Content Panes */}
      <div className="flex-1 overflow-hidden relative">
        {activeTab === 'live-preview' && <LivePreviewPane isProcessing={isProcessing} />}
        {activeTab === 'reverse-engineering' && (
          <ReverseEngineeringPanel
            projectId={projectId}
            activeJobId={reActiveJobId}
            activeSetId={reActiveSetId}
            activeStyleId={reActiveStyleId}
            userRole={userRole}
            onSelectActiveStyle={onSelectReStyle}
            onToast={onToast}
          />
        )}
        {activeTab === 'scene-inspector' && (
          <SceneInspectorPanel projectId={projectId} onToast={onToast} />
        )}
        {activeTab === 'diff' && (
          <DiffViewer initialDiff={activeDiff} onCreatePR={onCreatePR} />
        )}
        {activeTab === 'files' && <FileTree />}
        {activeTab === 'preview' && <PreviewPane />}
        {activeTab === 'terminal' && <TerminalPane />}
      </div>
    </div>
  );
};
