import {useCallback, useMemo, useRef, useState} from 'react';
import {
  buildBriefSummaryBadge,
  EMPTY_DRAFT_BRIEF,
  formatSceneBriefContext,
  getBriefReferenceHandles,
  getNextReferenceHandle,
  hasDraftBriefContent,
  isDraftBriefActive,
  type DraftBriefState,
  type ReferenceEntry,
} from '../../../ui/aiAssistant.ts';
import {
  findDuplicateBriefEntryByHash,
  rehydrateBriefReferencesFromAssetLibrary,
} from '../../../ui/assetLibrary.ts';
import type {NewReferenceEntryDraft} from '../../AiBriefModal.tsx';

const EMPTY_REFERENCE_HANDLES: readonly string[] = [];

export type ReferenceEntryPatch = Partial<
  Pick<ReferenceEntry, 'handle' | 'label' | 'note' | 'assetId' | 'contentHash' | 'attachment'>
>;

export interface AiBriefController {
  brief: DraftBriefState;
  isBriefOpen: boolean;
  setIsBriefOpen: (open: boolean) => void;
  briefHasContent: boolean;
  briefIsActive: boolean;
  referenceHandles: readonly string[];
  activeReferenceHandles: readonly string[];
  activeBriefContext: string | undefined;
  briefSummaryLabel: string | undefined;
  handleAddReference: () => void;
  handleAddReferenceEntry: (draft: NewReferenceEntryDraft) => void;
  handleUpdateReference: (refId: string, patch: ReferenceEntryPatch) => void;
  handleRemoveReference: (refId: string) => void;
  handleClearBrief: () => void;
  handleSetBriefEnabled: (enabled: boolean) => void;
  handleUpdateBriefSpecs: (specs: string) => void;
  handleUpdateBriefSubtext: (subtext: string) => void;
  replaceBrief: (nextBrief: DraftBriefState) => void;
  resetBrief: () => void;
}

export function useAiBriefController(): AiBriefController {
  const [brief, setBrief] = useState<DraftBriefState>(EMPTY_DRAFT_BRIEF);
  const [isBriefOpen, setIsBriefOpen] = useState<boolean>(false);
  const replaceNonceRef = useRef<number>(0);

  const briefHasContent = useMemo(() => hasDraftBriefContent(brief), [brief]);
  const briefIsActive = useMemo(() => isDraftBriefActive(brief), [brief]);
  const referenceHandles = useMemo(() => getBriefReferenceHandles(brief), [brief]);
  const activeReferenceHandles = briefIsActive ? referenceHandles : EMPTY_REFERENCE_HANDLES;
  const activeBriefContext = useMemo(() => formatSceneBriefContext(brief), [brief]);
  const briefSummaryLabel = useMemo(() => buildBriefSummaryBadge(brief), [brief]);

  const handleAddReference = useCallback(() => {
    setBrief((prev) => ({
      ...prev,
      references: [
        ...prev.references,
        {
          id: `ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          handle: getNextReferenceHandle(prev.references, 'text'),
          kind: 'text',
          label: '',
          note: '',
        },
      ],
    }));
  }, []);

  const handleAddReferenceEntry = useCallback((draft: NewReferenceEntryDraft) => {
    setBrief((prev) => {
      const draftHash = draft.contentHash ?? draft.attachment?.contentHash;
      if (draftHash && findDuplicateBriefEntryByHash(prev.references, draftHash)) {
        return prev;
      }
      return {
        ...prev,
        references: [
          ...prev.references,
          {
            id: `ref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            handle: getNextReferenceHandle(prev.references, draft.kind),
            kind: draft.kind,
            label: draft.label,
            note: draft.note ?? '',
            ...(draft.assetId ? {assetId: draft.assetId} : {}),
            ...(draftHash ? {contentHash: draftHash} : {}),
            ...(draft.attachment ? {attachment: draft.attachment} : {}),
          },
        ],
      };
    });
  }, []);

  const handleUpdateReference = useCallback((refId: string, patch: ReferenceEntryPatch) => {
    setBrief((prev) => ({
      ...prev,
      references: prev.references.map((entry) =>
        entry.id === refId ? {...entry, ...patch} : entry
      ),
    }));
  }, []);

  const handleRemoveReference = useCallback((refId: string) => {
    setBrief((prev) => {
      const target = prev.references.find((entry) => entry.id === refId);
      if (target?.attachment?.localMediaUrl) {
        URL.revokeObjectURL(target.attachment.localMediaUrl);
      }
      return {
        ...prev,
        references: prev.references.filter((entry) => entry.id !== refId),
      };
    });
  }, []);

  const handleClearBrief = useCallback(() => {
    replaceNonceRef.current += 1;
    setBrief((prev) => {
      for (const entry of prev.references) {
        if (entry.attachment?.localMediaUrl) {
          URL.revokeObjectURL(entry.attachment.localMediaUrl);
        }
      }
      return EMPTY_DRAFT_BRIEF;
    });
  }, []);

  const handleSetBriefEnabled = useCallback((enabled: boolean) => {
    setBrief((prev) => ({...prev, enabled}));
  }, []);

  const handleUpdateBriefSpecs = useCallback((specs: string) => {
    setBrief((prev) => ({...prev, specs}));
  }, []);

  const handleUpdateBriefSubtext = useCallback((subtext: string) => {
    setBrief((prev) => ({...prev, subtext}));
  }, []);

  const replaceBrief = useCallback((nextBrief: DraftBriefState) => {
    const nonce = ++replaceNonceRef.current;
    const normalized: DraftBriefState = {
      enabled: nextBrief.enabled !== false,
      references: Array.isArray(nextBrief.references) ? nextBrief.references : [],
      specs: typeof nextBrief.specs === 'string' ? nextBrief.specs : '',
      subtext: typeof nextBrief.subtext === 'string' ? nextBrief.subtext : '',
    };

    setBrief((prev) => {
      for (const entry of prev.references) {
        if (entry.attachment?.localMediaUrl) {
          URL.revokeObjectURL(entry.attachment.localMediaUrl);
        }
      }
      return normalized;
    });
    setIsBriefOpen(false);

    const needsRehydration = normalized.references.some(
      (ref) => !ref.attachment && (Boolean(ref.assetId) || Boolean(ref.contentHash))
    );
    if (needsRehydration) {
      void rehydrateBriefReferencesFromAssetLibrary(normalized)
        .then(({brief: hydratedBrief, rehydratedCount}) => {
          if (rehydratedCount === 0 || replaceNonceRef.current !== nonce) return;
          const hydratedById = new Map(hydratedBrief.references.map((item) => [item.id, item]));
          setBrief((current) => ({
            ...current,
            references: current.references.map((entry) => {
              if (entry.attachment) return entry;
              const restored = hydratedById.get(entry.id);
              return restored?.attachment
                ? {
                    ...entry,
                    assetId: restored.assetId ?? entry.assetId,
                    contentHash: restored.contentHash ?? entry.contentHash,
                    attachment: restored.attachment,
                    omittedAttachmentTag: undefined,
                  }
                : entry;
            }),
          }));
        })
        .catch(() => {
          // Keep omittedAttachmentTag gracefully if IndexedDB lookup fails
        });
    }
  }, []);

  const resetBrief = useCallback(() => {
    handleClearBrief();
    setIsBriefOpen(false);
  }, [handleClearBrief]);

  return {
    brief,
    isBriefOpen,
    setIsBriefOpen,
    briefHasContent,
    briefIsActive,
    referenceHandles,
    activeReferenceHandles,
    activeBriefContext,
    briefSummaryLabel,
    handleAddReference,
    handleAddReferenceEntry,
    handleUpdateReference,
    handleRemoveReference,
    handleClearBrief,
    handleSetBriefEnabled,
    handleUpdateBriefSpecs,
    handleUpdateBriefSubtext,
    replaceBrief,
    resetBrief,
  };
}
