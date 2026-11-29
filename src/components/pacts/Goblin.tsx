/**
 * The goblin, in several bodies.
 *
 * The original Pop Goblin was a soda cup with a face. Everything that made it
 * work — the face, the brows, the arms, the three moods — is kept and reused;
 * only the body swaps, so an energy-drink goblin and a scrolling goblin are
 * recognisably the same creature in a different costume.
 */

export type GoblinMood = 'smug' | 'angry' | 'defeated';
export type GoblinStyle = 'CUP' | 'CAN' | 'CANDY' | 'BURGER' | 'BAG' | 'MOON' | 'MUG' | 'PHONE';

export const GOBLIN_STYLES: { value: GoblinStyle; label: string }[] = [
  { value: 'CUP', label: 'Cup' },
  { value: 'CAN', label: 'Can' },
  { value: 'CANDY', label: 'Candy' },
  { value: 'BURGER', label: 'Burger' },
  { value: 'BAG', label: 'Snack bag' },
  { value: 'MOON', label: 'Midnight' },
  { value: 'MUG', label: 'Mug' },
  { value: 'PHONE', label: 'Phone' },
];

const BODY_COLOURS: Record<GoblinStyle, string> = {
  CUP: '#E8564E',
  CAN: '#4D8DFF',
  CANDY: '#F7A8C4',
  BURGER: '#D9893B',
  BAG: '#E0B33C',
  MOON: '#6E6BD8',
  MUG: '#8A6244',
  PHONE: '#3DDC97',
};

function Face({ mood, fill }: { mood: GoblinMood; fill: string }) {
  const browAngle = mood === 'angry' ? 14 : mood === 'defeated' ? -10 : 6;
  return (
    <>
      <ellipse cx="43" cy="50" rx="7" ry="8" fill="#F7F6F1" />
      <ellipse cx="58" cy="50" rx="7" ry="8" fill="#F7F6F1" />
      <circle cx="44" cy="52" r="3.4" fill="#101828" />
      <circle cx="59" cy="52" r="3.4" fill="#101828" />
      <path
        d={`M36 ${42 - browAngle / 2} L49 ${42 + browAngle / 2}`}
        stroke="#101828"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d={`M65 ${42 - browAngle / 2} L52 ${42 + browAngle / 2}`}
        stroke="#101828"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      {mood === 'defeated' ? (
        <path d="M42 71 Q50 65 58 71" stroke="#101828" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M41 66 Q50 75 59 66" stroke="#101828" strokeWidth="3" fill="none" strokeLinecap="round" />
      )}
      <path d="M30 52 Q20 56 22 66" stroke={fill} strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M70 52 Q80 56 78 66" stroke={fill} strokeWidth="6" fill="none" strokeLinecap="round" />
    </>
  );
}

function Body({ style, fill }: { style: GoblinStyle; fill: string }) {
  switch (style) {
    case 'CAN':
      return (
        <>
          <rect x="30" y="22" width="40" height="68" rx="7" fill={fill} />
          <rect x="30" y="22" width="40" height="7" rx="3.5" fill="#C9CDD4" />
          <path d="M34 34 H66 L64 44 H36 Z" fill="#ffffff" opacity="0.16" />
        </>
      );
    case 'CANDY':
      return (
        <>
          <path d="M22 50 L34 38 V62 Z" fill={fill} />
          <path d="M78 50 L66 38 V62 Z" fill={fill} />
          <rect x="32" y="26" width="36" height="58" rx="18" fill={fill} />
        </>
      );
    case 'BURGER':
      return (
        <>
          <path d="M28 34 Q50 16 72 34 Z" fill="#E0B071" />
          <rect x="26" y="34" width="48" height="10" rx="5" fill="#7FBF5A" />
          <rect x="26" y="44" width="48" height="16" rx="4" fill={fill} />
          <rect x="26" y="60" width="48" height="26" rx="10" fill="#E0B071" />
        </>
      );
    case 'BAG':
      return (
        <>
          <path d="M28 24 H72 L68 90 H32 Z" fill={fill} />
          <path d="M28 24 Q50 32 72 24" stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.3" />
        </>
      );
    case 'MOON':
      return (
        <>
          <circle cx="50" cy="55" r="33" fill={fill} />
          <circle cx="66" cy="42" r="8" fill="#ffffff" opacity="0.14" />
          <circle cx="34" cy="70" r="5" fill="#ffffff" opacity="0.1" />
        </>
      );
    case 'MUG':
      return (
        <>
          <path d="M30 28 H68 L64 86 A4 4 0 0 1 60 89 H38 A4 4 0 0 1 34 86 Z" fill={fill} />
          <path d="M68 42 Q84 48 68 66" stroke={fill} strokeWidth="7" fill="none" strokeLinecap="round" />
          <ellipse cx="49" cy="30" rx="19" ry="5" fill="#ffffff" opacity="0.18" />
        </>
      );
    case 'PHONE':
      return (
        <>
          <rect x="30" y="16" width="40" height="76" rx="8" fill="#1F2A3A" stroke={fill} strokeWidth="3" />
          <rect x="34" y="24" width="32" height="60" rx="4" fill={fill} opacity="0.22" />
        </>
      );
    case 'CUP':
    default:
      return (
        <>
          <path d="M62 18 L70 6" stroke="#F7A8C4" strokeWidth="5" strokeLinecap="round" />
          <path d="M70 6 L78 10" stroke="#F7A8C4" strokeWidth="5" strokeLinecap="round" />
          <rect x="26" y="20" width="48" height="9" rx="4.5" fill="#F2F0EA" />
          <path d="M30 30 H70 L64 88 A4 4 0 0 1 60 91 H40 A4 4 0 0 1 36 88 Z" fill={fill} />
          <path d="M34 40 H66 L63 56 H37 Z" fill="#ffffff" opacity="0.13" />
        </>
      );
  }
}

export function Goblin({
  size = 64,
  mood = 'smug',
  style = 'CUP',
}: {
  size?: number;
  mood?: GoblinMood;
  style?: GoblinStyle;
}) {
  const base = BODY_COLOURS[style] ?? BODY_COLOURS.CUP;
  // A beaten goblin greys out; an angry one burns a bit hotter.
  const fill = mood === 'defeated' ? '#667085' : mood === 'angry' ? '#FF655D' : base;

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="shrink-0">
      <Body style={style} fill={fill} />
      <Face mood={mood} fill={fill} />
    </svg>
  );
}
