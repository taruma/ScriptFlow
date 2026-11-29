import type {ReferenceKind} from './aiAssistant.ts';

export const IMAGE_MAX_LONGEST_EDGE = 1600;
export const IMAGE_COMPRESSION_QUALITY = 0.85;
export const IMAGE_PASSTHROUGH_MAX_BYTES = 1.5 * 1024 * 1024; // 1.5 MB
export const MAX_INLINE_TEXT_BYTES = 256 * 1024; // 256 KB
export const MAX_FILES_API_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB
export const CLOUD_FILE_EXPIRING_SOON_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface CloudFileTimeStatus {
  label: string;
  isExpiringSoon: boolean;
  isExpired: boolean;
}

export const CARD_PREVIEW_HEIGHT = 136;
export const CARD_MIN_WIDTH = 148;
export const CARD_MAX_WIDTH = 256;
export const CARD_DEFAULT_WIDTH = 164;
export const CARD_VIDEO_DEFAULT_WIDTH = 248;
const CARD_HORIZONTAL_PADDING = 16; // p-2 (8px * 2)

const INLINE_TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'csv',
  'tsv',
  'srt',
  'vtt',
  'xml',
  'yaml',
  'yml',
  'log',
]);

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'webm', 'mkv', 'avi', 'mpeg', 'mpg', '3gp', 'flv']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'opus', 'aiff', 'aif']);

export type LocalDropRoute = 'inline_image' | 'inline_text' | 'files_api_required';

export interface CompressedImageResult {
  base64: string;
  dataUrl: string;
  blob: Blob;
  contentHash: string;
  mimeType: 'image/jpeg' | 'image/webp';
  width: number;
  height: number;
  sizeBytes: number;
  originalSizeBytes: number;
}

export interface LocalTextFileResult {
  text: string;
  mimeType: string;
  sizeBytes: number;
}

function getFileExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) return '';
  return trimmed.slice(dotIdx + 1).toLowerCase();
}

/**
 * Computes proportional target dimensions bounded by `maxLongestEdge`,
 * never upscaling smaller images.
 */
export function computeDownscaledDimensions(
  width: number,
  height: number,
  maxLongestEdge: number = IMAGE_MAX_LONGEST_EDGE
): {width: number; height: number} {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const safeMax = Math.max(1, Math.round(maxLongestEdge));
  const longest = Math.max(safeW, safeH);
  if (longest <= safeMax) {
    return {width: safeW, height: safeH};
  }
  const scale = safeMax / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

/**
 * Computes a reference card's outer pixel width for a fixed-height preview strip
 * so images preserve their natural aspect ratio within `[minWidth, maxWidth]`.
 */
export function computeReferenceCardWidth(options: {
  kind: ReferenceKind;
  mediaWidth?: number;
  mediaHeight?: number;
  previewHeight?: number;
  minWidth?: number;
  maxWidth?: number;
}): number {
  const previewHeight = options.previewHeight ?? CARD_PREVIEW_HEIGHT;
  const minWidth = options.minWidth ?? CARD_MIN_WIDTH;
  const maxWidth = options.maxWidth ?? CARD_MAX_WIDTH;

  if (
    typeof options.mediaWidth === 'number' &&
    typeof options.mediaHeight === 'number' &&
    Number.isFinite(options.mediaWidth) &&
    Number.isFinite(options.mediaHeight) &&
    options.mediaWidth > 0 &&
    options.mediaHeight > 0
  ) {
    const idealInnerWidth = Math.round(previewHeight * (options.mediaWidth / options.mediaHeight));
    const idealCardWidth = idealInnerWidth + CARD_HORIZONTAL_PADDING;
    return Math.max(minWidth, Math.min(maxWidth, idealCardWidth));
  }

  if (options.kind === 'video') {
    return Math.max(minWidth, Math.min(maxWidth, CARD_VIDEO_DEFAULT_WIDTH));
  }

  return Math.max(minWidth, Math.min(maxWidth, CARD_DEFAULT_WIDTH));
}

/**
 * Produces a concise multi-line text excerpt for hover previews of inline text documents.
 */
export function buildTextExcerpt(
  text: string,
  maxLines: number = 14,
  maxChars: number = 900
): {excerpt: string; truncated: boolean} {
  const normalized = text.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  let truncated = lines.length > maxLines;
  let joined = lines.slice(0, maxLines).join('\n');
  if (joined.length > maxChars) {
    joined = joined.slice(0, maxChars).trimEnd();
    truncated = true;
  }
  return {
    excerpt: truncated ? `${joined}\n…` : joined,
    truncated,
  };
}

/**
 * Infers the canonical Auteur reference kind from MIME type and/or filename extension.
 */
export function inferReferenceKindFromMime(
  mimeType?: string,
  fileName?: string
): Exclude<ReferenceKind, 'text'> {
  const mime = (mimeType ?? '').trim().toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/pdf' || mime.startsWith('text/') || mime === 'application/json') {
    return 'document';
  }

  const ext = fileName ? getFileExtension(fileName) : '';
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (AUDIO_EXTENSIONS.has(ext)) return 'audio';
  return 'document';
}

/**
 * Infers a reliable MIME type when browsers leave `file.type` empty (common for `.md` or `.srt`).
 */
export function inferMimeTypeFromFile(file: {name: string; type?: string}): string {
  const rawType = (file.type ?? '').trim();
  if (rawType.length > 0) return rawType;
  const ext = getFileExtension(file.name);
  switch (ext) {
    case 'md':
    case 'markdown':
      return 'text/markdown';
    case 'txt':
    case 'log':
    case 'srt':
    case 'vtt':
      return 'text/plain';
    case 'json':
      return 'application/json';
    case 'csv':
      return 'text/csv';
    case 'pdf':
      return 'application/pdf';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'mp4':
      return 'video/mp4';
    case 'mov':
      return 'video/quicktime';
    case 'webm':
      return 'video/webm';
    case 'mp3':
      return 'audio/mp3';
    case 'wav':
      return 'audio/wav';
    case 'm4a':
      return 'audio/m4a';
    case 'ogg':
      return 'audio/ogg';
    case 'flac':
      return 'audio/flac';
    default:
      return 'application/octet-stream';
  }
}

/**
 * Routes a dropped local file to inline image compression, inline plain-text reading,
 * or Gemini Files API upload.
 */
export function classifyLocalDropFile(file: {
  name: string;
  type: string;
  size: number;
}): LocalDropRoute {
  const mime = (file.type ?? '').trim().toLowerCase();
  const ext = getFileExtension(file.name);

  if (mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) {
    return 'inline_image';
  }

  const isPlainText =
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    INLINE_TEXT_EXTENSIONS.has(ext);

  if (isPlainText && file.size <= MAX_INLINE_TEXT_BYTES) {
    return 'inline_text';
  }

  return 'files_api_required';
}

/**
 * Formats a byte count into a concise human-readable label (e.g., `214 KB`, `12.4 MB`).
 */
export function formatByteSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Formats the remaining TTL before a Gemini Files API upload expires (48h window),
 * falling back to elapsed upload age when only `createTime` is available.
 */
export function formatCloudFileTimeRemaining(
  expirationTime?: string,
  createTime?: string,
  nowMs: number = Date.now()
): CloudFileTimeStatus | null {
  if (expirationTime) {
    const expMs = Date.parse(expirationTime);
    if (Number.isFinite(expMs)) {
      const diffMs = expMs - nowMs;
      if (diffMs <= 0) {
        return {label: 'Expired', isExpiringSoon: false, isExpired: true};
      }
      const totalMinutes = Math.floor(diffMs / 60_000);
      let label: string;
      if (totalMinutes < 1) {
        label = '<1m left';
      } else if (totalMinutes < 60) {
        label = `${totalMinutes}m left`;
      } else {
        const hours = Math.floor(totalMinutes / 60);
        const mins = totalMinutes % 60;
        label = mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`;
      }
      return {
        label,
        isExpiringSoon: diffMs < CLOUD_FILE_EXPIRING_SOON_MS,
        isExpired: false,
      };
    }
  }

  if (createTime) {
    const createdMs = Date.parse(createTime);
    if (Number.isFinite(createdMs)) {
      const elapsedMs = Math.max(0, nowMs - createdMs);
      const elapsedMinutes = Math.floor(elapsedMs / 60_000);
      let label: string;
      if (elapsedMinutes < 1) {
        label = 'Uploaded just now';
      } else if (elapsedMinutes < 60) {
        label = `Uploaded ${elapsedMinutes}m ago`;
      } else if (elapsedMinutes < 48 * 60) {
        const hours = Math.floor(elapsedMinutes / 60);
        const mins = elapsedMinutes % 60;
        label = mins > 0 ? `Uploaded ${hours}h ${mins}m ago` : `Uploaded ${hours}h ago`;
      } else {
        const days = Math.floor(elapsedMinutes / (24 * 60));
        label = `Uploaded ${days}d ago`;
      }
      return {
        label,
        isExpiringSoon: false,
        isExpired: false,
      };
    }
  }

  return null;
}

function formatShortCloudTimestamp(iso?: string): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

/**
 * Formats an exact upload/expiration timestamp tooltip for a Gemini Cloud file row.
 */
export function formatCloudFileTimestampTooltip(
  createTime?: string,
  expirationTime?: string
): string | undefined {
  const parts: string[] = [];
  const uploaded = formatShortCloudTimestamp(createTime);
  if (uploaded) parts.push(`Uploaded: ${uploaded}`);
  const expires = formatShortCloudTimestamp(expirationTime);
  if (expires) parts.push(`Expires: ${expires}`);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

/**
 * Strips the file extension to produce a clean default subject label.
 */
export function filenameToDefaultLabel(fileName: string): string {
  const trimmed = fileName.trim();
  if (!trimmed) return 'Reference';
  const stripped = trimmed.replace(/\.[^/.]+$/, '').trim();
  return stripped.length > 0 ? stripped : trimmed;
}

/**
 * Validates whether a string is a YouTube video URL (standard watch, shorts, embed, or youtu.be).
 */
export function isYouTubeUrl(url: string): boolean {
  return extractYouTubeVideoId(url) !== null;
}

/**
 * Extracts the 11-character YouTube video ID from common YouTube URL formats.
 */
export function extractYouTubeVideoId(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    let id: string | null = null;

    if (host === 'youtu.be') {
      id = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (parsed.pathname === '/watch') {
        id = parsed.searchParams.get('v');
      } else if (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'v' || segments[0] === 'live') {
        id = segments[1] ?? null;
      }
    }

    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Normalizes any supported YouTube URL into canonical `https://www.youtube.com/watch?v=<id>`.
 */
export function normalizeYouTubeUrl(url: string): string | null {
  const id = extractYouTubeVideoId(url);
  if (!id) return null;
  return `https://www.youtube.com/watch?v=${id}`;
}

/**
 * Returns the standard YouTube thumbnail URL for preview cards.
 */
export function getYouTubeThumbnailUrl(url: string): string | null {
  const id = extractYouTubeVideoId(url);
  if (!id) return null;
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}

/**
 * Computes a fast, deterministic content fingerprint (FNV-1a 32-bit) so attachments
 * are sent once per Gemini Interactions conversation chain.
 */
export function buildAttachmentFingerprint(parts: readonly string[]): string {
  let hash = 0x811c9dc5;
  for (const part of parts) {
    for (let i = 0; i < part.length; i += 1) {
      hash ^= part.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    hash ^= 0x1f;
    hash = Math.imul(hash, 0x01000193);
  }
  return `att_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

// Compact pure-JS SHA-256 fallback (FIPS 180-4) used when Web Crypto subtle.digest is unavailable
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256FallbackHex(bytes: Uint8Array): string {
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Computes a lowercase 64-char SHA-256 hex digest for binary payloads.
 * Uses native Web Crypto when available and falls back to a pure-JS FIPS 180-4 implementation.
 */
export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (subtle && typeof subtle.digest === 'function') {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const digest = await subtle.digest('SHA-256', copy.buffer);
      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall through to pure-JS SHA-256 implementation
  }
  return sha256FallbackHex(bytes);
}

/**
 * Decodes a standard base64 string into a Uint8Array without relying on Node Buffer.
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  if (!cleaned) return new Uint8Array(0);
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes a Uint8Array into standard base64 in safe chunks to avoid call-stack limits.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (bytes.byteLength === 0) return '';
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

/**
 * Reads a Blob into a Uint8Array across both modern browsers and test environments.
 */
export async function blobToUint8Array(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    const buf = await blob.arrayBuffer();
    return new Uint8Array(buf);
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error('Could not read binary payload from Blob.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read Blob bytes.'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Converts a MIME type to a clean lowercase image file extension.
 */
export function mimeTypeToImageExtension(mimeType: string): string {
  const normalized = mimeType.trim().toLowerCase();
  switch (normalized) {
    case 'image/webp':
      return 'webp';
    case 'image/png':
      return 'png';
    case 'image/gif':
      return 'gif';
    case 'image/avif':
      return 'avif';
    case 'image/jpeg':
    case 'image/jpg':
    default:
      return 'jpg';
  }
}

/**
 * Builds a clean, filesystem-safe download filename for a stored reference image.
 */
export function buildAssetDownloadFilename(
  label: string,
  mimeType: string,
  fallbackFileName?: string
): string {
  const ext = mimeTypeToImageExtension(mimeType);
  const baseCandidate =
    label.trim() ||
    (fallbackFileName ? filenameToDefaultLabel(fallbackFileName) : '') ||
    'reference-asset';
  const safeSlug = baseCandidate
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${safeSlug || 'reference-asset'}.${ext}`;
}

/**
 * Determines whether an already-compact JPEG/WebP image within `maxLongestEdge` can bypass
 * lossy `<canvas>` re-encoding so its binary bytes and SHA-256 hash remain 100% stable
 * across download -> re-upload cycles.
 */
export function shouldPassthroughCompressedImage(options: {
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  maxLongestEdge?: number;
  maxPassthroughBytes?: number;
}): boolean {
  const mime = options.mimeType.trim().toLowerCase();
  if (mime !== 'image/jpeg' && mime !== 'image/webp') return false;
  const maxEdge = options.maxLongestEdge ?? IMAGE_MAX_LONGEST_EDGE;
  const maxBytes = options.maxPassthroughBytes ?? IMAGE_PASSTHROUGH_MAX_BYTES;
  return (
    options.width > 0 &&
    options.height > 0 &&
    Math.max(options.width, options.height) <= maxEdge &&
    options.sizeBytes > 0 &&
    options.sizeBytes <= maxBytes
  );
}

/**
 * Browser adapter: downscales an image file so its longest edge is at most `maxLongestEdge` (default 1600px)
 * and compresses it via `<canvas>` (default 0.85 quality) for fast, high-clarity inline Gemini input.
 * Already-compact JPEG/WebP images within bounds preserve their exact bytes so SHA-256 hashes stay stable.
 */
export async function compressImageFile(
  file: File,
  options?: {maxLongestEdge?: number; quality?: number}
): Promise<CompressedImageResult> {
  const maxLongestEdge = options?.maxLongestEdge ?? IMAGE_MAX_LONGEST_EDGE;
  const quality = options?.quality ?? IMAGE_COMPRESSION_QUALITY;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image "${file.name}".`));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    const inferredMime = inferMimeTypeFromFile(file).toLowerCase();

    if (
      shouldPassthroughCompressedImage({
        mimeType: inferredMime,
        width: naturalW,
        height: naturalH,
        sizeBytes: file.size,
        maxLongestEdge,
      })
    ) {
      const passthroughMime = inferredMime as 'image/jpeg' | 'image/webp';
      const bytes = await blobToUint8Array(file);
      const base64 = uint8ArrayToBase64(bytes);
      const contentHash = await computeSha256Hex(bytes);
      const blob = new Blob([new Uint8Array(bytes)], {
        type: passthroughMime,
      });
      return {
        base64,
        dataUrl: `data:${passthroughMime};base64,${base64}`,
        blob,
        contentHash,
        mimeType: passthroughMime,
        width: naturalW,
        height: naturalH,
        sizeBytes: bytes.byteLength,
        originalSizeBytes: file.size,
      };
    }

    const {width, height} = computeDownscaledDimensions(naturalW, naturalH, maxLongestEdge);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas context unavailable for image compression.');
    }

    const preferWebp = inferredMime === 'image/png' || inferredMime === 'image/webp';
    const targetMime: 'image/jpeg' | 'image/webp' = preferWebp ? 'image/webp' : 'image/jpeg';

    if (targetMime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL(targetMime, quality);
    let actualMime: 'image/jpeg' | 'image/webp' = targetMime;

    // Fallback to JPEG if browser cannot encode WebP
    if (targetMime === 'image/webp' && !dataUrl.startsWith('data:image/webp')) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      actualMime = 'image/jpeg';
    }

    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    const bytes = base64ToUint8Array(base64);
    const contentHash = await computeSha256Hex(bytes);
    const blob = new Blob([new Uint8Array(bytes)], {
      type: actualMime,
    });

    return {
      base64,
      dataUrl,
      blob,
      contentHash,
      mimeType: actualMime,
      width,
      height,
      sizeBytes: bytes.byteLength,
      originalSizeBytes: file.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Browser adapter: reads a small plain-text/Markdown/JSON/CSV file locally for inline attachment.
 */
export async function readLocalTextFile(file: File): Promise<LocalTextFileResult> {
  if (file.size > MAX_INLINE_TEXT_BYTES) {
    throw new Error(
      `"${file.name}" (${formatByteSize(file.size)}) exceeds the 256 KB inline text limit. Upload it via Files API instead.`
    );
  }
  const text = await file.text();
  return {
    text,
    mimeType: inferMimeTypeFromFile(file),
    sizeBytes: file.size,
  };
}
