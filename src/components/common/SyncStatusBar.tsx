import React from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import clsx from 'clsx';

interface SyncStatusBarProps {
  dataUpdatedAt: number;
  isFetching: boolean;
  onRefresh: () => void;
}

export const SyncStatusBar: React.FC<SyncStatusBarProps> = ({
  dataUpdatedAt,
  isFetching,
  onRefresh,
}) => {
  const isOnline = useNetworkStatus();

  const formatTime = (ts: number) => {
    if (!ts) return 'Not synced yet';
    return new Date(ts).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      {!isOnline && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/15 px-3 py-1 font-mono text-[11px] text-red-300">
          <WifiOff className="h-3 w-3" />
          Offline — Read-Only
        </span>
      )}
      <span className="font-mono text-[11px] text-typography-faint">
        Last synced: {formatTime(dataUpdatedAt)}
      </span>
      <button
        type="button"
        onClick={onRefresh}
        disabled={isFetching || !isOnline}
        title={isOnline ? 'Refresh from Google Sheets' : 'Cannot refresh while offline'}
        className={clsx(
          'inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-dark-card px-3 py-1.5 font-mono text-[11px] text-typography-muted transition-colors',
          'hover:border-white/25 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed'
        )}
      >
        <RefreshCw className={clsx('h-3 w-3', isFetching && 'animate-spin')} />
        <span>{isFetching ? 'Syncing...' : 'Refresh'}</span>
      </button>
    </div>
  );
};
