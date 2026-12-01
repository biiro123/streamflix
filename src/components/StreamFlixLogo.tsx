import React from 'react';

interface StreamFlixLogoProps {
  className?: string;
  whiteText?: boolean;
}

export const StreamFlixLogo: React.FC<StreamFlixLogoProps> = ({ className = '', whiteText = false }) => {
  return (
    <span className={`inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="7" fill="#E50914" />
        <path d="M11.5 8.5L23.5 16L11.5 23.5V8.5Z" fill="#FFFFFF" />
      </svg>
      <span className="font-display text-xl font-extrabold tracking-tight">
        <span className={whiteText ? 'text-white' : 'text-[var(--sf-text)]'}>Stream</span>
        <span className="text-[#E50914]">Flix</span>
      </span>
    </span>
  );
};
