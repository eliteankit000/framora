import React, { useState } from 'react';
import { Download, Film, Check, Columns, AlignLeft, SplitSquareHorizontal } from 'lucide-react';
import { FileDiffSummary } from '../types';
import { MOCK_DIFF_SUMMARY } from '../mockData';

interface DiffViewerProps {
  initialDiff?: FileDiffSummary;
  onCreatePR: () => void;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  initialDiff = MOCK_DIFF_SUMMARY,
  onCreatePR,
}) => {
  const [selectedDiff, setSelectedDiff] = useState<FileDiffSummary>(initialDiff);
  const [viewMode, setViewMode] = useState<'unified' | 'split'>('unified');
  const [isExported, setIsExported] = useState(false);

  const diffList: FileDiffSummary[] = [
    initialDiff,
    {
      id: 'diff-scene-3',
      filename: 'Scene 3: B-Roll Action & Captions',
      additions: 4,
      deletions: 0,
      previewLines: [],
      unifiedDiff: `--- a/scenes/scene-03-broll.json
+++ b/scenes/scene-03-broll.json
@@ -1,4 +1,16 @@
+ "footage_source": "stock:urban_runner_night_4k.mp4",
+ "playback_speed": 1.2,
+ "captions": {
+   "format": "word_by_word_pop",
+   "font": "Inter Black",
+   "color": "#FFFFFF",
+   "highlight_word": "#D97757",
+   "position": "center_middle"
+ }`,
    },
    {
      id: 'diff-scene-4',
      filename: 'Scene 4: Logo Reveal Outro',
      additions: 3,
      deletions: 1,
      previewLines: [],
      unifiedDiff: `--- a/scenes/scene-04-outro.json
+++ b/scenes/scene-04-outro.json
@@ -2,2 +2,8 @@
- "logo_animation": "static_fade",
+ "logo_animation": "3d_particle_dissolve",
+ "particle_color": "#D97757",
+ "sound_effect": "riser_cymbal_swell.wav",
+ "cta_overlay": "Link In Bio • Shop Now"`,
    },
  ];

  const handleExportClick = () => {
    onCreatePR();
    setIsExported(true);
    setTimeout(() => setIsExported(false), 3000);
  };

  const lines = (selectedDiff.unifiedDiff || '').split('\n');

  return (
    <div className="flex flex-col h-full select-none text-[13px]">
      {/* Scene Strip & View Controls */}
      <div className="flex items-center justify-between px-3 py-2 claude-hairline-b bg-[var(--cc-card)] shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto claude-scroll min-w-0 pr-2">
          {diffList.map((d) => (
            <button
              key={d.id}
              onClick={() => setSelectedDiff(d)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-mono shrink-0 transition-colors ${
                selectedDiff.id === d.id
                  ? 'bg-[var(--cc-sidebar)] text-[var(--cc-text)] font-semibold border border-[var(--cc-border)]'
                  : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
              }`}
            >
              <Film size={12} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
              <span className="truncate max-w-[140px]">{d.filename}</span>
              <span className="text-emerald-500 font-bold">+{d.additions}</span>
              {d.deletions > 0 && <span className="text-rose-500 font-bold">-{d.deletions}</span>}
            </button>
          ))}
        </div>

        {/* Unified vs Split View Toggle */}
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--cc-sidebar)] shrink-0 border border-[var(--cc-border)]">
          <button
            onClick={() => setViewMode('unified')}
            title="Unified timeline comparison"
            className={`p-1 rounded ${
              viewMode === 'unified'
                ? 'bg-[var(--cc-card)] text-[var(--cc-text)] shadow-xs'
                : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
            }`}
          >
            <AlignLeft size={13} strokeWidth={1.75} />
          </button>
          <button
            onClick={() => setViewMode('split')}
            title="Split side-by-side comparison"
            className={`p-1 rounded ${
              viewMode === 'split'
                ? 'bg-[var(--cc-card)] text-[var(--cc-text)] shadow-xs'
                : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
            }`}
          >
            <Columns size={13} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Diff Code Display Area */}
      <div className="flex-1 overflow-auto bg-[var(--cc-code-bg)] font-mono text-[12px] p-2 claude-scroll select-text">
        <div className="space-y-0.5">
          {lines.map((line, idx) => {
            let lineBg = 'transparent';
            let textColor = 'var(--cc-muted)';

            if (line.startsWith('+') && !line.startsWith('+++')) {
              lineBg = 'var(--cc-diff-add-bg)';
              textColor = 'var(--cc-diff-add-text)';
            } else if (line.startsWith('-') && !line.startsWith('---')) {
              lineBg = 'var(--cc-diff-del-bg)';
              textColor = 'var(--cc-diff-del-text)';
            } else if (line.startsWith('@@')) {
              textColor = 'var(--cc-accent)';
            }

            return (
              <div
                key={idx}
                className="flex items-start px-2 py-0.5 rounded leading-relaxed whitespace-pre font-mono"
                style={{ backgroundColor: lineBg, color: textColor }}
              >
                <span className="w-8 select-none opacity-40 shrink-0 text-right pr-3 text-[11px]">
                  {idx + 1}
                </span>
                <span className="flex-1 overflow-x-auto">{line}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer bar with "Export video" */}
      <div className="p-3 claude-hairline-t bg-[var(--cc-card)] flex items-center justify-between shrink-0">
        <div className="text-[12px] text-[var(--cc-muted)]">
          <span>3 scenes updated: </span>
          <span className="text-emerald-500 font-semibold">+10</span>{' '}
          <span className="text-rose-500 font-semibold">-2</span> cut adjustments
        </div>

        <button
          onClick={handleExportClick}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[13px] font-medium text-white shadow-xs transition-colors btn-primary-sheen"
          style={{ backgroundColor: 'var(--cc-accent)' }}
        >
          {isExported ? (
            <>
              <Check size={14} strokeWidth={2} />
              <span>Video Exported!</span>
            </>
          ) : (
            <>
              <Download size={14} strokeWidth={1.75} />
              <span>Export video</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
