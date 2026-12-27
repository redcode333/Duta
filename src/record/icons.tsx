import type { ReactNode } from "react";

const PATHS = {
  device: <><rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M11 18h2" /></>,
  up: <path d="M12 16V5M7 10l5-5 5 5M5 19h14" />,
  ear: <><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></>,
  translate: <path d="M4 6h9M8.500 4v2M6 6c.4 3.200 2.600 5.800 6 7M11 6c-.5 3.400-3 6.300-7 7.500M13 20l4-9 4 9M14.400 17h5.200" />,
  back: <path d="M9 7l-5 5 5 5M4 12h11a5 5 0 0 1 5 5v1" />,
  check: <><path d="M12 3l7 2.800v5.400c0 4.500-3 8-7 9.800-4-1.800-7-5.300-7-9.800V5.800z" /><path d="M9 12l2.200 2.200L15.200 10" /></>,
  hand: <path d="M8 12V6.500a1.500 1.500 0 0 1 3 0V11V5a1.500 1.500 0 0 1 3 0v6V6.500a1.500 1.500 0 0 1 3 0V14a6.500 6.500 0 0 1-6.500 6.500c-3 0-4.300-1.500-6-4.500l-1.600-2.800a1.400 1.400 0 0 1 2.400-1.400z" />,
  voice: <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4" />,
  film: <><rect x="3" y="6" width="12" height="12" rx="3" /><path d="M15 10.500l6-3v9l-6-3z" /></>,
  bird: <path d="M21 4L3 11l6 2.500M21 4l-7 16-5-6.500M21 4L9 13.500V19l2.600-2.800" />,
} satisfies Record<string, ReactNode>;
export type Sign = keyof typeof PATHS;
export const Pic = ({ name, size = 20 }: { name: Sign; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>
);
