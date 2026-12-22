import React from 'react';

export const BrainIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
    {...props}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 18V5" />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M17.707 6.294A3 3 0 1 0 12 5a3 3 0 1 0-5.707 1.294"
    />
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.996 5.125a4 4 0 0 1 2.526 5.77" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M18 18a4 4 0 0 0 2-7.465" />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M19.967 17.482a4 4 0 1 1-7.967.517 4 4 0 1 1-7.967-.517"
    />
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18a4 4 0 0 1-2-7.465" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M6.004 5.125a4 4 0 0 0-2.526 5.77" />
  </svg>
);
