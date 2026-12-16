const paths = {
  menu: 'M3 6h18M3 12h13M3 18h18',
  close: 'M5 5l14 14M5 19 19 5',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4l12 8-12 8z',
  back: 'M14 5 7 12l7 7',
  next: 'M10 5l7 7-7 7',
  up: 'M5 11l7-7 7 7M12 4v16',
  retry: 'M4 4v6h6M4 10a8 8 0 1 1 2 8',
  settings: 'M3 6h3m5 0h10M3 18h10m5 0h3M6 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M13 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
} as const

export type IconName = keyof typeof paths

// The adjacent action label is always visible and supplies the accessible name.
export function Icon({ icon, size = 20 }: { icon: IconName; size?: number }) {
  return <svg className="uiIcon" width={size} height={size} viewBox="0 0 24 24"
    stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false">
    <path d={paths[icon]} />
  </svg>
}
