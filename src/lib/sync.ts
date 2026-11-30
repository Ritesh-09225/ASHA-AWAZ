// ─── Sync manager: push the offline queue to the server when network returns ─
// The queue is every visit with sync_status !== 'synced'. Pushes are idempotent
// (upsert by visit_id) so retries on flaky 2G are safe. Audio is included when
// the uploadAudio setting is on (base64, size-capped by the server).

import { getAllVisits, getAudio, putVisit } from '@/lib/idb';
import { getSetting } from '@/lib/idb';
import type { AppSettings, VisitRecord } from '@/lib/types';
import { DEFAULT_SETTINGS } from '@/lib/types';

export interface SyncOutcome {
  ok: boolean;
  synced: string[];
  failed: string[];
  offline?: boolean;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      resolve(dataUrl.slice(dataUrl.indexOf(',') + 1));
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(blob);
  });
}

export async function isServerReachable(): Promise<boolean> {
  try {
    const res = await fetch('/api/visits?ping=1', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) });
    return res.ok || res.status === 405; // some hosts reject HEAD; 405 means reachable
  } catch {
    return false;
  }
}

export async function syncNow(settings?: AppSettings): Promise<SyncOutcome> {
  const s = settings ?? { ...DEFAULT_SETTINGS, ...(await getSetting<AppSettings>('app')) };
  const all = await getAllVisits();
  const queue = all.filter((v) => v.sync_status !== 'synced');
  const failed: string[] = [];

  if (!queue.length) return { ok: true, synced: [], failed };

  const reachable = await isServerReachable();
  if (!reachable) return { ok: false, synced: [], failed: queue.map((v) => v.visit_id), offline: true };

  // audio blobs for this batch (bounded: skip if the batch is huge)
  const audio: Array<{ visitId: string; mime: string; base64: string }> = [];
  if (s.uploadAudio && queue.length <= 20) {
    for (const v of queue) {
      const entry = await getAudio(v.visit_id);
      if (entry && entry.blob.size <= 5 * 1024 * 1024) {
        const base64 = await blobToBase64(entry.blob);
        if (base64) audio.push({ visitId: v.visit_id, mime: entry.mime, base64 });
      }
    }
  }

  const payload: VisitRecord[] = queue.map((v) => ({ ...v, sync_status: 'queued' }));
  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ workerId: s.workerId, visits: payload, audio }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return { ok: false, synced: [], failed: queue.map((v) => v.visit_id) };
    const data = (await res.json()) as { synced?: string[] };
    const syncedIds = new Set(data.synced ?? []);
    for (const v of queue) {
      if (syncedIds.has(v.visit_id)) {
        await putVisit({ ...v, sync_status: 'synced' });
      } else failed.push(v.visit_id);
    }
    return { ok: true, synced: [...syncedIds], failed };
  } catch {
    return { ok: false, synced: [], failed: queue.map((v) => v.visit_id), offline: true };
  }
}
