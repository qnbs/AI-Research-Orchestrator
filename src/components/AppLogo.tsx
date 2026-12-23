import React from 'react';

/** Microscope mark, the same drawing as `public/icons/app-icon.svg`. */
export const AppLogo: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg
    width="28"
    height="28"
    viewBox="0 0 100 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-hidden={props['aria-label'] ? undefined : true}
    {...props}
  >
    <path
      className="stroke-text-primary"
      strokeWidth="6.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M20 88H80M32 88V80M26 70H56M52 31L64 41Q68 45 68 50V88"
    />
    <g className="fill-brand-accent">
      <g transform="translate(30 9) rotate(-20)">
        <rect x="-8.5" y="0" width="17" height="8" rx="2.5" />
        <rect x="-6.5" y="10" width="13" height="25" rx="2.5" />
        <path d="M-9 37H9L6 42H-6Z" />
        <rect x="-7.5" y="41" width="5.5" height="8" rx="1.5" />
        <rect x="2" y="41" width="5.5" height="6" rx="1.5" />
      </g>
      <circle cx="68" cy="60" r="7.5" />
    </g>
  </svg>
);
