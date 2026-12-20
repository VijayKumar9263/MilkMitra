import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  lightText?: boolean;
  variant?: 'full' | 'mascot';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showTagline = false,
  lightText = false,
  variant = 'full',
}) => {
  if (variant === 'mascot') {
    const dim = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-16 h-16' : 'w-10 h-10';
    return (
      <img
        src="/icons/MilkMitra_Cow_Mascot.png"
        alt="Milk Mitra Mascot"
        className={`${dim} object-contain shrink-0 select-none`}
      />
    );
  }

  const logoHeight = size === 'sm' ? 'h-8' : size === 'lg' ? 'h-14' : 'h-10';

  return (
    <div className="inline-flex flex-col items-start select-none">
      <img
        src="/icons/MilkMitra_Logo.png"
        alt="Milk Mitra"
        className={`${logoHeight} w-auto object-contain`}
      />
      {showTagline && (
        <span
          className={`text-xs font-medium mt-0.5 ${
            lightText ? 'text-white/85' : 'text-[#64748B]'
          }`}
        >
          Har boond ka hisaab, har mahine ka bill.
        </span>
      )}
    </div>
  );
};
