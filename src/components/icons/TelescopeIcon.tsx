import React from 'react';

export const TelescopeIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
    {...props}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.5 15.5 6.5l2.5 4.5-12.5 7Z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="m15.5 6.5 2.7-1.5 2.5 4.5L18 11" />
    <path strokeLinecap="round" strokeLinejoin="round" d="m11 15-2.5 6" />
    <path strokeLinecap="round" strokeLinejoin="round" d="m13 14 3 7" />
  </svg>
);
