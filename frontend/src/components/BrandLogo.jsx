import React from "react";

export default function BrandLogo() {
  return (
    <div className="brand-mark" aria-label="Surge | Talentra">
      {/* Geometric red emblem */}
      <svg
        width="28"
        height="24"
        viewBox="0 0 28 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M19.5 2H11.5L3.5 11.5H11.5L19.5 2Z"
          fill="#D90429"
        />
        <path
          d="M24.5 12.5H16.5L8.5 22H16.5L24.5 12.5Z"
          fill="#B50322"
        />
      </svg>

      {/* Brand title: Surge | Talentra */}
      <span className="brand-surge">Surge</span>
      <span className="brand-divider" aria-hidden="true">|</span>
      <span className="brand-talentra">Talentra</span>
    </div>
  );
}