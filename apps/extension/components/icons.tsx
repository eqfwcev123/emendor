// One stroke icon set for the overlay, editor and popup (24px grid, 2px lines).
import type { ReactNode } from "react";

function Icon({ size = 18, children }: { size?: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" fill="#F2A54A" />
      <path d="M8 8h8M8 12h5M8 16h8" stroke="#111114" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export const BoxIcon = () => (
  <Icon>
    <rect x="4" y="5" width="16" height="14" rx="2" strokeDasharray="3 2.5" />
  </Icon>
);
export const CircleIcon = () => (
  <Icon>
    <path d="M5 12c0-4 3.5-7 7.5-7S19 8 19 12s-3 7-7 7c-3 0-5-1.5-6-3.5" />
  </Icon>
);
export const ElementIcon = () => (
  <Icon>
    <path d="M5 4l5 15 2.2-6.3L18.5 10.5z" />
  </Icon>
);
export const ScrollPageIcon = () => (
  <Icon>
    <rect x="6" y="3" width="12" height="18" rx="3" />
    <path d="M12 8v6M9.5 11.5 12 14l2.5-2.5" />
  </Icon>
);
export const CloseIcon = () => (
  <Icon>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);
export const ShieldIcon = ({ size = 14 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
    <path d="M9 12l2 2 4-4" />
  </Icon>
);
export const ShieldOffIcon = ({ size = 14 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
    <path d="M12 8v5M12 16.5v.01" />
  </Icon>
);
export const CropIcon = () => (
  <Icon>
    <path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14" />
  </Icon>
);
export const RedactIcon = () => (
  <Icon>
    <rect x="3" y="8" width="18" height="8" rx="1.5" fill="currentColor" />
  </Icon>
);
export const UndoIcon = () => (
  <Icon>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
  </Icon>
);
export const RedoIcon = () => (
  <Icon>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H9a5 5 0 0 0 0 10h3" />
  </Icon>
);
export const ImageIcon = () => (
  <Icon>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <circle cx="9" cy="10" r="1.8" />
    <path d="m21 16-5-5-9 9" />
  </Icon>
);
export const TextIcon = () => (
  <Icon>
    <path d="M5 6h14M5 11h14M5 16h9" />
  </Icon>
);
export const ReadTextIcon = () => (
  <Icon>
    <path d="M4 7V5h16v2M9 19h6M12 5v14" />
  </Icon>
);
export const CheckIcon = ({ size = 14 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M5 12.5l4.5 4.5L19 7" />
  </Icon>
);
export const FrameIcon = () => (
  <Icon size={20}>
    <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
  </Icon>
);
