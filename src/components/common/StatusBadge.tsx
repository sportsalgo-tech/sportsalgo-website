import React from 'react';
import { BookingStatus } from '@/types';
import clsx from 'clsx';

interface StatusBadgeProps {
  status: BookingStatus;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  size = 'md',
  className,
}) => {
  const getColors = (s: BookingStatus) => {
    switch (s) {
      case 'New':
        return 'bg-red-500/15 text-red-400 border-red-500/30';
      case 'Contacted':
        return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
      case 'Confirmed':
        return 'bg-blue-500/15 text-blue-400 border-blue-500/30';
      case 'Advance paid':
        return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      case 'Completed':
        return 'bg-slate-500/15 text-slate-400 border-slate-500/30';
      case 'Cancelled':
        return 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30';
      default:
        return 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30';
    }
  };

  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-xs font-medium',
    lg: 'px-3 py-1.5 text-sm font-semibold',
  };

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border font-mono uppercase tracking-wider',
        getColors(status),
        sizeClasses[size],
        className
      )}
    >
      <span
        className={clsx('h-1.5 w-1.5 rounded-full', {
          'bg-red-500 animate-pulse': status === 'New',
          'bg-amber-500': status === 'Contacted',
          'bg-blue-500': status === 'Confirmed',
          'bg-emerald-500': status === 'Advance paid',
          'bg-slate-400': status === 'Completed',
          'bg-zinc-400': status === 'Cancelled',
        })}
      />
      {status}
    </span>
  );
};
