import { Group, Thing } from './share-art';

const CELL = 40;
/** At most this many things in a row, every row full. */
const MAX_ROW = 6;
const GROUP_W = 64;
const GROUP_GAP = 16;
const GROUP_H = 48;
/** On screen, a pixel of the drawing is a little more: things large enough to recognise. */
const ZOOM = 1.3;

/** Things in a row: the largest divisor of `items` up to MAX_ROW, so no row is left short (#241). */
export function rowOf(items: number): number {
  for (let row = Math.min(items, MAX_ROW); row > 1; row--) if (items % row === 0) return row;
  return Math.min(items, MAX_ROW);
}

/**
 * Things to share out (#175), drawn as the things of the decor in full rows, and under them the
 * empty groups to fill, drawn as theirs (#241).
 */
export function ShareFigure({
  items,
  groups,
  item,
  group,
}: {
  items: number;
  groups: number;
  item: string;
  group: string;
}) {
  const row = rowOf(items);
  const rows = Math.ceil(items / row);
  const itemsWidth = row * CELL;
  const groupsWidth = groups * GROUP_W + (groups - 1) * GROUP_GAP;
  const width = Math.max(itemsWidth, groupsWidth);
  const top = rows * CELL;
  const height = top + (groups > 0 ? GROUP_H + 16 : 0);
  const x0 = (width - itemsWidth) / 2;
  const g0 = (width - groupsWidth) / 2;
  return (
    <svg
      class="share"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: `${width * ZOOM}px` }}
      aria-label={groups > 0 ? `${items} à partager en ${groups}` : `${items} à ranger`}
    >
      {Array.from({ length: items }, (_, i) => (
        <Thing
          key={i}
          word={item}
          x={x0 + ((i % row) + 0.5) * CELL}
          y={(Math.floor(i / row) + 0.5) * CELL}
        />
      ))}
      {Array.from({ length: groups }, (_, i) => (
        <Group
          key={`g${i}`}
          word={group}
          x={g0 + i * (GROUP_W + GROUP_GAP) + GROUP_W / 2}
          y={top + 16 + GROUP_H / 2}
        />
      ))}
    </svg>
  );
}
