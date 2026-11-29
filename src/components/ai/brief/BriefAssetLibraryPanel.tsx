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
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  collectAssetTagFacets,
  filterReferenceAssets,
  referenceAssetToBriefDraft,
  triggerReferenceAssetDownload,
  useAssetLibrary,
} from '../../../ui/assetLibrary.ts';
import {classifyLocalDropFile, formatByteSize} from '../../../ui/briefMedia.ts';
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
  const {assets, isLoading, importFiles} = useAssetLibrary(isOpen);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [panelNotice, setPanelNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const tagFacets = useMemo(() => collectAssetTagFacets(assets), [assets]);

  useEffect(() => {
    if (selectedTag && !tagFacets.some((facet) => facet.tag === selectedTag)) {
      setSelectedTag(null);
    }
  }, [selectedTag, tagFacets]);

  const filteredAssets = useMemo(
    () => filterReferenceAssets(assets, searchQuery, selectedTag),
    [assets, searchQuery, selectedTag]
  );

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

  return (
    <div className="rounded-xl border border-border-main bg-surface-subtle/50 p-3 space-y-2.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ImageIcon className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          <span className="text-[11px] font-semibold text-text-main truncate">
            {labels.assetLibraryPanelTitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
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
          className="flex items-center justify-between gap-2 rounded-lg border border-border-main bg-surface px-2.5 py-1.5 text-[11px] text-text-body"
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

      {/* Search + Tag Filters */}
      {assets.length > 0 && (
        <div className="space-y-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-text-faint" />
            <input
              type="text"
              data-native-undo="true"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={labels.assetLibrarySearchPlaceholder}
              aria-label={labels.assetLibrarySearchAria}
              className={`${UI_TOKENS.input.field} !pl-7 !pr-7 !py-1 !text-[11px]`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={assetLabels.clearSearchAria}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-faint hover:text-text-main cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {tagFacets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  selectedTag === null
                    ? 'border-btn-primary-bg bg-btn-primary-bg text-btn-primary-text'
                    : 'border-border-main bg-surface text-text-muted hover:text-text-main'
                }`}
              >
                {assetLabels.allTagsFilter}
              </button>
              {tagFacets.map((facet) => (
                <button
                  key={facet.tag}
                  type="button"
                  onClick={() =>
                    setSelectedTag((prev) => (prev === facet.tag ? null : facet.tag))
                  }
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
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

      {/* Asset List */}
      {isLoading ? (
        <div className="py-4 flex items-center justify-center gap-1.5 text-[11px] text-text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{labels.assetLibraryLoading}</span>
        </div>
      ) : assets.length === 0 ? (
        <p className="py-3 text-center text-[11px] text-text-muted">{labels.assetLibraryEmpty}</p>
      ) : filteredAssets.length === 0 ? (
        <p className="py-3 text-center text-[11px] text-text-muted">
          {labels.assetLibraryEmptyFiltered}
        </p>
      ) : (
        <div className="max-h-56 overflow-y-auto auteur-pane-scroll grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-0.5">
          {filteredAssets.map((asset) => {
            const isAttached = attachedHashes.has(asset.contentHash);
            const isBusy = attachingId === asset.id;
            return (
              <div
                key={asset.id}
                className="flex items-center gap-2 rounded-lg border border-border-main bg-surface p-1.5"
              >
                <div className="h-11 w-11 shrink-0 rounded-md overflow-hidden border border-border-subtle bg-surface-muted flex items-center justify-center">
                  <MiniBlobThumb blob={asset.blob} alt={asset.label} />
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-medium text-text-main truncate">{asset.label}</div>
                  <div className="flex flex-wrap items-center gap-1 text-[9.5px] text-text-faint">
                    {asset.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-surface-subtle px-1 py-0 text-text-muted"
                      >
                        #{tag}
                      </span>
                    ))}
                    {asset.sizeBytes > 0 && (
                      <span className="font-mono">{formatByteSize(asset.sizeBytes)}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => triggerReferenceAssetDownload(asset)}
                    aria-label={labels.assetLibraryDownloadAria(asset.label)}
                    title={assetLabels.downloadTitle}
                    className="rounded-md border border-border-subtle p-1 text-text-faint hover:text-text-main hover:border-border-main transition-colors cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                  </button>

                  {isAttached ? (
                    <span className="inline-flex items-center gap-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <Check className="h-2.5 w-2.5" />
                      <span>{labels.assetLibraryAttachedBadge}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAttachAsset(asset)}
                      className="inline-flex items-center gap-0.5 rounded-md border border-border-main bg-surface-subtle px-2 py-1 text-[10.5px] font-medium text-text-main hover:bg-surface-muted transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      ) : (
                        <Plus className="h-2.5 w-2.5" />
                      )}
                      <span>{labels.assetLibraryAttachButton}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
