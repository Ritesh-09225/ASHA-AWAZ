'use client';

import { CloudUpload, Cloud, RefreshCw } from 'lucide-react';
import type { SyncStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

export function VisitStatusChip({ status, syncing }: { status?: SyncStatus; syncing?: boolean }) {
  if (status === 'synced') {
    return (
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">
        <Cloud className="h-3 w-3" />
        अपलोड
      </span>
    );
  }
  if (status === 'syncing' || syncing) {
    return (
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
        <RefreshCw className="h-3 w-3 animate-spin" />
        …
      </span>
    );
  }
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800" title="फोन पर सेव, बाद में अपलोड होगा">
      <CloudUpload className="h-3 w-3" />
      फोन पर
    </span>
  );
}
