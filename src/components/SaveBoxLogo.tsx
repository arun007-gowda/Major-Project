import React from 'react';

interface SaveBoxLogoProps {
  className?: string;
}

export const SaveBoxLogo: React.FC<SaveBoxLogoProps> = ({ className = 'w-9 h-9' }) => {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="SAVE BOX logo"
    >
      {/* Insulated Enclosure Box */}
      <rect
        x="5"
        y="7"
        width="38"
        height="34"
        rx="6"
        fill="#0D1424"
        stroke="#06B6D4"
        strokeWidth="2.2"
      />
      {/* Top lid thermal seal line */}
      <path d="M5 15H43" stroke="#1E293B" strokeWidth="1.5" />
      {/* Cooling Airflow Waves */}
      <path
        d="M11 23C13.5 21 16 21 18.5 23C21 25 23.5 25 26 23"
        stroke="#22D3EE"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M11 29C13.5 27 16 27 18.5 29C21 31 23.5 31 26 29"
        stroke="#14B8A6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Battery Cell Symbol */}
      <rect
        x="30"
        y="20"
        width="8"
        height="13"
        rx="1.5"
        stroke="#10B981"
        strokeWidth="1.8"
      />
      <rect x="32.5" y="18" width="3" height="2" rx="0.6" fill="#10B981" />
      <rect x="32" y="24" width="4" height="7" rx="0.6" fill="#10B981" fillOpacity="0.85" />
    </svg>
  );
};
