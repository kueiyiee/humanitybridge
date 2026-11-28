import React from 'react';

interface BrandLogoProps {
  className: string;
}

export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${className}`}>
      <img
        src="/assets/humanitybridge-south-sudan-logo.svg"
        alt="HumanityBridge South Sudan — Together for a Dignified and Hopeful Tomorrow"
        className="block h-full w-full object-contain"
        width="1200"
        height="420"
        decoding="async"
      />
    </span>
  );
}
