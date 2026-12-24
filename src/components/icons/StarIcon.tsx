import React from 'react';

export const StarIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
    {...props}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 3.25l2.7 5.47 6.05.88-4.38 4.26 1.04 6.02L12 17.04l-5.41 2.84 1.04-6.02L3.25 9.6l6.05-.88L12 3.25Z"
    />
  </svg>
);
