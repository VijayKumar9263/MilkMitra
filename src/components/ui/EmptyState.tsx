import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="rounded-2xl bg-white border border-[#E2E8F0] p-8 text-center shadow-xs">
    <div className="mx-auto w-12 h-12 rounded-2xl bg-[#087F5B]/10 text-[#087F5B] flex items-center justify-center mb-3">
      <Icon className="w-6 h-6" />
    </div>
    <h3 className="text-base font-semibold text-[#17231F]">{title}</h3>
    <p className="mt-1 text-sm text-[#64748B] max-w-sm mx-auto">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#087F5B] text-white text-sm font-semibold hover:bg-[#066347] transition-colors"
      >
        {actionLabel}
      </button>
    )}
  </div>
);
