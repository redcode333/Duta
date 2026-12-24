import type { ReactNode } from "react";

const PATHS = {
  close: <path d="M7 7l10 10M17 7L7 17" />,
  left: <path d="M14 6l-6 6 6 6" />,
  right: <path d="M10 6l6 6-6 6" />,
  pause: <path d="M9 7v10M15 7v10" />,
  spiral: <path d="M12 12a2 2 0 1 0 2 2c0-4-7-4-7 0 0 6 12 6 12-1C19 5 8 4 5 9" />,
  row: <><rect x="8" y="6" width="8" height="12" rx="2" /><path d="M4 8v8M20 8v8" /></>,
  grid: (
    <>
      <rect x="5" y="5" width="6" height="6" rx="1.5" /><rect x="13" y="5" width="6" height="6" rx="1.5" />
      <rect x="5" y="13" width="6" height="6" rx="1.5" /><rect x="13" y="13" width="6" height="6" rx="1.5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export const Mark = ({ name }: { name: keyof typeof PATHS }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {PATHS[name]}
  </svg>
);

export const Tick = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
