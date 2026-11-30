const AUDIO_MIME_RE = /^audio\/(webm|ogg|mp4|mpeg|wav|x-wav|wave|aac)(?:;\s*codecs=[\w.,-]+)?$/i;

/** Returns true if the MIME string is an allowed audio content type. */
export function isAllowedAudioMime(mime: string | null | undefined): boolean {
  return AUDIO_MIME_RE.test((mime ?? '').trim());
}

/** Normalizes untrusted MIME metadata to an allowlisted audio type. */
export function sanitizeAudioMime(mime: string | null | undefined): string {
  const m = (mime ?? '').trim();
  return AUDIO_MIME_RE.test(m) ? m : 'audio/webm';
}
