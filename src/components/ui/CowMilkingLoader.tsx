import React from 'react';

interface MascotLoaderProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  fullScreen?: boolean;
}

/**
 * Minimal Milk Mitra Mascot wave-ring loader.
 * Explicitly enforces a crisp white circular backdrop behind the transparent mascot PNG.
 */
export const CowMilkingLoader: React.FC<MascotLoaderProps> = ({
  label = 'Loading...',
  size = 'md',
  fullScreen = false,
}) => {
  const boxSize = size === 'sm' ? 'w-16 h-16' : size === 'lg' ? 'w-24 h-24' : 'w-20 h-20';
  const imgSize = size === 'sm' ? 'w-10 h-10' : size === 'lg' ? 'w-14 h-14' : 'w-12 h-12';

  const content = (
    <div className="flex flex-col items-center justify-center text-center py-8 px-4 select-none">
      <style>{`
        @keyframes mm-wave-pulse {
          0% { transform: scale(0.88); opacity: 0.75; }
          100% { transform: scale(1.48); opacity: 0; }
        }
        @keyframes mm-arc-spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        .mm-wave-1 { animation: mm-wave-pulse 1.7s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        .mm-wave-2 { animation: mm-wave-pulse 1.7s cubic-bezier(0.22, 1, 0.36, 1) 0.55s infinite; }
        .mm-spinner-ring { animation: mm-arc-spin 1.15s linear infinite; }
      `}</style>

      <div className={`relative ${boxSize} flex items-center justify-center`}>
        <span className="mm-wave-1 absolute inset-0 rounded-full border-2 border-[#087F5B]/45" />
        <span className="mm-wave-2 absolute inset-0 rounded-full border-2 border-[#20A477]/35" />
        <span className="mm-spinner-ring absolute inset-1 rounded-full border-2 border-transparent border-t-[#087F5B] border-r-[#20A477]/60" />

        <div
          style={{ backgroundColor: '#FFFFFF' }}
          className="relative z-10 w-[78%] h-[78%] rounded-full bg-white border border-[#E2E8F0] shadow-xs flex items-center justify-center p-1.5 overflow-hidden"
        >
          <img
            src="/icons/MilkMitra_Cow_Mascot.png"
            alt="Milk Mitra"
            style={{ backgroundColor: '#FFFFFF' }}
            className={`${imgSize} object-contain rounded-full`}
          />
        </div>
      </div>

      {label && (
        <p className="mt-4 text-xs font-semibold text-[#64748B] tracking-wide">{label}</p>
      )}
    </div>
  );

  if (fullScreen) {
    return (
      <div
        style={{ backgroundColor: '#F6F8F6' }}
        className="min-h-screen bg-[#F6F8F6] flex items-center justify-center p-4"
      >
        {content}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs flex items-center justify-center">
      {content}
    </div>
  );
};
