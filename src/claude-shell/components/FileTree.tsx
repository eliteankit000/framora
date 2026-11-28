import React, { useState } from 'react';
import {
  Folder,
  FolderOpen,
  Film,
  Music,
  Image as ImageIcon,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Sparkles,
} from 'lucide-react';
import { FileTreeNode } from '../types';
import { MOCK_FILE_TREE } from '../mockData';

interface FileTreeProps {
  tree?: FileTreeNode;
}

export const FileTree: React.FC<FileTreeProps> = ({ tree = MOCK_FILE_TREE }) => {
  const [selectedFile, setSelectedFile] = useState<FileTreeNode | null>(
    tree.children?.[0]?.children?.[0] || null
  );
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(['root', 'audio-folder', 'footage-folder', 'brand-folder'])
  );
  const [copied, setCopied] = useState(false);

  const toggleFolder = (id: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getMediaIcon = (name: string) => {
    if (name.endsWith('.wav') || name.endsWith('.mp3')) {
      return <Music size={13} strokeWidth={1.75} className="text-amber-400" />;
    }
    if (name.endsWith('.mp4') || name.endsWith('.mov')) {
      return <Film size={13} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />;
    }
    if (name.endsWith('.svg') || name.endsWith('.png') || name.endsWith('.jpg')) {
      return <ImageIcon size={13} strokeWidth={1.75} className="text-cyan-400" />;
    }
    return <Sparkles size={13} strokeWidth={1.75} className="text-[var(--cc-muted)]" />;
  };

  const renderNode = (node: FileTreeNode, depth = 0) => {
    const isFolder = node.type === 'folder';
    const isExpanded = expandedFolders.has(node.id);
    const isSelected = selectedFile?.id === node.id;

    return (
      <div key={node.id}>
        <div
          onClick={() => {
            if (isFolder) toggleFolder(node.id);
            else setSelectedFile(node);
          }}
          className={`flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer transition-colors text-[12px] font-mono ${
            isSelected
              ? 'bg-[var(--cc-sidebar)] text-[var(--cc-accent)] font-semibold'
              : 'hover:bg-[var(--cc-card-hover)] text-[var(--cc-text)]'
          }`}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
        >
          {isFolder ? (
            <>
              {isExpanded ? (
                <ChevronDown size={12} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
              ) : (
                <ChevronRight size={12} strokeWidth={1.75} className="text-[var(--cc-muted)]" />
              )}
              {isExpanded ? (
                <FolderOpen size={13} strokeWidth={1.75} className="text-amber-400" />
              ) : (
                <Folder size={13} strokeWidth={1.75} className="text-amber-400" />
              )}
            </>
          ) : (
            <>
              <span className="w-3" />
              {getMediaIcon(node.name)}
            </>
          )}
          <span className="truncate">{node.name}</span>
        </div>

        {isFolder && isExpanded && node.children && (
          <div>{node.children.map((child) => renderNode(child, depth + 1))}</div>
        )}
      </div>
    );
  };

  const codeLines = (selectedFile?.content || 'Select a media asset to inspect metadata').split('\n');

  return (
    <div className="flex h-full select-none text-[13px]">
      {/* Left Media Assets Tree */}
      <div className="w-52 shrink-0 claude-hairline-r bg-[var(--cc-card)] p-2 overflow-y-auto claude-scroll">
        <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--cc-muted)] flex items-center justify-between">
          <span>Media Assets</span>
          <span className="text-[10px] text-[var(--cc-accent)]">6 files</span>
        </div>
        {tree.children?.map((n) => renderNode(n, 0))}
      </div>

      {/* Right Asset Metadata Viewer */}
      <div className="flex-1 flex flex-col min-w-0 bg-[var(--cc-code-bg)]">
        {/* Asset Header */}
        <div className="px-3 py-1.5 claude-hairline-b bg-[var(--cc-card)] flex items-center justify-between text-[11px] font-mono text-[var(--cc-muted)]">
          <div className="flex items-center gap-2 truncate">
            {selectedFile && getMediaIcon(selectedFile.name)}
            <span className="truncate text-[var(--cc-text)]">
              {selectedFile?.path || 'Untitled'}
            </span>
            {selectedFile?.size && (
              <span className="opacity-60 text-[10px] text-[var(--cc-accent)] font-semibold">
                ({selectedFile.size})
              </span>
            )}
          </div>

          <button
            onClick={() => {
              navigator.clipboard.writeText(selectedFile?.content || '');
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="flex items-center gap-1 hover:text-[var(--cc-text)] p-1 rounded transition-colors"
          >
            {copied ? <Check size={12} strokeWidth={2} className="text-emerald-500" /> : <Copy size={12} strokeWidth={1.75} />}
            <span>Copy Specs</span>
          </button>
        </div>

        {/* Media Metadata Lines */}
        <div className="flex-1 overflow-auto p-4 font-mono text-[12.5px] leading-relaxed claude-scroll select-text space-y-1.5">
          <div className="text-[var(--cc-accent)] font-semibold text-[13px] mb-2 flex items-center gap-2">
            <span>Asset Inspector</span>
          </div>
          {codeLines.map((line, idx) => (
            <div key={idx} className="flex hover:bg-[var(--cc-card-hover)]/30 rounded px-2 py-0.5">
              <pre className="text-[var(--cc-text)] whitespace-pre overflow-x-auto flex-1 font-mono">
                {line}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
