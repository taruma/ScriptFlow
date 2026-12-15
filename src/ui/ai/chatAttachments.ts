import type {AgentMediaAttachment} from '../../services/geminiInteractions.ts';
import {formatByteSize, MAX_INLINE_TEXT_BYTES} from '../briefMedia.ts';
import {isReferenceAttachmentExpired} from './draftBrief.ts';
import type {
  AiChatMessage,
  ChatMessageAttachment,
  ReferenceAttachment,
  ReferenceEntry,
  SkippedCloudFileNotice,
  StagedComposerAttachment,
} from './types.ts';

export const TEXT_SECTION_PRESET_TAGS = [
  'screenplay',
  'outline',
  'dialogue',
  'notes',
  'reference_script',
] as const;

export const RESERVED_SECTION_TAGS = new Set<string>([
  'live_editor_state',
  'scene_brief',
  'turn_directive',
  'prior_session_recap',
  'auteur_script',
  'system',
  'instructions',
  'user_input',
]);

const MAX_SECTION_TAG_LENGTH = 40;

/**
 * Normalizes a user-typed section name into a valid XML tag identifier (`[a-z_][a-z0-9_-]*`).
 */
export function normalizeSectionTag(raw: string): string {
  const stripped = raw
    .trim()
    .replace(/^[</\s]+|[>/\s]+$/g, '')
    .toLowerCase();
  if (!stripped) return '';
  let normalized = stripped
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');
  if (!normalized) return '';
  if (/^[0-9]/.test(normalized)) {
    normalized = `section_${normalized}`;
  }
  return normalized.slice(0, MAX_SECTION_TAG_LENGTH);
}

/**
 * Validates and normalizes an XML section tag, rejecting empty strings and ScriptFlow-reserved tags.
 */
export function validateSectionTag(
  raw: string
): {valid: true; tag: string} | {valid: false; tag: string; error: 'empty' | 'reserved'} {
  const tag = normalizeSectionTag(raw);
  if (!tag) {
    return {valid: false, tag: '', error: 'empty'};
  }
  if (RESERVED_SECTION_TAGS.has(tag)) {
    return {valid: false, tag, error: 'reserved'};
  }
  return {valid: true, tag};
}

/**
 * Computes the exact UTF-8 byte length of a text section.
 */
export function getUtf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function isPersistableRemotePreviewUrl(url?: string): boolean {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

/**
 * Converts a persisted/ready `ChatMessageAttachment` into an Interactions API `AgentMediaAttachment`
 * (`origin: 'message'`), returning `null` if stripped/omitted or past its Files API 48h expiration.
 */
export function toAgentMediaAttachmentFromChat(
  item: ChatMessageAttachment,
  nowMs: number = Date.now()
): AgentMediaAttachment | null {
  const att = item.attachment;
  if (!att || item.omitted) return null;
  if (isReferenceAttachmentExpired(att, nowMs)) return null;

  const sectionTag = (att.sectionTag || item.sectionTag)?.trim();

  return {
    origin: 'message',
    handle: '',
    label: item.label.trim() || item.fileName?.trim() || '',
    kind: item.kind,
    source: att.source,
    mimeType: att.mimeType,
    ...(att.fileName || item.fileName ? {fileName: att.fileName || item.fileName} : {}),
    ...(att.inlineBase64 ? {inlineBase64: att.inlineBase64} : {}),
    ...(typeof att.inlineText === 'string' ? {inlineText: att.inlineText} : {}),
    ...(sectionTag ? {sectionTag} : {}),
    ...(att.uri ? {uri: att.uri} : {}),
    ...(att.expirationTime ? {expirationTime: att.expirationTime} : {}),
    ...(att.uploadedByKeyFingerprint
      ? {uploadedByKeyFingerprint: att.uploadedByKeyFingerprint}
      : {}),
    ...(att.processingMode ? {processingMode: att.processingMode} : {}),
    fingerprint: att.fingerprint,
  };
}

export function isAgentAttachmentExpired(
  att: Pick<AgentMediaAttachment, 'source' | 'expirationTime'>,
  nowMs: number = Date.now()
): boolean {
  if (att.source !== 'files_api') return false;
  if (typeof att.expirationTime !== 'string' || att.expirationTime.trim().length === 0) {
    return false;
  }
  const expiresAtMs = Date.parse(att.expirationTime);
  return Number.isFinite(expiresAtMs) && expiresAtMs <= nowMs;
}

/**
 * Splits outgoing `AgentMediaAttachment` payloads into cloud-compatible items for
 * `targetKeyFingerprint` and skipped `files_api` notices (expired or uploaded with another key).
 */
export function partitionAgentAttachmentsForKey(
  attachments: readonly AgentMediaAttachment[],
  targetKeyFingerprint: string,
  nowMs: number = Date.now()
): {
  validAttachments: AgentMediaAttachment[];
  skippedCloudFiles: SkippedCloudFileNotice[];
} {
  const validAttachments: AgentMediaAttachment[] = [];
  const skippedCloudFiles: SkippedCloudFileNotice[] = [];
  const targetFp = targetKeyFingerprint.trim();

  for (const att of attachments) {
    if (att.source === 'files_api') {
      const expired = isAgentAttachmentExpired(att, nowMs);
      const keyMismatch = Boolean(
        att.uploadedByKeyFingerprint &&
          targetFp &&
          att.uploadedByKeyFingerprint !== targetFp
      );
      if (expired || keyMismatch) {
        const displayLabel =
          att.label.trim() || att.fileName?.trim() || att.handle || `@${att.kind}`;
        skippedCloudFiles.push({
          ...(att.handle ? {handle: att.handle} : {}),
          label: displayLabel,
          reason: expired ? 'expired' : 'different_key',
        });
        continue;
      }
    }
    validAttachments.push(att);
  }

  return {validAttachments, skippedCloudFiles};
}

/**
 * Inspects active Scene Brief references + ready Composer attachments against a target API
 * key fingerprint for non-blocking pre-send UI warnings.
 */
export function collectIncompatibleCloudAttachmentsForUi(
  briefReferences: readonly ReferenceEntry[],
  stagedAttachments: readonly StagedComposerAttachment[],
  targetKeyFingerprint: string,
  nowMs: number = Date.now()
): SkippedCloudFileNotice[] {
  const notices: SkippedCloudFileNotice[] = [];
  const targetFp = targetKeyFingerprint.trim();

  const checkAttachment = (
    att: ReferenceAttachment | undefined,
    label: string,
    handle?: string
  ) => {
    if (!att || att.source !== 'files_api') return;
    const expired = isReferenceAttachmentExpired(att, nowMs);
    const keyMismatch = Boolean(
      att.uploadedByKeyFingerprint &&
        targetFp &&
        att.uploadedByKeyFingerprint !== targetFp
    );
    if (!expired && !keyMismatch) return;
    notices.push({
      ...(handle ? {handle} : {}),
      label: label.trim() || att.fileName?.trim() || handle || 'Cloud file',
      reason: expired ? 'expired' : 'different_key',
    });
  };

  for (const entry of briefReferences) {
    checkAttachment(entry.attachment, entry.label, entry.handle);
  }
  for (const staged of stagedAttachments) {
    if (staged.status !== 'ready') continue;
    checkAttachment(staged.attachment, staged.label);
  }

  return notices;
}

/**
 * Collects all `ready` staged composer attachments into both message-level history descriptors
 * and wire-level `AgentMediaAttachment` payloads for the upcoming user turn.
 */
export function collectReadyComposerAttachments(
  items: readonly StagedComposerAttachment[],
  nowMs: number = Date.now()
): {
  messageAttachments: ChatMessageAttachment[];
  agentAttachments: AgentMediaAttachment[];
} {
  const messageAttachments: ChatMessageAttachment[] = [];
  const agentAttachments: AgentMediaAttachment[] = [];

  for (const staged of items) {
    if (staged.status !== 'ready' || !staged.attachment) continue;
    const sectionTag = (staged.sectionTag || staged.attachment.sectionTag)?.trim();
    const msgAtt: ChatMessageAttachment = {
      id: staged.id,
      kind: staged.kind,
      label: staged.label,
      ...(staged.fileName ? {fileName: staged.fileName} : {}),
      mimeType: staged.mimeType,
      ...(staged.sizeBytes !== undefined ? {sizeBytes: staged.sizeBytes} : {}),
      source: staged.source,
      ...(sectionTag ? {sectionTag} : {}),
      attachment: staged.attachment,
    };
    const wireAtt = toAgentMediaAttachmentFromChat(msgAtt, nowMs);
    if (!wireAtt) continue;
    messageAttachments.push(msgAtt);
    agentAttachments.push(wireAtt);
  }

  return {messageAttachments, agentAttachments};
}

/**
 * Restores a ready `ChatMessageAttachment` back into a `StagedComposerAttachment`
 * (e.g., when a turn fails or is stopped before completion).
 */
export function chatAttachmentToStaged(
  item: ChatMessageAttachment
): StagedComposerAttachment | null {
  if (!item.attachment || item.omitted) return null;
  const sectionTag = (item.sectionTag || item.attachment.sectionTag)?.trim();
  return {
    id: item.id,
    kind: item.kind,
    label: item.label,
    ...(item.fileName ? {fileName: item.fileName} : {}),
    mimeType: item.mimeType,
    ...(item.sizeBytes !== undefined ? {sizeBytes: item.sizeBytes} : {}),
    source: item.source,
    ...(sectionTag ? {sectionTag} : {}),
    status: 'ready',
    attachment: item.attachment,
  };
}

/**
 * Projects a `ChatMessageAttachment` into a `ReferenceEntry` shape so `BriefMediaLightbox`
 * can inspect/play composer attachments without duplicating modal code.
 */
export function chatAttachmentToPreviewEntry(
  item: Pick<ChatMessageAttachment, 'id' | 'kind' | 'label' | 'fileName' | 'sectionTag' | 'attachment'>
): ReferenceEntry | null {
  if (!item.attachment) return null;
  const sectionTag = (item.sectionTag || item.attachment.sectionTag)?.trim();
  if (sectionTag) {
    return {
      id: item.id,
      handle: `<${sectionTag}>`,
      kind: item.kind,
      label: item.label.trim() || `<${sectionTag}>`,
      attachment: item.attachment,
    };
  }
  return {
    id: item.id,
    handle: '',
    kind: item.kind,
    label: item.fileName?.trim() || item.label.trim() || item.kind,
    attachment: item.attachment,
  };
}

/**
 * Formats a concise human-readable summary for Markdown exports and `<prior_session_recap>`.
 */
export function formatChatAttachmentSummary(item: ChatMessageAttachment): string {
  const sectionTag = (item.sectionTag || item.attachment?.sectionTag)?.trim();
  if (sectionTag) {
    const size = item.sizeBytes ? ` · ${formatByteSize(item.sizeBytes)}` : '';
    return `<${sectionTag}> (section${size})`;
  }
  const name = item.fileName?.trim() || item.label.trim() || item.mimeType || item.kind;
  const sourceLabel =
    item.source === 'youtube' ? 'YouTube' : item.source === 'files_api' ? 'Files API' : '';
  const modeLabel =
    item.kind === 'video' && item.attachment?.processingMode
      ? item.attachment.processingMode
      : '';
  const details = [item.kind, sourceLabel, modeLabel].filter((p) => p.length > 0).join(' · ');
  return details ? `${name} (${details})` : name;
}

/**
 * Strips heavy binary/inline payloads from a `ChatMessageAttachment` for IndexedDB storage & exports
 * while preserving lightweight `youtube` URLs (`https://` thumbnails) and `files_api` URIs.
 */
export function sanitizeChatAttachmentForStorage(
  item: ChatMessageAttachment,
  nowMs: number = Date.now()
): {
  item: ChatMessageAttachment;
  hadOmittedMedia: boolean;
} {
  const att = item.attachment;
  const remoteUri = att?.uri?.trim() ?? '';

  if (att && (att.source === 'youtube' || att.source === 'files_api') && remoteUri.length > 0) {
    const persistedAttachment: ReferenceAttachment = {
      source: att.source,
      mimeType: att.mimeType,
      uri: remoteUri,
      fingerprint: att.fingerprint,
      ...(att.fileName ? {fileName: att.fileName} : {}),
      ...(att.sizeBytes !== undefined ? {sizeBytes: att.sizeBytes} : {}),
      ...(att.width ? {width: att.width} : {}),
      ...(att.height ? {height: att.height} : {}),
      ...(isPersistableRemotePreviewUrl(att.previewUrl)
        ? {previewUrl: att.previewUrl!.trim()}
        : {}),
      ...(att.filesApiName ? {filesApiName: att.filesApiName} : {}),
      ...(att.expirationTime ? {expirationTime: att.expirationTime} : {}),
      ...(att.uploadedByKeyFingerprint
        ? {uploadedByKeyFingerprint: att.uploadedByKeyFingerprint}
        : {}),
      ...(att.processingMode ? {processingMode: att.processingMode} : {}),
    };

    return {
      hadOmittedMedia: isReferenceAttachmentExpired(persistedAttachment, nowMs),
      item: {
        id: item.id,
        kind: item.kind,
        label: item.label,
        ...(item.fileName ? {fileName: item.fileName} : {}),
        mimeType: item.mimeType,
        ...(item.sizeBytes !== undefined ? {sizeBytes: item.sizeBytes} : {}),
        source: item.source,
        attachment: persistedAttachment,
      },
    };
  }

  const sectionTag = (att?.sectionTag || item.sectionTag)?.trim();
  if (
    att &&
    att.source === 'inline' &&
    sectionTag &&
    typeof att.inlineText === 'string' &&
    getUtf8ByteLength(att.inlineText) <= MAX_INLINE_TEXT_BYTES
  ) {
    const sizeBytes = att.sizeBytes ?? getUtf8ByteLength(att.inlineText);
    const mimeType = att.mimeType || item.mimeType || 'text/plain';
    const persistedSection: ReferenceAttachment = {
      source: 'inline',
      mimeType,
      sizeBytes,
      inlineText: att.inlineText,
      sectionTag,
      fingerprint: att.fingerprint,
    };
    return {
      hadOmittedMedia: false,
      item: {
        id: item.id,
        kind: 'document',
        label: item.label || `<${sectionTag}>`,
        mimeType,
        sizeBytes,
        source: 'inline',
        sectionTag,
        attachment: persistedSection,
      },
    };
  }

  return {
    hadOmittedMedia: true,
    item: {
      id: item.id,
      kind: item.kind,
      label: item.label,
      ...(item.fileName ? {fileName: item.fileName} : {}),
      mimeType: item.mimeType,
      ...(item.sizeBytes !== undefined ? {sizeBytes: item.sizeBytes} : {}),
      source: item.source,
      ...(sectionTag ? {sectionTag} : {}),
      omitted: true,
    },
  };
}

/**
 * Returns true if any message in the thread carries omitted inline media or an expired Files API asset.
 */
export function hasAnyOmittedOrExpiredMessageAttachments(
  messages: readonly AiChatMessage[],
  nowMs: number = Date.now()
): boolean {
  for (const msg of messages) {
    if (!msg.attachments || msg.attachments.length === 0) continue;
    for (const item of msg.attachments) {
      if (item.omitted || !item.attachment) return true;
      if (isReferenceAttachmentExpired(item.attachment, nowMs)) return true;
    }
  }
  return false;
}
