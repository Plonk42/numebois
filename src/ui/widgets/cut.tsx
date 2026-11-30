const WIDTH = 440;
const BOX = { width: 180, height: 64, y: 104 };
const LEFT = 20;
const RIGHT = WIDTH - LEFT - BOX.width;

/**
 * `value × factor` cut in two (#181): the tens and the units of `value` in their colours, each
 * times `factor` in a box of the same colour; with `products`, each product under its box, then
 * their sum: 23 × 7 is 20 × 7 = 140 and 3 × 7 = 21, 140 + 21.
 */
export function CutFigure({
  value,
  factor,
  products = false,
}: {
  value: number;
  factor: number;
  products?: boolean;
}) {
  const units = value % 10;
  const tens = value - units;
  const parts = [
    { n: tens, x: LEFT, rank: 'r1' },
    { n: units, x: RIGHT, rank: 'r0' },
  ];
  const height = products ? 300 : 230;
  return (
    <svg
      class="cut-figure"
      viewBox={`0 0 ${WIDTH} ${height}`}
      style={{ maxWidth: `${WIDTH}px` }}
      aria-label={`${value} × ${factor}, c’est ${tens} × ${factor} et ${units} × ${factor}`}
    >
      <text class="whole" x={WIDTH / 2} y={44}>
        <tspan class="r1">{Math.floor(value / 10)}</tspan>
        <tspan class="r0">{units}</tspan>
        {` × ${factor}`}
      </text>
      {parts.map(({ n, x, rank }) => (
        <g key={rank} class={rank}>
          <path class="branch" d={`M${WIDTH / 2} 62L${x + BOX.width / 2} ${BOX.y - 4}`} />
          <rect x={x} y={BOX.y} width={BOX.width} height={BOX.height} rx={14} />
          <text x={x + BOX.width / 2} y={BOX.y + BOX.height / 2 + 12}>
            {`${n} × ${factor}`}
          </text>
          <text x={x + BOX.width / 2} y={BOX.y + BOX.height + 50}>
            {`= ${products ? n * factor : '?'}`}
          </text>
        </g>
      ))}
      {products && (
        <text class="whole" x={WIDTH / 2} y={height - 20}>
          <tspan class="r1">{tens * factor}</tspan>
          {' + '}
          <tspan class="r0">{units * factor}</tspan>
        </text>
      )}
    </svg>
  );
}
