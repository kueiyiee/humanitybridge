import React from 'react';
import humanityBridgeLogo from '../assets/images/HumanityBridge Global Unity Logo.png';

interface BrandLogoProps {
  className: string;
}

export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${className}`}>
      <img
        src={humanityBridgeLogo}
        alt="HumanityBridge SS logo"
        className="block h-full w-full object-contain"
        width="2172"
        height="724"
        decoding="async"
      />
    </span>
  );
}
