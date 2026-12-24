import React from 'react';

export const LightBulbIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
    {...props}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 18h6" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M10 21.5h4" />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M8.5 14.5A6 6 0 1 1 15.5 14.5c-.7.6-1 1.3-1 2v1.5h-5v-1.5c0-.7-.3-1.4-1-2Z"
    />
  </svg>
);
