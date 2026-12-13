import type { JSX } from 'preact';

/**
 * The drawings of « partager et grouper » (#241), by the words of the decors (`Vocabulary.groups`):
 * a thing in a box of 32 around its centre, a group in a box of 60 × 44.
 */
type Art = () => JSX.Element;

const GREEN = '#4f9a3a';

export const ITEM_ART: Readonly<Record<string, Art>> = {
  champignon: () => (
    <>
      <path d="M-5 0 Q-6 11 -7 14 H7 Q6 11 5 0 Z" fill="#f3e6cc" />
      <path d="M-15 2 Q-15 -14 0 -14 Q15 -14 15 2 Z" fill="#d9483b" />
      <circle cx={-7} cy={-5} r={2.6} fill="#fff" stroke="none" />
      <circle cx={3} cy={-9} r={2.2} fill="#fff" stroke="none" />
      <circle cx={8} cy={-3} r={2.4} fill="#fff" stroke="none" />
    </>
  ),
  noisette: () => (
    <>
      <path d="M0 -13 Q13 -8 12 3 Q11 14 0 14 Q-11 14 -12 3 Q-13 -8 0 -13 Z" fill="#b8763a" />
      <path d="M-8 6 Q0 10 8 6 Q6 13 0 13 Q-6 13 -8 6 Z" fill="#e3c58f" />
      <path d="M-4 -6 Q-6 0 -4 4" fill="none" stroke="#e3a96a" stroke-width={2} />
    </>
  ),
  gland: () => (
    <>
      <ellipse cx={0} cy={4} rx={9} ry={11} fill="#c98a3f" />
      <path d="M-12 -2 Q-12 -12 0 -12 Q12 -12 12 -2 Z" fill="#7a5230" />
      <path d="M-7 -8 L-3 -3 M0 -11 L4 -4 M6 -9 L9 -4" fill="none" stroke="#a87a4f" />
      <path d="M0 -12 L1 -16" fill="none" stroke-width={2.5} />
    </>
  ),
  fleur: () => (
    <>
      <path d="M0 4 V16" fill="none" stroke={GREEN} stroke-width={3} />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={0} cy={-11} r={6} fill="#f28bb5" transform={`rotate(${a} 0 -3)`} />
      ))}
      <circle cx={0} cy={-3} r={4.5} fill="#ffd54a" />
    </>
  ),
  tulipe: () => (
    <>
      <path d="M0 2 V16" fill="none" stroke={GREEN} stroke-width={3} />
      <path d="M0 14 Q-10 8 -9 0 Q-2 6 0 14 Z" fill={GREEN} />
      <path d="M-9 -12 L-4 -5 L0 -13 L4 -5 L9 -12 Q11 3 0 4 Q-11 3 -9 -12 Z" fill="#e8484f" />
    </>
  ),
  edelweiss: () => (
    <>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <path key={a} d="M0 0 Q-4 -8 0 -16 Q4 -8 0 0 Z" fill="#f7f7f0" transform={`rotate(${a})`} />
      ))}
      <circle cx={0} cy={0} r={5} fill="#dccf6a" />
    </>
  ),
  caillou: () => (
    <>
      <path
        d="M-15 6 Q-16 -4 -6 -10 Q4 -14 11 -7 Q17 0 14 7 Q9 13 -2 12 Q-13 13 -15 6 Z"
        fill="#9aa1a6"
      />
      <path d="M-7 -5 Q-2 -8 4 -7" fill="none" stroke="#d4d8db" stroke-width={2.5} />
    </>
  ),
  myrtille: () => (
    <>
      <circle cx={0} cy={2} r={12} fill="#3f5aa8" />
      <path d="M-4 -9 L0 -5 L4 -9" fill="none" stroke="#25356b" stroke-width={2} />
      <circle cx={-5} cy={-1} r={2.5} fill="#8fa3dc" stroke="none" />
    </>
  ),
  cristal: () => (
    <>
      <path d="M0 -16 L9 -7 L9 7 L0 16 L-9 7 L-9 -7 Z" fill="#7fd3e8" />
      <path d="M0 -16 L-9 -7 L-9 7 L0 16 Z" fill="#b5ecf7" />
      <path d="M0 -16 V16" fill="none" />
    </>
  ),
  pomme: () => (
    <>
      <path
        d="M0 -8 C-8 -14 -16 -6 -14 3 C-12 13 -5 15 0 12 C5 15 12 13 14 3 C16 -6 8 -14 0 -8 Z"
        fill="#e0473a"
      />
      <path d="M0 -8 Q1 -13 3 -16" fill="none" stroke-width={2.5} />
      <path d="M3 -12 Q9 -17 13 -11 Q7 -8 3 -12 Z" fill="#6cb24a" />
      <path d="M-8 -3 Q-10 2 -8 6" fill="none" stroke="#f59a8f" stroke-width={2.5} />
    </>
  ),
  cerise: () => (
    <>
      <path d="M-2 0 Q2 -9 8 -15" fill="none" stroke={GREEN} stroke-width={2.5} />
      <path d="M7 -14 Q14 -17 15 -10 Q10 -9 7 -14 Z" fill="#6cb24a" />
      <circle cx={-2} cy={7} r={9} fill="#c8203a" />
      <circle cx={-5} cy={4} r={2.2} fill="#f0889a" stroke="none" />
    </>
  ),
  poire: () => (
    <>
      <path
        d="M0 -11 C-5 -11 -5 -4 -8 1 C-13 8 -9 15 0 15 C9 15 13 8 8 1 C5 -4 5 -11 0 -11 Z"
        fill="#c9d14c"
      />
      <path d="M0 -11 Q0 -14 2 -16" fill="none" stroke-width={2.5} />
      <path d="M2 -13 Q8 -17 11 -12 Q6 -10 2 -13 Z" fill="#6cb24a" />
    </>
  ),
  planche: () => (
    <g transform="rotate(-25)">
      <rect x={-17} y={-5} width={34} height={10} rx={1.5} fill="#d29a5a" />
      <path d="M-13 -1 H3 M-4 2 H13" fill="none" stroke="#a8743d" />
    </g>
  ),
  corde: () => (
    <>
      <circle cx={0} cy={0} r={14} fill="#e2c48a" />
      <circle cx={0} cy={0} r={9} fill="none" />
      <circle cx={0} cy={0} r={4} fill="#fffdf7" />
      <path d="M12 7 Q17 12 15 16" fill="none" stroke-width={3} />
    </>
  ),
  plume: () => (
    <g transform="rotate(30)">
      <path d="M0 -16 Q9 -6 4 10 L0 14 L-4 10 Q-9 -6 0 -16 Z" fill="#f2f0ff" />
      <path d="M0 -12 V16" fill="none" stroke="#8a86b8" stroke-width={1.5} />
    </g>
  ),
};

/** An empty place for a pile: its dashed outline on the ground (no container to draw). */
const ghostPile = (d: string) => () => (
  <>
    <path d="M-28 18 H28" fill="none" stroke="#8b6a3e" stroke-width={2.5} />
    <path d={d} fill="#f6ead3" stroke="#a9773f" stroke-width={2} stroke-dasharray="5 4" />
  </>
);

export const GROUP_ART: Readonly<Record<string, Art>> = {
  panier: () => (
    <>
      <path d="M-18 -4 Q0 -32 18 -4" fill="none" stroke="#a8743d" stroke-width={4} />
      <path d="M-26 -4 H26 L20 18 H-20 Z" fill="#d9a55b" />
      <path d="M-24 3 H24 M-22 10 H22" fill="none" stroke="#a8743d" />
      <path d="M-12 -4 L-10 18 M0 -4 V18 M12 -4 L10 18" fill="none" stroke="#a8743d" />
    </>
  ),
  sac: () => (
    <>
      <path d="M-14 -12 Q-24 -2 -23 9 Q-22 20 0 20 Q22 20 23 9 Q24 -2 14 -12 Z" fill="#cfb383" />
      <ellipse cx={0} cy={-13} rx={14} ry={4} fill="#8f7246" />
      <path d="M-15 -7 Q0 -3 15 -7" fill="none" stroke="#8f5a2b" stroke-width={2.5} />
    </>
  ),
  bouquet: () => (
    <>
      <path
        d="M-8 -16 Q-12 -22 -16 -20 M0 -16 V-22 M8 -16 Q12 -22 16 -20"
        fill="none"
        stroke={GREEN}
        stroke-width={3}
      />
      <path d="M-22 -16 H22 L4 20 H-4 Z" fill="#fbf3dc" />
      <path d="M-12 -16 L-1 20 M12 -16 L1 20" fill="none" stroke="#e5d6b0" />
      <path d="M-9 4 H9" fill="none" stroke="#e05a8a" stroke-width={4} />
      <path
        d="M0 4 Q-10 -2 -10 6 Q-6 9 0 4 Q10 -2 10 6 Q6 9 0 4 Z"
        fill="#f28bb5"
        stroke="#c0406e"
      />
    </>
  ),
  cageot: () => (
    <>
      <rect x={-27} y={-14} width={6} height={32} fill="#c98f4c" />
      <rect x={21} y={-14} width={6} height={32} fill="#c98f4c" />
      <rect x={-26} y={-11} width={52} height={7} fill="#e8bf7c" />
      <rect x={-26} y={-1} width={52} height={7} fill="#e8bf7c" />
      <rect x={-26} y={9} width={52} height={7} fill="#e8bf7c" />
    </>
  ),
  caisse: () => (
    <>
      <rect x={-26} y={-14} width={52} height={32} fill="#b98048" />
      <path d="M-26 -3 H26 M-26 8 H26" fill="none" stroke="#7a4f27" />
      <path d="M-22 15 L22 -11" fill="none" stroke="#7a4f27" stroke-width={3.5} />
    </>
  ),
  boîte: () => (
    <>
      <path d="M-22 -8 L-30 -18 L-8 -18 L0 -8 Z" fill="#e4bd84" />
      <path d="M22 -8 L30 -18 L8 -18 L0 -8 Z" fill="#e4bd84" />
      <rect x={-22} y={-8} width={44} height={26} fill="#d7a96b" />
      <path d="M-8 -8 V2 M8 -8 V2" fill="none" stroke="#b07f42" />
    </>
  ),
  coffre: () => (
    <>
      <path d="M-26 -4 V-10 Q-26 -22 0 -22 Q26 -22 26 -10 V-4 Z" fill="#b8743a" />
      <rect x={-26} y={-4} width={52} height={22} fill="#a8652f" />
      <path d="M-16 -21 V18 M16 -21 V18" fill="none" stroke="#e8c35a" stroke-width={4} />
      <rect x={-4} y={-7} width={8} height={9} rx={1.5} fill="#e8c35a" />
    </>
  ),
  rouleau: () => (
    <>
      <rect x={-18} y={-8} width={36} height={16} fill="#e6c88f" />
      <rect x={-25} y={-18} width={7} height={36} rx={2} fill="#a8743d" />
      <rect x={18} y={-18} width={7} height={36} rx={2} fill="#a8743d" />
    </>
  ),
  tas: ghostPile('M-24 17 Q-20 -12 0 -14 Q20 -12 24 17 Z'),
  pile: ghostPile('M-26 17 V-2 L-20 -10 H20 L26 -2 V17 Z'),
};

/** A thing to share, drawn at `x` `y`; a neutral token for a word without a drawing. */
export function Thing({ word, x, y }: { word: string; x: number; y: number }) {
  const Drawing = ITEM_ART[word];
  return (
    <g class="art" transform={`translate(${x} ${y})`}>
      {Drawing ? <Drawing /> : <circle class="item" r={12} />}
    </g>
  );
}

/** An empty group to fill, drawn at `x` `y`; a neutral tray for a word without a drawing. */
export function Group({ word, x, y }: { word: string; x: number; y: number }) {
  const Drawing = GROUP_ART[word];
  return (
    <g class="art" transform={`translate(${x} ${y})`}>
      {Drawing ? <Drawing /> : <path class="group" d="M-30 -20 H30 L22 20 H-22 Z" />}
    </g>
  );
}
