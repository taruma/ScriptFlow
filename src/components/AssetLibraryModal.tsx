import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  Image as ImageIcon,
  Loader2,
  Pin,
  Plus,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  collectAssetTagFacets,
  filterReferenceAssets,
  loadAssetSortMode,
  mergeAssetTags,
  removeAssetTag,
  saveAssetSortMode,
  sortReferenceAssetsByMode,
  triggerReferenceAssetDownload,
  useAssetLibrary,
  type AssetSortMode,
} from '../ui/assetLibrary.ts';
import {classifyLocalDropFile, formatByteSize} from '../ui/briefMedia.ts';
import {UI_LABELS} from '../ui/labels.ts';
import type {ReferenceAssetRecord} from '../ui/scriptLibraryDb.ts';
import {UI_TOKENS} from '../ui/tokens/ui.ts';
import type {ConfirmDialogRequest} from './ConfirmDialog.tsx';

export interface AssetLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  isConfirmDialogOpen?: boolean;
  onRequestConfirm: (request: ConfirmDialogRequest) => void;
  onToast?: (message: string) => void;
}

const AssetBlobPreview = memo(function AssetBlobPreview({
  blob,
  alt,
  className,
}: {
  blob: Blob;
  alt: string;
  className: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [blob]);

  if (!objectUrl) {
    return (
      <div className="flex h-full w-full items-center justify-center text-text-faint">
        <ImageIcon className="h-5 w-5" />
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
});

interface AssetLibraryCardProps {
  asset: ReferenceAssetRecord;
  onUpdateMeta: (
    id: string,
    patch: {label?: string; tags?: readonly string[]; pinned?: boolean}
  ) => Promise<unknown>;
  onDownload: (asset: ReferenceAssetRecord) => void;
  onInspect: (asset: ReferenceAssetRecord) => void;
  onRequestDelete: (asset: ReferenceAssetRecord) => void;
}

const AssetLibraryCard = memo(function AssetLibraryCard({
  asset,
  onUpdateMeta,
  onDownload,
  onInspect,
  onRequestDelete,
}: AssetLibraryCardProps) {
  const labels = UI_LABELS.assetLibrary;
  const [labelDraft, setLabelDraft] = useState(asset.label);
  const [tagDraft, setTagDraft] = useState('');

  useEffect(() => {
    setLabelDraft(asset.label);
  }, [asset.label]);

  const commitLabel = useCallback(() => {
    const trimmed = labelDraft.trim();
    if (!trimmed) {
      setLabelDraft(asset.label);
      return;
    }
    if (trimmed !== asset.label) {
      void onUpdateMeta(asset.id, {label: trimmed});
    }
  }, [asset.id, asset.label, labelDraft, onUpdateMeta]);

  const handleLabelKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      setLabelDraft(asset.label);
      event.currentTarget.blur();
    }
  };

  const commitNewTag = useCallback(() => {
    const trimmed = tagDraft.trim();
    if (!trimmed) return;
    const nextTags = mergeAssetTags(asset.tags, trimmed);
    setTagDraft('');
    if (
      nextTags.length !== asset.tags.length ||
      nextTags.some((tag, idx) => tag !== asset.tags[idx])
    ) {
      void onUpdateMeta(asset.id, {tags: nextTags});
    }
  }, [asset.id, asset.tags, onUpdateMeta, tagDraft]);

  const handleTagKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitNewTag();
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      setTagDraft('');
      event.currentTarget.blur();
    }
  };

  const handleRemoveTag = (tag: string) => {
    const nextTags = removeAssetTag(asset.tags, tag);
    void onUpdateMeta(asset.id, {tags: nextTags});
  };

  const metaParts: string[] = [];
  if (asset.width > 0 && asset.height > 0) {
    metaParts.push(`${asset.width}×${asset.height}`);
  }
  if (asset.sizeBytes > 0) {
    metaParts.push(formatByteSize(asset.sizeBytes));
  }

  const isPinned = Boolean(asset.pinned);

  return (
    <div
      className={`rounded-xl border p-2.5 flex flex-col gap-2 transition-colors ${
        isPinned
          ? 'border-amber-500/45 bg-amber-500/[0.04]'
          : 'border-border-main bg-surface-subtle/40'
      }`}
    >
      {/* Image Preview */}
      <div
        onClick={() => onInspect(asset)}
        title={labels.inspectTitle}
        className="group/preview relative h-36 w-full rounded-lg overflow-hidden border border-border-subtle bg-surface-muted flex items-center justify-center cursor-pointer"
      >
        <AssetBlobPreview
          blob={asset.blob}
          alt={asset.label}
          className="h-full w-full object-contain"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 group-hover/preview:bg-black/20 transition-colors"
        >
          <span className="opacity-0 group-hover/preview:opacity-100 transition-opacity flex h-7 w-7 items-center justify-center rounded-full bg-surface/90 border border-border-main text-text-main shadow-sm">
            <Eye className="h-3.5 w-3.5" />
          </span>
        </div>

        {/* Top-left Pin Toggle */}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            void onUpdateMeta(asset.id, {pinned: !isPinned});
          }}
          aria-label={isPinned ? labels.unpinAria(asset.label) : labels.pinAria(asset.label)}
          aria-pressed={isPinned}
          title={isPinned ? labels.unpinTitle : labels.pinTitle}
          className={`absolute top-1.5 left-1.5 z-10 rounded-md border p-1 transition-colors cursor-pointer ${
            isPinned
              ? 'border-amber-500/60 bg-amber-500/90 text-white shadow-sm'
              : 'bg-surface/90 border-border-main text-text-muted hover:text-amber-600 dark:hover:text-amber-400'
          }`}
        >
          <Pin className="h-3 w-3" />
        </button>

        {/* Top-right Actions: Download + Delete */}
        <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onDownload(asset);
            }}
            aria-label={labels.downloadAria(asset.label)}
            title={labels.downloadTitle}
            className="rounded-md bg-surface/90 border border-border-main p-1 text-text-muted hover:text-text-main transition-colors cursor-pointer"
          >
            <Download className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onRequestDelete(asset);
            }}
            aria-label={labels.deleteAria(asset.label)}
            title={labels.deleteTitle}
            className="rounded-md bg-surface/90 border border-border-main p-1 text-text-muted hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>

        {/* Bottom-left Short Hash & Metadata */}
        {metaParts.length > 0 && (
          <span className="absolute bottom-1.5 left-1.5 rounded border border-border-main bg-surface/90 px-1.5 py-0.5 font-mono text-[9px] text-text-muted">
            {metaParts.join(' · ')}
          </span>
        )}
      </div>

      {/* Inline Editable Label */}
      <input
        type="text"
        data-native-undo="true"
        value={labelDraft}
        onChange={(event) => setLabelDraft(event.target.value)}
        onBlur={commitLabel}
        onKeyDown={handleLabelKeyDown}
        placeholder={labels.labelPlaceholder}
        aria-label={labels.labelAria}
        className="w-full rounded-md border border-border-main bg-surface px-2 py-1 text-xs font-medium text-text-main placeholder-text-placeholder focus:outline-none focus:ring-1 focus:ring-border-main"
      />

      {/* Simple Tag Chips + Inline Add Input */}
      <div className="flex flex-wrap items-center gap-1">
        {asset.tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-md border border-border-main bg-surface px-1.5 py-0.5 text-[10px] font-medium text-text-body"
          >
            <span className="truncate max-w-[110px]">#{tag}</span>
            <button
              type="button"
              onClick={() => handleRemoveTag(tag)}
              aria-label={labels.removeTagAria(tag)}
              className="text-text-faint hover:text-text-main cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}
        <div className="flex items-center gap-1 flex-1 min-w-[90px]">
          <input
            type="text"
            data-native-undo="true"
            value={tagDraft}
            onChange={(event) => setTagDraft(event.target.value)}
            onKeyDown={handleTagKeyDown}
            onBlur={commitNewTag}
            placeholder={labels.tagInputPlaceholder}
            aria-label={labels.tagInputAria}
            className="w-full rounded-md border border-border-subtle bg-surface px-1.5 py-0.5 text-[10.5px] text-text-body placeholder-text-placeholder focus:border-border-main focus:outline-none"
          />
          {tagDraft.trim().length > 0 && (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={commitNewTag}
              aria-label={labels.tagInputAria}
              className="rounded border border-border-main bg-surface p-0.5 text-text-muted hover:text-text-main cursor-pointer shrink-0"
            >
              <Plus className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

function AssetLightbox({
  asset,
  onClose,
  onDownload,
}: {
  asset: ReferenceAssetRecord | null;
  onClose: () => void;
  onDownload: (asset: ReferenceAssetRecord) => void;
}) {
  const labels = UI_LABELS.assetLibrary;
  if (!asset) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={asset.label}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="bg-surface border border-border-main rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90dvh] flex flex-col overflow-hidden text-text-main">
        <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{asset.label}</div>
            <div className="font-mono text-[10px] text-text-muted truncate">
              {[
                asset.width > 0 && asset.height > 0 ? `${asset.width}×${asset.height}` : '',
                asset.sizeBytes > 0 ? formatByteSize(asset.sizeBytes) : '',
                `sha256:${asset.contentHash.slice(0, 12)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onDownload(asset)}
              className={`${UI_TOKENS.ai.pillButton} text-xs py-1 px-2.5`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{labels.downloadTitle}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={labels.closeAria}
              className={UI_TOKENS.button.iconClose}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-surface-muted/60 p-4 flex items-center justify-center overflow-auto">
          <AssetBlobPreview
            blob={asset.blob}
            alt={asset.label}
            className="max-h-[72dvh] max-w-full object-contain rounded-lg"
          />
        </div>
      </div>
    </div>
  );
}

export function AssetLibraryModal(props: AssetLibraryModalProps) {
  if (!props.isOpen) return null;
  return <AssetLibraryModalContent {...props} />;
}

function AssetLibraryModalContent({
  onClose,
  isConfirmDialogOpen = false,
  onRequestConfirm,
  onToast,
}: Omit<AssetLibraryModalProps, 'isOpen'>) {
  const labels = UI_LABELS.assetLibrary;
  const {assets, isLoading, importFiles, updateAssetMeta, deleteAsset} = useAssetLibrary(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<AssetSortMode>(() => loadAssetSortMode());
  const [dragActive, setDragActive] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    tone: 'info' | 'error';
    message: string;
  } | null>(null);
  const [inspectedAsset, setInspectedAsset] = useState<ReferenceAssetRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const tagFacets = useMemo(() => collectAssetTagFacets(assets), [assets]);
  const pinnedCount = useMemo(
    () => assets.reduce((count, item) => count + (item.pinned ? 1 : 0), 0),
    [assets]
  );

  useEffect(() => {
    if (selectedTag && !tagFacets.some((facet) => facet.tag === selectedTag)) {
      setSelectedTag(null);
    }
  }, [selectedTag, tagFacets]);

  useEffect(() => {
    if (pinnedOnly && pinnedCount === 0) {
      setPinnedOnly(false);
    }
  }, [pinnedOnly, pinnedCount]);

  const handleSortChange = useCallback((nextSort: AssetSortMode) => {
    setSortBy(nextSort);
    saveAssetSortMode(nextSort);
  }, []);

  const filteredAssets = useMemo(() => {
    const filtered = filterReferenceAssets(assets, searchQuery, selectedTag, {pinnedOnly});
    return sortReferenceAssetsByMode(filtered, {sortBy});
  }, [assets, searchQuery, selectedTag, pinnedOnly, sortBy]);

  const totalSizeBytes = useMemo(
    () => assets.reduce((sum, item) => sum + (item.sizeBytes || 0), 0),
    [assets]
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isConfirmDialogOpen) return;
      event.preventDefault();
      if (inspectedAsset) {
        setInspectedAsset(null);
      } else {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, inspectedAsset, isConfirmDialogOpen]);

  const handleImportFileList = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const imageFiles = files.filter((file) => classifyLocalDropFile(file) === 'inline_image');
      const skippedNonImages = files.length - imageFiles.length;

      if (imageFiles.length === 0) {
        setStatusNotice({
          tone: 'error',
          message: labels.nonImageSkippedNotice(skippedNonImages),
        });
        return;
      }

      setIsImporting(true);
      setStatusNotice(null);
      try {
        const result = await importFiles(imageFiles);
        const notes: string[] = [];

        if (result.created.length > 0) {
          notes.push(labels.importAddedSummary(result.created.length, result.duplicates.length));
        } else if (result.duplicates.length === 1) {
          notes.push(labels.importAllDuplicatesSingle(result.duplicates[0].label));
        } else if (result.duplicates.length > 1) {
          notes.push(labels.importAllDuplicatesMultiple(result.duplicates.length));
        }

        if (skippedNonImages > 0) {
          notes.push(labels.nonImageSkippedNotice(skippedNonImages));
        }
        if (result.failed.length > 0) {
          notes.push(result.failed.map((f) => `${f.fileName}: ${f.message}`).join(' · '));
        }

        if (notes.length > 0) {
          setStatusNotice({
            tone: result.failed.length > 0 && result.created.length === 0 ? 'error' : 'info',
            message: notes.join(' '),
          });
        }
      } finally {
        setIsImporting(false);
      }
    },
    [importFiles, labels]
  );

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!dragActive) setDragActive(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    if (event.dataTransfer?.files?.length) {
      void handleImportFileList(event.dataTransfer.files);
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      void handleImportFileList(files);
    }
    event.target.value = '';
  };

  const handleDownloadAsset = useCallback(
    (asset: ReferenceAssetRecord) => {
      const filename = triggerReferenceAssetDownload(asset);
      onToast?.(labels.downloadedToast(filename));
    },
    [labels, onToast]
  );

  const handleRequestDeleteAsset = useCallback(
    (asset: ReferenceAssetRecord) => {
      onRequestConfirm({
        title: labels.deleteConfirmTitle,
        description: labels.deleteConfirmMessage(asset.label),
        confirmLabel: labels.deleteConfirmAction,
        tone: 'danger',
        onConfirm: () => {
          setInspectedAsset((prev) => (prev?.id === asset.id ? null : prev));
          void deleteAsset(asset.id);
        },
      });
    },
    [deleteAsset, labels, onRequestConfirm]
  );

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={labels.dialogAria}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !inspectedAsset && !isConfirmDialogOpen) {
            onClose();
          }
        }}
        className={UI_TOKENS.modal.overlay}
      >
        <div className="bg-surface w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden border border-border-main text-text-main flex flex-col max-h-[88dvh]">
          {/* Header */}
          <div className={UI_TOKENS.modal.header}>
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border-main bg-surface text-text-main"
              >
                <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-[15px] font-bold tracking-tight text-text-main">
                  {labels.title}
                </h2>
                <p className="text-[11px] text-text-muted truncate">{labels.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline font-mono text-[11px] text-text-muted">
                {labels.countSummary(
                  assets.length,
                  totalSizeBytes > 0 ? formatByteSize(totalSizeBytes) : ''
                )}
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isImporting}
                aria-label={labels.uploadAria}
                className={`${UI_TOKENS.button.primary} !py-1.5 !px-3 !text-xs inline-flex items-center gap-1.5`}
              >
                {isImporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{labels.uploadButton}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={labels.closeAria}
                className={UI_TOKENS.button.iconClose}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto auteur-pane-scroll px-5 py-4 space-y-4">
            {/* Compact Drag-and-Drop Bar */}
            <div
              role="button"
              tabIndex={0}
              aria-label={labels.dropzoneAria}
              onDragEnter={handleDragOver}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-xl border border-dashed px-3 py-2 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                dragActive
                  ? 'border-text-main bg-surface-muted'
                  : 'border-border-main bg-surface-subtle/50 hover:border-text-muted hover:bg-surface-subtle'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*"
                onChange={handleFileInputChange}
                className="hidden"
              />
              <div className="flex items-center gap-2.5 min-w-0">
                {isImporting ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-text-muted" />
                ) : (
                  <Upload className="h-4 w-4 shrink-0 text-text-faint" />
                )}
                <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-xs font-medium text-text-main">{labels.dropzoneTitle}</span>
                  <span className="text-[11px] text-text-faint truncate">
                    {labels.dropzoneSubtitle}
                  </span>
                </div>
              </div>
              <span className="rounded-md border border-border-main bg-surface px-2 py-0.5 text-[11px] font-medium text-text-body shrink-0">
                {labels.dropzoneBrowseButton}
              </span>
            </div>

            {/* Status / Deduplication Notice */}
            {statusNotice && (
              <div
                role={statusNotice.tone === 'error' ? 'alert' : 'status'}
                className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                  statusNotice.tone === 'error'
                    ? 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
                    : 'border-border-main bg-surface-subtle text-text-body'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {statusNotice.tone === 'error' ? (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-500" />
                  )}
                  <span>{statusNotice.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStatusNotice(null)}
                  aria-label={labels.dismissNoticeAria}
                  className="p-0.5 opacity-80 hover:opacity-100 cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Search, Sort & Tag Filter Bar */}
            {assets.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-faint" />
                    <input
                      type="text"
                      data-native-undo="true"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder={labels.searchPlaceholder}
                      aria-label={labels.searchAria}
                      className={`${UI_TOKENS.input.field} !pl-8 !pr-8 !py-1.5 !text-xs`}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label={labels.clearSearchAria}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-text-faint hover:text-text-main cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div
                    role="group"
                    aria-label={labels.sortGroupAria}
                    className="inline-flex items-center rounded-lg border border-border-main bg-surface-subtle p-0.5 shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => handleSortChange('recent')}
                      title={labels.sortRecentTitle}
                      aria-pressed={sortBy === 'recent'}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        sortBy === 'recent'
                          ? 'bg-btn-primary-bg text-btn-primary-text shadow-xs'
                          : 'text-text-muted hover:text-text-main'
                      }`}
                    >
                      {labels.sortRecent}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSortChange('label')}
                      title={labels.sortLabelTitle}
                      aria-pressed={sortBy === 'label'}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        sortBy === 'label'
                          ? 'bg-btn-primary-bg text-btn-primary-text shadow-xs'
                          : 'text-text-muted hover:text-text-main'
                      }`}
                    >
                      {labels.sortLabel}
                    </button>
                  </div>
                </div>

                {(tagFacets.length > 0 || pinnedCount > 0) && (
                  <div
                    role="group"
                    aria-label={labels.tagFilterGroupAria}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <Tag className="h-3 w-3 text-text-faint shrink-0 mr-0.5" />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTag(null);
                        setPinnedOnly(false);
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        selectedTag === null && !pinnedOnly
                          ? 'border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text'
                          : 'border-border-main bg-surface text-text-muted hover:text-text-main'
                      }`}
                    >
                      {labels.allTagsFilter} ({assets.length})
                    </button>
                    {pinnedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setPinnedOnly((prev) => !prev)}
                        aria-label={labels.pinnedFilterAria}
                        aria-pressed={pinnedOnly}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          pinnedOnly
                            ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'border-border-main bg-surface text-text-muted hover:text-text-main'
                        }`}
                      >
                        <Pin className="h-3 w-3" />
                        <span>
                          {labels.pinnedFilter} ({pinnedCount})
                        </span>
                      </button>
                    )}
                    {tagFacets.map((facet) => (
                      <button
                        key={facet.tag}
                        type="button"
                        onClick={() =>
                          setSelectedTag((prev) => (prev === facet.tag ? null : facet.tag))
                        }
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          selectedTag === facet.tag
                            ? 'border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text'
                            : 'border-border-main bg-surface text-text-muted hover:text-text-main'
                        }`}
                      >
                        #{facet.tag} ({facet.count})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Grid or Empty State */}
            {isLoading ? (
              <div className="py-14 flex items-center justify-center gap-2 text-xs text-text-muted">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{labels.loadingText}</span>
              </div>
            ) : assets.length === 0 ? (
              <div className="py-12 px-4 rounded-xl border border-dashed border-border-main bg-surface-subtle/30 text-center space-y-2">
                <ImageIcon className="h-7 w-7 mx-auto text-text-faint" />
                <div className="text-sm font-semibold text-text-main">{labels.emptyTitle}</div>
                <p className="text-xs text-text-muted max-w-md mx-auto">{labels.emptyDesc}</p>
              </div>
            ) : filteredAssets.length === 0 ? (
              <div className="py-10 px-4 rounded-xl border border-border-subtle bg-surface-subtle/30 text-center space-y-1.5">
                <div className="text-sm font-semibold text-text-main">
                  {labels.emptyFilteredTitle}
                </div>
                <p className="text-xs text-text-muted">{labels.emptyFilteredDesc}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {filteredAssets.map((asset) => (
                  <AssetLibraryCard
                    key={asset.id}
                    asset={asset}
                    onUpdateMeta={updateAssetMeta}
                    onDownload={handleDownloadAsset}
                    onInspect={setInspectedAsset}
                    onRequestDelete={handleRequestDeleteAsset}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-border-subtle bg-surface-subtle flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-text-faint">{labels.footerHint}</span>
            <button type="button" onClick={onClose} className={UI_TOKENS.button.primary}>
              {labels.doneButton}
            </button>
          </div>
        </div>
      </div>

      <AssetLightbox
        asset={inspectedAsset}
        onClose={() => setInspectedAsset(null)}
        onDownload={handleDownloadAsset}
      />
    </>
  );
}
