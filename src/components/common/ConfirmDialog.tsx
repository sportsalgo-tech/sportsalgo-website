import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isBusy?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Keep Record',
  onConfirm,
  onCancel,
  isBusy = false,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-3xl border border-red-500/30 bg-dark-card p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-500/15 text-red-400 border border-red-500/30">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-heading text-xl font-bold text-white uppercase tracking-wide">
              {title}
            </h3>
            <p className="mt-1.5 text-xs text-typography-muted leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="rounded-xl border border-white/10 px-4 py-2 font-mono text-xs text-typography-muted hover:bg-white/5 hover:text-white transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy}
            className="rounded-xl bg-brand-red px-4 py-2 font-mono text-xs font-semibold text-white hover:bg-brand-redHover transition-colors disabled:opacity-50"
          >
            {isBusy ? 'Updating...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
