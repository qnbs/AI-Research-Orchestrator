import React from 'react';

export const PinIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
    {...props}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 3.5h6" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M10 3.5v6L7 13v1.5h10V13l-3-3.5v-6" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 14.5V21" />
  </svg>
);
