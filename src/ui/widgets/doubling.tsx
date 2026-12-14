const BOX_WIDTH = 100;
const BOX_HEIGHT = 64;
const GAP = 52;
/** Room over the boxes for the jumps and their word. */
const OVER = 58;

/**
 * A number doubled again and again (#180), or taken away from step by step (#230): a box per
 * number, a jump with its label from each to the next; a number to find has a dashed box and a
 * « ? », in the colour of the answer box.
 */
export function JumpsFigure({
  values,
  labels,
}: {
  values: readonly (number | null)[];
  labels: readonly string[];
}) {
  const step = BOX_WIDTH + GAP;
  const width = values.length * step - GAP;
  return (
    <svg
      class="jumps"
      viewBox={`-4 -4 ${width + 8} ${OVER + BOX_HEIGHT + 8}`}
      style={{ maxWidth: `${width + 8}px` }}
    >
      {values.slice(1).map((_, i) => {
        const from = i * step + BOX_WIDTH * 0.62;
        const to = (i + 1) * step + BOX_WIDTH * 0.38;
        const middle = (from + to) / 2;
        return (
          <g key={i} class="jump">
            <path d={`M${from} ${OVER - 4} Q${middle} ${OVER - 52} ${to} ${OVER - 4}`} />
            <path
              class="head"
              d={`M${to - 6} ${OVER - 18} L${to} ${OVER - 4} L${to - 15} ${OVER - 3}`}
            />
            <text x={middle} y={OVER - 34}>
              {labels[i]}
            </text>
          </g>
        );
      })}
      {values.map((value, i) => (
        <g key={i} class={value === null ? 'box asked' : 'box'}>
          <rect x={i * step} y={OVER} width={BOX_WIDTH} height={BOX_HEIGHT} rx={14} />
          <text x={i * step + BOX_WIDTH / 2} y={OVER + BOX_HEIGHT / 2 + 13}>
            {value ?? '?'}
          </text>
        </g>
      ))}
    </svg>
  );
}
