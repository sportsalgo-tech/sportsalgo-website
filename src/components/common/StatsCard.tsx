import React from 'react';
import clsx from 'clsx';
import { LucideIcon } from 'lucide-react';

interface StatsCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: string;
  variant?: 'default' | 'accent' | 'warning' | 'success';
  className?: string;
}

export const StatsCard: React.FC<StatsCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  variant = 'default',
  className,
}) => {
  return (
    <div
      className={clsx(
        'relative overflow-hidden rounded-2xl border p-5 transition-all duration-200',
        'bg-dark-card/90 backdrop-blur-md',
        {
          'border-white/10 hover:border-white/20': variant === 'default',
          'border-brand-red/40 hover:border-brand-red/70 shadow-lg shadow-brand-red/5':
            variant === 'accent',
          'border-amber-500/30 hover:border-amber-500/50': variant === 'warning',
          'border-emerald-500/30 hover:border-emerald-500/50': variant === 'success',
        },
        className
      )}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs uppercase tracking-wider text-typography-subtle">
          {title}
        </span>
        <div
          className={clsx('flex h-9 w-9 items-center justify-center rounded-xl border', {
            'border-white/10 bg-white/5 text-white': variant === 'default',
            'border-brand-red/40 bg-brand-red/15 text-brand-red': variant === 'accent',
            'border-amber-500/30 bg-amber-500/10 text-amber-400': variant === 'warning',
            'border-emerald-500/30 bg-emerald-500/10 text-emerald-400': variant === 'success',
          })}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        <span className="font-heading text-3xl font-bold tracking-tight text-white">
          {value}
        </span>
        {trend && (
          <span className="font-mono text-xs text-typography-muted">{trend}</span>
        )}
      </div>

      {subtitle && (
        <p className="mt-1 text-xs text-typography-faint">{subtitle}</p>
      )}
    </div>
  );
};
