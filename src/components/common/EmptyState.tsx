import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon: LucideIcon;
  actionText?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon: Icon,
  actionText,
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 p-12 text-center bg-white/[0.01]">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-typography-muted">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 font-heading text-xl font-bold tracking-tight text-white">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-typography-subtle">
        {description}
      </p>
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="mt-5 rounded-full bg-brand-red px-5 py-2 font-mono text-xs font-semibold tracking-wider text-white transition-colors hover:bg-brand-redHover"
        >
          {actionText}
        </button>
      )}
    </div>
  );
};
