/** Rank names over the columns of the table, from the thousands. */
const COLUMNS = ['milliers', 'centaines', 'dizaines', 'unités'];

/** The place-value table: one coloured column per rank, its digit under it. */
export function PlaceValueFigure({ digits }: { digits: readonly number[] }) {
  const columns = COLUMNS.slice(COLUMNS.length - digits.length);
  return (
    <div class="place-value" style={{ gridTemplateColumns: `repeat(${digits.length}, 1fr)` }}>
      {columns.map((name, i) => (
        <span key={name} class={`rank r${digits.length - 1 - i}`}>
          {name}
        </span>
      ))}
      {digits.map((digit, i) => (
        <b key={i} class={`r${digits.length - 1 - i}`}>
          {digit}
        </b>
      ))}
    </div>
  );
}

const CELL = 5.6;
const PLATE = CELL * 10;
const BAR = CELL;
/** A small square is a cell; a cell apart from the next one, to stay easy to count. */
const UNIT = CELL;
const UNIT_GAP = CELL;
const GAP = 8;
const BAR_GAP = CELL;
const PLATE_COLUMNS = 3;

/** A square of 10 × 10 cells, or a column of 10 cells. */
function Grid({ x, y, columns }: { x: number; y: number; columns: number }) {
  const width = columns === 10 ? PLATE : BAR;
  const lines: string[] = [];
  for (let i = 1; i < 10; i++) {
    lines.push(`M${x} ${y + i * CELL}h${width}`);
    if (columns === 10) lines.push(`M${x + i * CELL} ${y}v${PLATE}`);
  }
  return (
    <g>
      <rect x={x} y={y} width={width} height={PLATE} rx={columns === 10 ? 2 : 1} />
      <path d={lines.join('')} />
    </g>
  );
}

/**
 * Base-ten blocks, hundreds on the left, tens in the middle, units on the right: plates of
 * 10 × 10 cells in rows of three, bars of 10 cells side by side, small squares the size of a cell,
 * three by three.
 */
export function BlocksFigure({
  hundreds,
  tens,
  units,
}: {
  hundreds: number;
  tens: number;
  units: number;
}) {
  const plateRows = Math.ceil(hundreds / PLATE_COLUMNS);
  const height = Math.max(PLATE, plateRows * PLATE + (plateRows - 1) * GAP);
  const platesWidth = Math.min(hundreds, PLATE_COLUMNS) * (PLATE + GAP) - GAP;
  const barsX = platesWidth + 3 * GAP;
  const barsWidth = tens * (BAR + BAR_GAP) - BAR_GAP;
  const unitsX = barsX + barsWidth + 3 * GAP;
  const unitRows = Math.ceil(units / 3);
  const width = unitsX + Math.min(units, 3) * (UNIT + UNIT_GAP) - UNIT_GAP;
  return (
    <svg class="blocks" viewBox={`-2 -2 ${width + 4} ${height + 4}`}>
      <g class="r2">
        {Array.from({ length: hundreds }, (_, i) => (
          <Grid
            key={i}
            x={(i % PLATE_COLUMNS) * (PLATE + GAP)}
            y={Math.floor(i / PLATE_COLUMNS) * (PLATE + GAP)}
            columns={10}
          />
        ))}
      </g>
      <g class="r1">
        {Array.from({ length: tens }, (_, i) => (
          <Grid key={i} x={barsX + i * (BAR + BAR_GAP)} y={height - PLATE} columns={1} />
        ))}
      </g>
      <g class="r0">
        {Array.from({ length: units }, (_, i) => (
          <rect
            key={i}
            x={unitsX + (i % 3) * (UNIT + UNIT_GAP)}
            y={height - (unitRows - Math.floor(i / 3)) * (UNIT + UNIT_GAP) + UNIT_GAP}
            width={UNIT}
            height={UNIT}
            rx={1}
          />
        ))}
      </g>
    </svg>
  );
}

const DOT_GAP = 52;
/** Right of a row, its « + », then its term from this far. */
const PLUS_GAP = 12;
const TERM_GAP = 36;
/** Rough width of a character of a term, to leave it room. */
const SUM_CHAR = 13;
/** Between a grid and the same grid turned: the arrow of the turn. */
const TURN_ROOM = 120;

/** The last term of `rows` rows of `columns`: « 4 = 12 ». */
const lastTerm = (rows: number, columns: number) => `${columns} = ${rows * columns}`;

interface DotGridProps {
  x: number;
  y: number;
  rows: number;
  columns: number;
  sums?: boolean;
  /** Whether the dot of this row and column has the second colour. */
  other(row: number, column: number): boolean;
  /** The grid turns a quarter turn as it comes. */
  turning?: boolean;
}

function DotGrid({ x, y, rows, columns, sums = false, other, turning = false }: DotGridProps) {
  const right = columns * DOT_GAP;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g class={turning ? 'turning' : undefined}>
        {Array.from({ length: rows * columns }, (_, i) => {
          const row = Math.floor(i / columns);
          const column = i % columns;
          return (
            <circle
              key={i}
              class={other(row, column) ? 'other' : undefined}
              cx={(column + 0.5) * DOT_GAP}
              cy={(row + 0.5) * DOT_GAP}
              r={DOT_GAP * 0.32}
            />
          );
        })}
      </g>
      {sums &&
        Array.from({ length: rows }, (_, row) => (
          <g key={row}>
            {row > 0 && (
              <text x={right + PLUS_GAP} y={(row + 0.5) * DOT_GAP}>
                +
              </text>
            )}
            <text x={right + TERM_GAP} y={(row + 0.5) * DOT_GAP}>
              {row === rows - 1 ? lastTerm(rows, columns) : columns}
            </text>
          </g>
        ))}
    </g>
  );
}

/**
 * `rows × columns` as rows of dots, one colour a row out of two to count them by rows, with
 * `sums` their addition, a term at the end of each row: 4 + 4 + 4 = 12. With `turned`, the same
 * dots a quarter turn later beside them, each keeping its colour: the rows become columns,
 * `columns` rows of `rows`.
 */
export function DotsFigure({
  rows,
  columns,
  sums = false,
  turned = false,
}: {
  rows: number;
  columns: number;
  sums?: boolean;
  turned?: boolean;
}) {
  const widthOf = (high: number, wide: number) =>
    wide * DOT_GAP + (sums ? TERM_GAP + lastTerm(high, wide).length * SUM_CHAR : 0);
  const height = (turned ? Math.max(rows, columns) : rows) * DOT_GAP;
  const turnedX = widthOf(rows, columns) + TURN_ROOM;
  const width = turned ? turnedX + widthOf(columns, rows) : widthOf(rows, columns);
  const label = `${rows} rangées de ${columns} points`;
  return (
    <svg
      class="dots"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: `${width}px` }}
      aria-label={turned ? `${label}, puis ${columns} rangées de ${rows}` : label}
    >
      <DotGrid
        x={0}
        y={(height - rows * DOT_GAP) / 2}
        rows={rows}
        columns={columns}
        sums={sums}
        other={(row) => row % 2 === 1}
      />
      {turned && (
        <>
          <g
            class="turn"
            transform={`translate(${widthOf(rows, columns) + TURN_ROOM / 2} ${height / 2})`}
          >
            <path class="arc" d="M-22.5 13A26 26 0 1 1 13 22.5" />
            <path class="head" d="M7 12.1L19 32.9L0.9 26Z" />
          </g>
          {/* The first row becomes the last column. */}
          <DotGrid
            x={turnedX}
            y={(height - columns * DOT_GAP) / 2}
            rows={columns}
            columns={rows}
            sums={sums}
            other={(_, column) => (rows - 1 - column) % 2 === 1}
            turning
          />
        </>
      )}
    </svg>
  );
}

/** Between the two parts of a cut grid, the dashed cut. */
const SPLIT_ROOM = 44;
/** Over a cut grid, how many dots each part has in a row; under it, its product. */
const SPLIT_LABEL = 44;

/**
 * `rows × columns` with each row cut after `split` dots (#181): the two parts apart, in the
 * colours of the tens and the units, how many dots in a row of each written over it, and with
 * `products` its product under it: 4 × 13 is 4 × 10 and 4 × 3.
 */
export function SplitDotsFigure({
  rows,
  columns,
  split,
  products = false,
}: {
  rows: number;
  columns: number;
  split: number;
  products?: boolean;
}) {
  const parts = [
    { n: split, x: 0, rank: 'r1' },
    { n: columns - split, x: split * DOT_GAP + SPLIT_ROOM, rank: 'r0' },
  ];
  const width = parts[1].x + parts[1].n * DOT_GAP;
  const bottom = SPLIT_LABEL + rows * DOT_GAP;
  const height = bottom + (products ? SPLIT_LABEL : 0);
  const cutX = split * DOT_GAP + SPLIT_ROOM / 2;
  return (
    <svg
      class="dots split"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: `${width}px` }}
      aria-label={`${rows} rangées de ${split} points et ${rows} rangées de ${columns - split}`}
    >
      <path class="cut" d={`M${cutX} ${SPLIT_LABEL - 6}V${bottom + 6}`} />
      {parts.map(({ n, x, rank }) => (
        <g key={rank} class={rank}>
          <text class="part" x={x + (n * DOT_GAP) / 2} y={SPLIT_LABEL / 2}>
            {n}
          </text>
          <DotGrid x={x} y={SPLIT_LABEL} rows={rows} columns={n} other={() => false} />
          {products && (
            <text class="part" x={x + (n * DOT_GAP) / 2} y={bottom + SPLIT_LABEL / 2}>
              {`${rows} × ${n} = ${rows * n}`}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
