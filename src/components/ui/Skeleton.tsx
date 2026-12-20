import React from 'react';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';

export const SkeletonCard: React.FC<{ lines?: number }> = ({ lines = 3 }) => (
  <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs animate-pulse">
    <div className="h-4 w-1/3 rounded bg-slate-200 mb-3" />
    {Array.from({ length: lines }).map((_, idx) => (
      <div
        key={idx}
        className={`h-3 rounded bg-slate-100 mb-2 ${idx === lines - 1 ? 'w-2/3 mb-0' : 'w-full'}`}
      />
    ))}
  </div>
);

export const PageLoader: React.FC<{ label?: string }> = ({
  label = 'Loading Milk Mitra...',
}) => <CowMilkingLoader label={label} size="lg" fullScreen />;
