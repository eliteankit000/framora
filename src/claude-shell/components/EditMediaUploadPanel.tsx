import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Film,
  FolderUp,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  RefreshCw,
  RotateCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { Attachment, EditAssetRole } from '../types';

export interface EditUploadCategoryOption {
  id: 'primary_footage' | 'b_roll' | 'reference_materials' | 'audio' | 'other_media';
  label: string;
  shortDesc: string;
  defaultRole: EditAssetRole;
  defaultKind: 'broll' | 'reference_video' | 'reference_image' | 'voiceover' | 'script' | 'other';
  accept: string;
}

export const EDIT_UPLOAD_CATEGORIES: EditUploadCategoryOption[] = [
  {
    id: 'primary_footage',
    label: 'Primary footage',
    shortDesc: 'Raw cameras, DSLR/phone, talking-head, interviews, podcasts, screen recordings, demos, events',
    defaultRole: 'raw_footage',
    defaultKind: 'broll',
    accept: 'video/*,.mp4,.mov,.webm,.mkv',
  },
  {
    id: 'b_roll',
    label: 'B-roll',
    shortDesc: 'Supporting footage, establishing shots, close-ups, detail, reaction & movement clips',
    defaultRole: 'b_roll',
    defaultKind: 'broll',
    accept: 'video/*,.mp4,.mov,.webm,.mkv',
  },
  {
    id: 'reference_materials',
    label: 'Reference materials',
    shortDesc: 'Multiple reference videos, image references, screenshots & moodboards',
    defaultRole: 'reference_video',
    defaultKind: 'reference_video',
    accept: 'video/*,image/*,.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp',
  },
  {
    id: 'audio',
    label: 'Audio',
    shortDesc: 'Voiceovers, background music, sound effects, ambient & existing audio tracks',
    defaultRole: 'music',
    defaultKind: 'voiceover',
    accept: 'audio/*,.mp3,.wav,.aac,.m4a,.flac,.ogg',
  },
  {
    id: 'other_media',
    label: 'Other media',
    shortDesc: 'Images, logos, graphics, captions, subtitles (.srt/.vtt/.txt) & brand materials',
    defaultRole: 'image_graphic',
    defaultKind: 'other',
    accept: 'image/*,.jpg,.jpeg,.png,.webp,.svg,.srt,.vtt,.txt,.md',
  },
];

export const EDIT_ROLE_LABELS: Array<{ value: EditAssetRole; label: string }> = [
  { value: 'raw_footage', label: 'Primary footage' },
  { value: 'b_roll', label: 'B-roll' },
  { value: 'reference_video', label: 'Reference video' },
  { value: 'reference_image', label: 'Reference image' },
  { value: 'voiceover', label: 'Voiceover' },
  { value: 'music', label: 'Background music' },
  { value: 'sound_effect', label: 'Sound effect' },
  { value: 'image_graphic', label: 'Image / Graphic' },
  { value: 'logo_watermark', label: 'Logo / Brand' },
  { value: 'other', label: 'Captions / Other' },
];

export interface EditMediaUploadPanelProps {
  attachments: Attachment[];
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onFilesUpload: (files: FileList, options: { categoryId: EditUploadCategoryOption['id']; defaultRole: EditAssetRole; replaceAttachmentId?: string }) => void;
  onRetryOrResume: (attachment: Attachment) => void;
  onRemoveAttachment: (id: string) => void;
  onChangeRole: (id: string, nextRole: EditAssetRole) => void;
  onPreviewAttachment: (attachment: Attachment) => void;
}

function CategoryIcon({ id }: { id: EditUploadCategoryOption['id'] }) {
  if (id === 'primary_footage') return <Film size={12} strokeWidth={1.75} />;
  if (id === 'b_roll') return <Layers size={12} strokeWidth={1.75} />;
  if (id === 'reference_materials') return <Sparkles size={12} strokeWidth={1.75} />;
  if (id === 'audio') return <Music size={12} strokeWidth={1.75} />;
  return <ImageIcon size={12} strokeWidth={1.75} />;
}

export const EditMediaUploadPanel: React.FC<EditMediaUploadPanelProps> = ({
  attachments,
  isExpanded,
  onToggleExpanded,
  onFilesUpload,
  onRetryOrResume,
  onRemoveAttachment,
  onChangeRole,
  onPreviewAttachment,
}) => {
  const [selectedCategoryId, setSelectedCategoryId] = useState<EditUploadCategoryOption['id']>('primary_footage');
  const [isDropActive, setIsDropActive] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const activeCategory = EDIT_UPLOAD_CATEGORIES.find((c) => c.id === selectedCategoryId) ?? EDIT_UPLOAD_CATEGORIES[0];
  const readyCount = attachments.filter((a) => a.status === 'ready' || !a.status).length;
  const uploadingCount = attachments.filter((a) => a.status === 'uploading' || a.status === 'processing').length;
  const errorCount = attachments.filter((a) => a.status === 'error').length;

  return (
    <div
      data-testid="edit-media-upload-section"
      className="mt-2 pt-2 border-t border-[var(--cc-border)]/70"
    >
      {/* Always-visible "+ Upload Media" toggle row when Edit Mode is active */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="edit-media-upload-toggle"
          aria-expanded={isExpanded}
          onClick={onToggleExpanded}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[12px] font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-[var(--cc-border-strong)] ${
            isExpanded
              ? 'border-[var(--cc-accent)] bg-[var(--cc-accent)]/12 text-[var(--cc-text)]'
              : 'border-[var(--cc-border-strong)] bg-[var(--cc-sidebar)] text-[var(--cc-text)] hover:border-[var(--cc-accent)]'
          }`}
        >
          <Plus size={13} strokeWidth={2} style={{ color: 'var(--cc-accent)' }} />
          <span>Upload Media</span>
          {attachments.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10.5px] font-mono bg-[var(--cc-card)] border border-[var(--cc-border)] text-[var(--cc-text)]">
              {readyCount} ready{uploadingCount > 0 ? ` · ${uploadingCount} syncing` : ''}{errorCount > 0 ? ` · ${errorCount} error` : ''}
            </span>
          )}
          {isExpanded ? <ChevronUp size={12} className="opacity-70" /> : <ChevronDown size={12} className="opacity-70" />}
        </button>

        <span className="text-[11px] text-[var(--cc-muted)]">
          Raw footage, B-roll, references, audio & brand media
        </span>
      </div>

      {/* Expandable Multi-Category Media Attachment Interface */}
      {isExpanded && (
        <div
          data-testid="edit-media-upload-panel"
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDropActive(true);
          }}
          onDragLeave={(e) => {
            e.stopPropagation();
            setIsDropActive(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDropActive(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              onFilesUpload(e.dataTransfer.files, {
                categoryId: activeCategory.id,
                defaultRole: activeCategory.defaultRole,
              });
            }
          }}
          className={`mt-2 rounded-xl border p-2.5 transition-colors ${
            isDropActive
              ? 'border-dashed border-[var(--cc-accent)] bg-[var(--cc-accent-subtle)]'
              : 'border-[var(--cc-border-strong)] bg-[var(--cc-sidebar)]/70'
          }`}
        >
          {/* Category Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[var(--cc-border)]/70">
            {EDIT_UPLOAD_CATEGORIES.map((cat) => {
              const selected = cat.id === selectedCategoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`edit-upload-category-${cat.id}`}
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors ${
                    selected
                      ? 'border-[var(--cc-accent)] bg-[var(--cc-accent)]/15 text-[var(--cc-text)]'
                      : 'border-[var(--cc-border)] bg-[var(--cc-card)] text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
                  }`}
                >
                  <CategoryIcon id={cat.id} />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Category Picker & Folder/Drop Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="text-[11px] text-[var(--cc-muted)] min-w-0 flex-1">
              <span className="font-medium text-[var(--cc-text)]">{activeCategory.label}:</span>{' '}
              {activeCategory.shortDesc}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="edit-upload-select-files"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium border border-[var(--cc-accent)]/60 bg-[var(--cc-card)] text-[var(--cc-text)] hover:bg-[var(--cc-accent)]/10 transition-colors"
              >
                <Upload size={12} style={{ color: 'var(--cc-accent)' }} />
                <span>Select files</span>
              </button>
              <button
                type="button"
                data-testid="edit-upload-select-folder"
                onClick={() => folderInputRef.current?.click()}
                title="Upload all supported media files from a folder"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium border border-[var(--cc-border-strong)] bg-[var(--cc-card)] text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors"
              >
                <FolderUp size={12} />
                <span>Folder</span>
              </button>
            </div>
          </div>

          {/* Hidden File / Folder / Replace Inputs */}
          <input
            ref={fileInputRef}
            data-testid="edit-upload-file-input"
            type="file"
            multiple
            accept={activeCategory.accept}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onFilesUpload(e.target.files, {
                  categoryId: activeCategory.id,
                  defaultRole: activeCategory.defaultRole,
                });
              }
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={folderInputRef}
            data-testid="edit-upload-folder-input"
            type="file"
            multiple
            {...({ webkitdirectory: '', directory: '' } as any)}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onFilesUpload(e.target.files, {
                  categoryId: activeCategory.id,
                  defaultRole: activeCategory.defaultRole,
                });
              }
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept="video/*,audio/*,image/*,.mp4,.mov,.webm,.mp3,.wav,.m4a,.jpg,.jpeg,.png,.webp,.txt,.md,.srt,.vtt"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0 && replacingId) {
                const target = attachments.find((a) => a.id === replacingId);
                onFilesUpload(e.target.files, {
                  categoryId: activeCategory.id,
                  defaultRole: target?.editRole || activeCategory.defaultRole,
                  replaceAttachmentId: replacingId,
                });
              }
              setReplacingId(null);
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* Attached Files Management List with Metadata, Role Reassignment, Progress, Preview, Replace & Retry */}
          {attachments.length > 0 && (
            <div className="mt-2.5 space-y-1.5 max-h-48 overflow-y-auto claude-scroll pr-0.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  data-testid={`edit-attachment-row-${att.name}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] text-[11.5px]"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="truncate font-medium text-[var(--cc-text)] max-w-[180px]" title={att.name}>
                      {att.name}
                    </span>
                    {att.size && (
                      <span className="font-mono text-[10.5px] text-[var(--cc-muted)] shrink-0">{att.size}</span>
                    )}
                    {att.duration && (
                      <span className="font-mono text-[10.5px] text-[var(--cc-accent)] shrink-0">{att.duration}</span>
                    )}
                    {att.status === 'uploading' && (
                      <span className="font-mono text-[10.5px] text-[var(--cc-accent)] shrink-0">
                        {att.progress ?? 0}% uploading
                      </span>
                    )}
                    {att.status === 'processing' && (
                      <span className="font-mono text-[10.5px] text-amber-400 shrink-0">Validating media...</span>
                    )}
                    {att.status === 'error' && (
                      <span className="text-[10.5px] text-rose-400 truncate max-w-[180px]" title={att.error}>
                        {att.error || 'Upload failed'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Category Reassignment */}
                    <select
                      aria-label={`Category for ${att.name}`}
                      value={att.editRole || 'raw_footage'}
                      onChange={(e) => onChangeRole(att.id, e.target.value as EditAssetRole)}
                      className="px-1.5 py-0.5 rounded border border-[var(--cc-border)] bg-[var(--cc-sidebar)] text-[11px] text-[var(--cc-text)] focus:outline-none"
                    >
                      {EDIT_ROLE_LABELS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>

                    {/* Preview */}
                    {(att.url || att.scriptText) && att.status !== 'error' && (
                      <button
                        type="button"
                        onClick={() => onPreviewAttachment(att)}
                        title="Preview media"
                        className="p-1 rounded border border-[var(--cc-border)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]"
                      >
                        <Eye size={12} />
                      </button>
                    )}

                    {/* Replace */}
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingId(att.id);
                        replaceInputRef.current?.click();
                      }}
                      title="Replace file"
                      className="p-1 rounded border border-[var(--cc-border)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]"
                    >
                      <RefreshCw size={12} />
                    </button>

                    {/* Retry / Resume */}
                    {att.status === 'error' && (
                      <button
                        type="button"
                        onClick={() => onRetryOrResume(att)}
                        title="Retry / resume upload"
                        className="p-1 rounded border border-amber-500/40 text-amber-400 hover:bg-amber-500/10"
                      >
                        <RotateCw size={12} />
                      </button>
                    )}

                    {/* Remove */}
                    <button
                      type="button"
                      onClick={() => onRemoveAttachment(att.id)}
                      title="Remove media"
                      className="p-1 rounded border border-[var(--cc-border)] text-[var(--cc-muted)] hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
