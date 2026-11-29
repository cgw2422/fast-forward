/**
 * One icon set for the whole app.
 *
 * Emoji were quick but they render differently on every phone, carry their
 * own colour, and sit oddly against the brand. These are drawn on a 24-unit
 * grid with a consistent 1.75 stroke, inherit the surrounding colour, and
 * scale cleanly.
 *
 * The Goblins are deliberately not in here: they are characters, not icons,
 * and keep their own artwork.
 */

export type IconName =
  | 'food'
  | 'water'
  | 'walk'
  | 'steps'
  | 'weight'
  | 'scale'
  | 'fast'
  | 'pact'
  | 'habits'
  | 'vitals'
  | 'ruck'
  | 'electrolytes'
  | 'checkIn'
  | 'photo'
  | 'timeline'
  | 'cheer'
  | 'message'
  | 'trophy'
  | 'flame'
  | 'calendar'
  | 'chart'
  | 'target'
  | 'sparkle'
  | 'plus'
  | 'chevronRight'
  | 'chevronDown'
  | 'chevronLeft'
  | 'pin'
  | 'drag'
  | 'check'
  | 'close'
  | 'camera'
  | 'clipboard'
  | 'pencil'
  | 'star'
  | 'share'
  | 'download'
  | 'bell';

/** Path data only; the wrapper supplies size, stroke and colour. */
const PATHS: Record<IconName, string> = {
  food: 'M4 3v8a3 3 0 0 0 3 3v7M7 3v5M10 3v5M17 3c-1.5 2-2 4-2 6s.5 3 2 3 2-1 2-3-.5-4-2-6ZM17 12v9',
  water: 'M12 3s6 6.5 6 10.5A6 6 0 0 1 6 13.5C6 9.5 12 3 12 3Z',
  walk: 'M13 4.5a1.5 1.5 0 1 0 0-.01M11 21l1.5-5.5L10 13l1-5 3.5 2 2.5 1M10 8 7 10l-1 4M12.5 15.5 15 21',
  steps: 'M6 4h3v7a2.5 2.5 0 0 1-5 0V7a3 3 0 0 1 2-3ZM15 9h3a3 3 0 0 1 2 3v4a2.5 2.5 0 0 1-5 0V9Z',
  weight: 'M7 7h10l2.5 13h-15L7 7ZM9.5 7a2.5 2.5 0 1 1 5 0',
  scale: 'M12 3v18M4 7h16M7 7l-3 6a3 3 0 0 0 6 0L7 7ZM17 7l-3 6a3 3 0 0 0 6 0l-3-6Z',
  fast: 'M12 3a9 9 0 1 0 9 9M12 3v9l5 3M12 3a9 9 0 0 1 9 9',
  pact: 'M8 7h8l-1 11a3 3 0 0 1-6 0L8 7ZM7 7h10M10 3h4v4h-4z',
  habits: 'M4 12.5 9 17.5 20 6.5M4 6h5M4 19h5',
  vitals: 'M3 12h4l2-5 3 10 2.5-7 1.5 2h5',
  ruck: 'M8 7V5a4 4 0 0 1 8 0v2M5 7h14l1 13H4L5 7ZM9 12h6',
  electrolytes: 'M13 2 5 14h6l-1 8 8-12h-6l1-8Z',
  checkIn: 'M6 3h9l4 4v14H6V3ZM15 3v4h4M9 12h7M9 16h5',
  photo: 'M3 8h3.5L8 5.5h8L17.5 8H21v12H3V8ZM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  timeline: 'M7 4v16M7 8h12M7 14h8M4.5 4h5M4.5 20h5',
  cheer: 'M12 20s-7-4.4-7-9.2A4 4 0 0 1 12 8a4 4 0 0 1 7-2.8c0 4.8-7 14.8-7 14.8Z',
  message: 'M4 5h16v11H9l-5 4V5Z',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M10 19h4M12 14v5M8 21h8',
  flame: 'M12 3s5 4.5 5 9a5 5 0 0 1-10 0c0-1.8 1-3.2 2-4 0 1.5.8 2.5 1.7 2.5 1.2 0 1.8-1 1.3-2.5-.5-1.6-.6-3.4 0-5Z',
  calendar: 'M4 6h16v15H4V6ZM8 3v5M16 3v5M4 11h16',
  chart: 'M4 20V9M10 20V4M16 20v-7M22 20H2',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  sparkle: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z',
  plus: 'M12 5v14M5 12h14',
  chevronRight: 'm9 18 6-6-6-6',
  chevronDown: 'm6 9 6 6 6-6',
  chevronLeft: 'm15 18-6-6 6-6',
  pin: 'M9 3h6l-1 6 4 4v2H6v-2l4-4-1-6ZM12 15v6',
  drag: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
  check: 'm20 6-11 11-5-5',
  close: 'M18 6 6 18M6 6l12 12',
  camera: 'M3 8h3.5L8 5.5h8L17.5 8H21v12H3V8ZM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  clipboard: 'M9 4h6v3H9V4ZM7 5H5v16h14V5h-2M9 12h6M9 16h4',
  pencil: 'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM14 6l4 4',
  star: 'm12 3 2.9 5.9 6.6.9-4.8 4.6 1.2 6.5L12 17.8 6.1 20.9l1.2-6.5L2.5 9.8l6.6-.9L12 3Z',
  share: 'M12 15V3M8 7l4-4 4 4M5 13v7h14v-7',
  download: 'M12 3v12M8 11l4 4 4-4M5 20h14',
  bell: 'M6 9a6 6 0 1 1 12 0c0 4 1.5 6 1.5 6h-15S6 13 6 9ZM10 19a2 2 0 0 0 4 0',
};

/** Icons drawn as filled shapes read better than outlines at small sizes. */
const FILLED: Partial<Record<IconName, boolean>> = { drag: true };

export function Icon({
  name,
  size = 18,
  className = '',
  strokeWidth = 1.75,
  title,
}: {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
  /** Supply only when the icon carries meaning no nearby text repeats. */
  title?: string;
}) {
  const filled = FILLED[name];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={filled ? 2.6 : strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <path d={PATHS[name]} />
    </svg>
  );
}

/**
 * The tinted square an icon sits in on a card. Keeps every tracker's badge
 * the same size and shape whatever colour it carries.
 */
export function IconBadge({
  name,
  color,
  size = 28,
  className = '',
}: {
  name: IconName;
  /** Any CSS colour; the tint is derived from it. */
  color: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-[9px] ${className}`}
      style={{
        width: size,
        height: size,
        color,
        backgroundColor: 'rgb(var(--c-hairline) / 0.07)',
      }}
    >
      <Icon name={name} size={Math.round(size * 0.62)} />
    </span>
  );
}
