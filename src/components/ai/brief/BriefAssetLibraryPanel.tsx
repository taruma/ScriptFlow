import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Pin,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  collectAssetTagFacets,
  filterReferenceAssets,
  loadAssetSortMode,
  referenceAssetToBriefDraft,
  saveAssetSortMode,
  sortReferenceAssetsByMode,
  triggerReferenceAssetDownload,
  useAssetLibrary,
  type AssetSortMode,
} from '../../../ui/assetLibrary.ts';
import {classifyLocalDropFile} from '../../../ui/briefMedia.ts';
import {UI_LABELS} from '../../../ui/labels.ts';
import type {ReferenceAssetRecord} from '../../../ui/scriptLibraryDb.ts';
import {UI_TOKENS} from '../../../ui/tokens/ui.ts';
import type {NewReferenceEntryDraft} from './briefHelpers.ts';

export interface BriefAssetLibraryPanelProps {
  isOpen: boolean;
  attachedHashes: ReadonlySet<string>;
  onClosePanel: () => void;
  onAddReferenceEntry: (draft: NewReferenceEntryDraft) => void;
  onDuplicateNotice?: (message: string) => void;
  onOpenAssetLibraryModal?: () => void;
}

const MiniBlobThumb = memo(function MiniBlobThumb({blob, alt}: {blob: Blob; alt: string}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const nextUrl = URL.createObjectURL(blob);
    setUrl(nextUrl);
    return () => {
      URL.revokeObjectURL(nextUrl);
    };
  }, [blob]);

  if (!url) {
    return <ImageIcon className="h-4 w-4 text-text-faint" />;
  }
  return <img src={url} alt={alt} className="h-full w-full object-cover" />;
});

export function BriefAssetLibraryPanel({
  isOpen,
  attachedHashes,
  onClosePanel,
  onAddReferenceEntry,
  onDuplicateNotice,
  onOpenAssetLibraryModal,
}: BriefAssetLibraryPanelProps) {
  const labels = UI_LABELS.ai.briefTray;
  const assetLabels = UI_LABELS.assetLibrary;
  const {assets, isLoading, importFiles, updateAssetMeta} = useAssetLibrary(isOpen);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<AssetSortMode>(() => loadAssetSortMode());
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [panelNotice, setPanelNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const tagFacets = useMemo(() => collectAssetTagFacets(assets), [assets]);
  const pinnedCount = useMemo(
    () => assets.reduce((count, asset) => count + (asset.pinned ? 1 : 0), 0),
    [assets]
  );
  const attachedCount = useMemo(
    () =>
      assets.reduce(
        (count, asset) => count + (attachedHashes.has(asset.contentHash) ? 1 : 0),
        0
      ),
    [assets, attachedHashes]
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

  const visibleAssets = useMemo(() => {
    const filtered = filterReferenceAssets(assets, searchQuery, selectedTag, {pinnedOnly});
    return sortReferenceAssetsByMode(filtered, {sortBy, attachedHashes});
  }, [assets, searchQuery, selectedTag, pinnedOnly, sortBy, attachedHashes]);

  const handleAttachAsset = useCallback(
    async (asset: ReferenceAssetRecord) => {
      if (attachedHashes.has(asset.contentHash)) {
        onDuplicateNotice?.(labels.duplicateInBriefSingle('', asset.label));
        return;
      }
      setAttachingId(asset.id);
      try {
        const draft = await referenceAssetToBriefDraft(asset);
        onAddReferenceEntry(draft);
      } finally {
        setAttachingId((prev) => (prev === asset.id ? null : prev));
      }
    },
    [attachedHashes, labels, onAddReferenceEntry, onDuplicateNotice]
  );

  const handleTogglePin = useCallback(
    (asset: ReferenceAssetRecord) => {
      void updateAssetMeta(asset.id, {pinned: !asset.pinned});
    },
    [updateAssetMeta]
  );

  const handleUploadChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    if (files.length === 0) return;

    const imageFiles = files.filter((file) => classifyLocalDropFile(file) === 'inline_image');
    if (imageFiles.length === 0) {
      setPanelNotice(assetLabels.nonImageSkippedNotice(files.length));
      return;
    }

    setIsUploading(true);
    setPanelNotice(null);
    try {
      const result = await importFiles(imageFiles);
      if (result.created.length > 0) {
        setPanelNotice(
          assetLabels.importAddedSummary(result.created.length, result.duplicates.length)
        );
      } else if (result.duplicates.length === 1) {
        setPanelNotice(assetLabels.importAllDuplicatesSingle(result.duplicates[0].label));
      } else if (result.duplicates.length > 1) {
        setPanelNotice(assetLabels.importAllDuplicatesMultiple(result.duplicates.length));
      }
    } finally {
      setIsUploading(false);
    }
  };

  if (!isOpen) return null;

  const showFilterChips = tagFacets.length > 0 || pinnedCount > 0;

  return (
    <div className="rounded-xl border border-border-main bg-surface-subtle/50 p-2.5 space-y-2">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <ImageIcon className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          <span className="text-[11px] font-semibold text-text-main truncate">
            {labels.assetLibraryPanelTitle}
          </span>
          {attachedCount > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0 text-[9.5px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
              <Check className="h-2.5 w-2.5" />
              <span>{labels.assetLibraryAttachedCount(attachedCount)}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => void handleUploadChange(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            aria-label={labels.assetLibraryUploadAria}
            className={`${UI_TOKENS.ai.pillButton} text-[10.5px] py-0.5 px-2`}
          >
            {isUploading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Upload className="h-3 w-3" />
            )}
            <span>{labels.assetLibraryUploadButton}</span>
          </button>

          {onOpenAssetLibraryModal && (
            <button
              type="button"
              onClick={onOpenAssetLibraryModal}
              aria-label={labels.assetLibraryManageAria}
              className={`${UI_TOKENS.ai.pillButton} text-[10.5px] py-0.5 px-2`}
            >
              <ExternalLink className="h-3 w-3" />
              <span>{labels.assetLibraryManageButton}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClosePanel}
            aria-label={labels.filesApiCloseButton}
            className="rounded-md p-1 text-text-faint hover:text-text-main cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {panelNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-border-main bg-surface px-2.5 py-1 text-[11px] text-text-body"
        >
          <span>{panelNotice}</span>
          <button
            type="button"
            onClick={() => setPanelNotice(null)}
            aria-label={labels.dismissNoticeAria}
            className="text-text-faint hover:text-text-main cursor-pointer shrink-0"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Compact Search + Sort + Filter Chips */}
      {assets.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-text-faint" />
              <input
                type="text"
                data-native-undo="true"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={labels.assetLibrarySearchPlaceholder}
                aria-label={labels.assetLibrarySearchAria}
                className={`${UI_TOKENS.input.field} !pl-6 !pr-6 !py-0.5 !text-[11px]`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={assetLabels.clearSearchAria}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-text-faint hover:text-text-main cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label={assetLabels.sortGroupAria}
              className="inline-flex items-center rounded-md border border-border-main bg-surface p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSortChange('recent')}
                title={assetLabels.sortRecentTitle}
                aria-pressed={sortBy === 'recent'}
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  sortBy === 'recent'
                    ? 'bg-btn-primary-bg text-btn-primary-text'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                {assetLabels.sortRecent}
              </button>
              <button
                type="button"
                onClick={() => handleSortChange('label')}
                title={assetLabels.sortLabelTitle}
                aria-pressed={sortBy === 'label'}
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  sortBy === 'label'
                    ? 'bg-btn-primary-bg text-btn-primary-text'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                {assetLabels.sortLabel}
              </button>
            </div>
          </div>

          {showFilterChips && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedTag(null);
                  setPinnedOnly(false);
                }}
                className={`rounded border px-1.5 py-0 text-[10px] font-medium transition-colors cursor-pointer ${
                  selectedTag === null && !pinnedOnly
                    ? 'border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text'
                    : 'border-border-main bg-surface text-text-muted hover:text-text-main'
                }`}
              >
                {assetLabels.allTagsFilter}
              </button>
              {pinnedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setPinnedOnly((prev) => !prev)}
                  aria-label={assetLabels.pinnedFilterAria}
                  aria-pressed={pinnedOnly}
                  className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0 text-[10px] font-medium transition-colors cursor-pointer ${
                    pinnedOnly
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'border-border-main bg-surface text-text-muted hover:text-text-main'
                  }`}
                >
                  <Pin className="h-2.5 w-2.5" />
                  <span>
                    {assetLabels.pinnedFilter} ({pinnedCount})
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
                  className={`rounded border px-1.5 py-0 text-[10px] font-medium transition-colors cursor-pointer ${
                    selectedTag === facet.tag
                      ? 'border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text'
                      : 'border-border-main bg-surface text-text-muted hover:text-text-main'
                  }`}
                >
                  #{facet.tag}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compact Visual Tile Grid (Attached first -> Pinned -> Active Sort) */}
      {isLoading ? (
        <div className="py-3 flex items-center justify-center gap-1.5 text-[11px] text-text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{labels.assetLibraryLoading}</span>
        </div>
      ) : assets.length === 0 ? (
        <p className="py-2.5 text-center text-[11px] text-text-muted">{labels.assetLibraryEmpty}</p>
      ) : visibleAssets.length === 0 ? (
        <p className="py-2.5 text-center text-[11px] text-text-muted">
          {labels.assetLibraryEmptyFiltered}
        </p>
      ) : (
        <div className="max-h-56 overflow-y-auto auteur-pane-scroll grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-1.5 pr-0.5">
          {visibleAssets.map((asset) => {
            const isAttached = attachedHashes.has(asset.contentHash);
            const isPinned = Boolean(asset.pinned);
            const isBusy = attachingId === asset.id;
            const tileTooltip = isAttached
              ? labels.assetLibraryTileAttachedTitle(asset.label, asset.tags)
              : labels.assetLibraryTileAttachTitle(asset.label, asset.tags);

            return (
              <div
                key={asset.id}
                className={`group/tile relative rounded-lg border bg-surface overflow-hidden transition-colors ${
                  isAttached
                    ? 'border-emerald-500/60 ring-1 ring-emerald-500/20'
                    : 'border-border-main hover:border-text-muted'
                }`}
              >
                {/* Clickable Tile Surface */}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleAttachAsset(asset)}
                  aria-label={labels.assetLibraryAttachAria(asset.label)}
                  title={tileTooltip}
                  className="block w-full text-left cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-text-main"
                >
                  <div className="relative h-[68px] w-full bg-surface-muted overflow-hidden flex items-center justify-center">
                    <MiniBlobThumb blob={asset.blob} alt={asset.label} />

                    {isBusy && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                        <Loader2 className="h-4 w-4 animate-spin text-white" />
                      </div>
                    )}

                    {/* Top-right Attached Badge */}
                    {isAttached && (
                      <span
                        title={labels.assetLibraryAttachedBadge}
                        className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm"
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div className="px-1.5 py-1 bg-surface border-t border-border-subtle">
                    <div className="text-[10.5px] font-medium leading-tight text-text-main truncate">
                      {asset.label}
                    </div>
                  </div>
                </button>

                {/* Top-left Pin Toggle (always visible when pinned; hover/focus revealed otherwise) */}
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleTogglePin(asset);
                  }}
                  aria-label={
                    isPinned ? assetLabels.unpinAria(asset.label) : assetLabels.pinAria(asset.label)
                  }
                  aria-pressed={isPinned}
                  title={isPinned ? assetLabels.unpinTitle : assetLabels.pinTitle}
                  className={`absolute top-1 left-1 z-10 rounded-md border p-0.5 transition-opacity cursor-pointer ${
                    isPinned
                      ? 'border-amber-500/60 bg-amber-500/90 text-white opacity-100 shadow-sm'
                      : 'border-border-main bg-surface/90 text-text-muted hover:text-text-main opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100'
                  }`}
                >
                  <Pin className="h-2.5 w-2.5" />
                </button>

                {/* Bottom-right Hover Download Action (above caption strip) */}
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    triggerReferenceAssetDownload(asset);
                  }}
                  aria-label={labels.assetLibraryDownloadAria(asset.label)}
                  title={assetLabels.downloadTitle}
                  className="absolute right-1 bottom-[24px] z-10 rounded-md border border-border-main bg-surface/90 p-0.5 text-text-muted hover:text-text-main opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                >
                  <Download className="h-2.5 w-2.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
