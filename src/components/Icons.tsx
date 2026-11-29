import type { ButtonHTMLAttributes, ReactNode, SVGProps } from 'react';

export const ICON_SIZES = {
  xs: 14,
  sm: 16,
  md: 18,
  lg: 20,
  xl: 24,
} as const;

export type IconSize = keyof typeof ICON_SIZES | number;

function resolveIconSize(size: IconSize = 'md'): number {
  return typeof size === 'number' ? size : ICON_SIZES[size];
}

type P = SVGProps<SVGSVGElement> & { size?: IconSize };

function Svg({ size = 18, strokeWidth = 1.75, children, ...rest }: P & { children: ReactNode }) {
  const px = resolveIconSize(size);
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const Icon = {
  grid: (p: P) => <Svg {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></Svg>,
  folder: (p: P) => <Svg {...p}><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l1.8 2.2H18.5A2.5 2.5 0 0 1 21 9.7v7.8A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5V7.5Z" /></Svg>,
  pen: (p: P) => <Svg {...p}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></Svg>,
  dna: (p: P) => <Svg {...p}><path d="M5 3c0 6 14 6 14 12s-14 6-14 12" /><path d="M19 3c0 6-14 6-14 12s14 6 14 12" transform="translate(0,-6)" /><path d="M7 6h10M7 12h10M7 18h10" /></Svg>,
  video: (p: P) => <Svg {...p}><rect x="2.5" y="5.5" width="13" height="13" rx="2.5" /><path d="m15.5 10.5 5-3v9l-5-3z" /></Svg>,
  image: (p: P) => <Svg {...p}><rect x="3" y="3.5" width="18" height="17" rx="2.5" /><circle cx="8.5" cy="9" r="1.6" /><path d="m3.5 17 5-4.5 4 3.5 3-2.5 5 4.5" /></Svg>,
  film: (p: P) => <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M3 15h18M8 4v16M16 4v16" /></Svg>,
  list: (p: P) => <Svg {...p}><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></Svg>,
  settings: (p: P) => <Svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" /></Svg>,
  shield: (p: P) => <Svg {...p}><path d="M12 3 5 6v5.5c0 4.4 3 8.2 7 9.5 4-1.3 7-5.1 7-9.5V6l-7-3Z" /><path d="m9.5 12 1.8 1.8 3.4-3.6" /></Svg>,
  plus: (p: P) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>,
  chevronDown: (p: P) => <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>,
  chevronRight: (p: P) => <Svg {...p}><path d="m9 6 6 6-6 6" /></Svg>,
  chevronLeft: (p: P) => <Svg {...p}><path d="m15 6-6 6 6 6" /></Svg>,
  search: (p: P) => <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>,
  more: (p: P) => <Svg {...p}><circle cx="12" cy="5" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="12" cy="19" r="1.4" /></Svg>,
  check: (p: P) => <Svg {...p}><path d="m4 12.5 5 5L20 6.5" /></Svg>,
  x: (p: P) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>,
  play: (p: P) => <Svg {...p}><path d="M8 5.5v13l11-6.5-11-6.5Z" /></Svg>,
  pause: (p: P) => <Svg {...p}><rect x="7" y="5" width="3.5" height="14" rx="1" /><rect x="13.5" y="5" width="3.5" height="14" rx="1" /></Svg>,
  download: (p: P) => <Svg {...p}><path d="M12 4v11" /><path d="m7.5 11 4.5 4.5 4.5-4.5" /><path d="M5 20h14" /></Svg>,
  upload: (p: P) => <Svg {...p}><path d="M12 20V9" /><path d="m7.5 13 4.5-4.5 4.5 4.5" /><path d="M5 4h14" /></Svg>,
  trash: (p: P) => <Svg {...p}><path d="M4 7h16M9.5 7V4.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8V7M6.5 7l.8 12.2c0 .5.4.8.9.8h7.6c.5 0 .9-.3.9-.8L17.5 7" /></Svg>,
  copy: (p: P) => <Svg {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></Svg>,
  refresh: (p: P) => <Svg {...p}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 5v6h-6" /></Svg>,
  alert: (p: P) => <Svg {...p}><path d="M12 4.5 21 19H3l9-14.5Z" /><path d="M12 10v4.2M12 17h.01" /></Svg>,
  clock: (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>,
  sparkles: (p: P) => <Svg {...p}><path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6L12 4Z" /><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z" /></Svg>,
  lock: (p: P) => <Svg {...p}><rect x="4.5" y="10.5" width="15" height="10" rx="2.2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></Svg>,
  external: (p: P) => (
    <Svg {...p}>
      <path d="M18 14v4.5A2.5 2.5 0 0 1 15.5 21h-9A2.5 2.5 0 0 1 4 18.5v-9A2.5 2.5 0 0 1 6.5 7H11" />
      <g className="framora-svg-arrow">
        <path d="M14 4h6v6" />
        <path d="M20 4 11 13" />
      </g>
    </Svg>
  ),
  menu: (p: P) => <Svg {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Svg>,
  arrowRight: (p: P) => <Svg {...p}><path d="M4 12h15" /><path d="m13 6 6 6-6 6" /></Svg>,
  arrowLeft: (p: P) => <Svg {...p}><path d="M20 12H5" /><path d="m11 18-6-6 6-6" /></Svg>,
  dot: (p: P) => <Svg {...p}><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" /></Svg>,
  user: (p: P) => <Svg {...p}><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c1.2-3.5 4-5.2 7.5-5.2s6.3 1.7 7.5 5.2" /></Svg>,
  logout: (p: P) => <Svg {...p}><path d="M15 4h3.5A2.5 2.5 0 0 1 21 6.5v11A2.5 2.5 0 0 1 18.5 20H15" /><path d="M10 8l-4 4 4 4" /><path d="M6 12h9" /></Svg>,
  layers: (p: P) => (
    <Svg {...p}>
      <path className="framora-svg-layer-top" d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z" />
      <path d="m4 12.5 8 4.3 8-4.3" />
      <path className="framora-svg-layer-bottom" d="m4 17 8 4.3 8-4.3" />
    </Svg>
  ),
  waveform: (p: P) => <Svg {...p}><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2" /></Svg>,
  target: (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></Svg>,
  layers2: (p: P) => <Svg {...p}><rect x="3" y="3" width="18" height="18" rx="2.5" /><path d="M3 9h18M9 21V9" /></Svg>,
  eye: (p: P) => <Svg {...p}><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.6" /></Svg>,
  eyeOff: (p: P) => <Svg {...p}><path d="M3 3l18 18" /><path d="M10.6 10.6a2.6 2.6 0 0 0 3.5 3.5" /><path d="M9.9 5.3A10.3 10.3 0 0 1 12 5.1c6 0 9.5 6.9 9.5 6.9a17.2 17.2 0 0 1-3.2 4.2" /><path d="M6.6 6.6C4 8.5 2.5 12 2.5 12s3.5 6.9 9.5 6.9c1.4 0 2.7-.3 3.9-.8" /></Svg>,
  mail: (p: P) => <Svg {...p}><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></Svg>,
  info: (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 8h.01" /></Svg>,
  spark: (p: P) => <Svg {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /></Svg>,
  sidebar: (p: P) => <Svg {...p}><rect x="3" y="3" width="18" height="18" rx="2.5" /><path d="M9 3v18" /></Svg>,
  edit: (p: P) => <Svg {...p}><path d="M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" /><path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5Z" /></Svg>,
  thumbsUp: (p: P) => <Svg {...p}><path d="M7 10v11" /><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" /></Svg>,
  thumbsDown: (p: P) => <Svg {...p}><path d="M17 14V3" /><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" /></Svg>,
  panelRight: (p: P) => <Svg {...p}><rect x="3" y="3" width="18" height="18" rx="2.5" /><path d="M15 3v18" /></Svg>,
  archive: (p: P) => <Svg {...p}><rect x="3" y="4" width="18" height="4" rx="1" /><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" /><path d="M10 12h4" /></Svg>,
  paperclip: (p: P) => <Svg {...p}><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" /></Svg>,
  send: (p: P) => <Svg {...p}><path d="m22 2-7 20-4-9-9-4 20-7Z" /><path d="M22 2 11 13" /></Svg>,
  key: (p: P) => <Svg {...p}><circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.7 12.3 8.8-8.8M17 6l2.5 2.5M14.5 8.5l2 2" /></Svg>,
};

export type IconName = keyof typeof Icon;
export type IconContainerVariant = 'minimal' | 'square' | 'circle';
export type IconAnimation = 'none' | 'external' | 'layers' | 'search' | 'close' | 'sidebar';

const ANIMATION_CLASS: Record<IconAnimation, string> = {
  none: '',
  external: 'framora-anim-external',
  layers: 'framora-anim-layers',
  search: 'framora-anim-search',
  close: 'framora-anim-close',
  sidebar: 'framora-anim-sidebar',
};

export function AnimatedIcon({
  name,
  size = 'sm',
  strokeWidth = 1.75,
  animation = 'none',
  className = '',
}: {
  name: IconName;
  size?: IconSize;
  strokeWidth?: number;
  animation?: IconAnimation;
  className?: string;
}) {
  const Glyph = Icon[name];
  return (
    <span className={`inline-flex items-center justify-center ${ANIMATION_CLASS[animation]} ${className}`.trim()} aria-hidden="true">
      <Glyph size={size} strokeWidth={strokeWidth} />
    </span>
  );
}

export function IconContainer({
  variant = 'square',
  active = false,
  className = '',
  children,
}: {
  variant?: IconContainerVariant;
  active?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      data-active={active ? 'true' : undefined}
      className={`inline-flex items-center justify-center framora-icon-container--${variant} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

export function IconActionButton({
  name,
  label,
  tooltip,
  size = 'sm',
  strokeWidth = 1.75,
  variant = 'minimal',
  active = false,
  animation = 'none',
  className = '',
  type = 'button',
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  name: IconName;
  label: string;
  tooltip?: string;
  size?: IconSize;
  strokeWidth?: number;
  variant?: IconContainerVariant;
  active?: boolean;
  animation?: IconAnimation;
}) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={active || undefined}
      title={tooltip ?? label}
      data-active={active ? 'true' : undefined}
      className={`framora-icon-btn framora-icon-container--${variant} h-8 w-8 shrink-0 ${className}`.trim()}
      {...rest}
    >
      <AnimatedIcon name={name} size={size} strokeWidth={strokeWidth} animation={animation} />
    </button>
  );
}
