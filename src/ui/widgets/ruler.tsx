import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ALONG_DEGREES,
  RULER_BEFORE_MM,
  RULER_MM,
  SHEET,
  ZERO_NEAR_END_MM,
  type Point,
  type Pose,
  type Segment,
} from '../../core/sheet';
import type { ExerciseInput } from '../../core/types';
import { AnswerZone, Statement, Work } from '../slate';
import { Answer, Keypad, useEntry } from './keypad';
import type { WidgetProps } from './index';

/** The ruler in millimetres: its body around the graduations, the round handle that turns it. */
const BEFORE = RULER_BEFORE_MM;
const AFTER = 6;
const HEIGHT = 16;
const KNOB = { x: RULER_MM + AFTER + 7, y: HEIGHT / 2, r: 6.5 };
/** A finger that slid less than this (mm) before a second one came did not mean to move it. */
const SETTLE_MM = 1.5;

const degrees = (rad: number) => (rad * 180) / Math.PI;
const KNOB_ANGLE = degrees(Math.atan2(KNOB.y, KNOB.x));
const bearing = (a: Point, b: Point) => degrees(Math.atan2(b.y - a.y, b.x - a.x));

function toSheet(svg: SVGSVGElement, event: PointerEvent): Point {
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
    svg.getScreenCTM()!.inverse(),
  );
  return { x: point.x, y: point.y };
}

/** The ruler moved so its 0 is at `to`, exactly: laying the 0 on an end is the child's (#213). */
function moved(pose: Pose, to: Point): Pose {
  const x = Math.min(SHEET.width, Math.max(0, to.x));
  const y = Math.min(SHEET.height, Math.max(0, to.y));
  return { ...pose, x, y };
}

/**
 * The ruler turned to `angle` around its 0, its edge laid on a segment when it is close to it
 * and its 0 near an end of it (#214): the 0 never moves.
 */
function turned(pose: Pose, angle: number, lines: readonly Segment[]): Pose {
  let best = ALONG_DEGREES;
  for (const { from, to } of lines) {
    for (const [a, b] of [
      [from, to],
      [to, from],
    ]) {
      if (Math.hypot(a.x - pose.x, a.y - pose.y) > ZERO_NEAR_END_MM) continue;
      const along = bearing(a, b);
      const gap = Math.abs(((along - angle + 540) % 360) - 180);
      if (gap <= best) [best, angle] = [gap, along];
    }
  }
  return { ...pose, angle: Math.round((((angle + 540) % 360) - 180) * 100) / 100 };
}

/** One finger on the ruler or the paper; two turning the ruler; then nothing till all are up. */
type Gesture =
  | { mode: 'move' | 'turn' | 'paper'; id: number; offset: Point; pose: Pose; at: Point }
  | { mode: 'twist'; ids: [number, number]; pose: Pose; bearing: number }
  | { mode: 'done' };

const placed = (pose: Pose) => `translate(${pose.x} ${pose.y}) rotate(${pose.angle})`;

/** The see-through body of the ruler, under the segments. */
function RulerBody({ pose }: { pose: Pose }) {
  return (
    <g class="ruler" transform={placed(pose)}>
      <rect
        class="ruler-body"
        x={-BEFORE}
        y={0}
        width={RULER_MM + BEFORE + AFTER}
        height={HEIGHT}
        rx={1.5}
      />
    </g>
  );
}

/** The graduations and the round handle of the ruler, over the segments. */
function RulerMarks({ pose }: { pose: Pose }) {
  const ticks = Array.from({ length: RULER_MM + 1 }, (_, mm) => mm);
  return (
    <g class="ruler" transform={placed(pose)}>
      {ticks.map((mm) => {
        let length = 2.4;
        if (mm % 10 === 0) length = 5;
        else if (mm % 5 === 0) length = 3.6;
        return (
          <line key={mm} class={mm % 10 === 0 ? 'cm' : ''} x1={mm} x2={mm} y1={0} y2={length} />
        );
      })}
      {ticks
        .filter((mm) => mm % 10 === 0)
        .map((mm) => (
          <text key={mm} x={mm} y={9.6}>
            {mm / 10}
          </text>
        ))}
      <g class="knob">
        <circle cx={KNOB.x} cy={KNOB.y} r={KNOB.r} />
        <path d={`M${KNOB.x - 3} ${KNOB.y + 1.5} A3.2 3.2 0 1 1 ${KNOB.x + 2.4} ${KNOB.y + 2.2}`} />
      </g>
    </g>
  );
}

interface SheetProps {
  lines: readonly Segment[];
  /** Points drawn on the sheet: the ends of the segments, the start of a drawing. */
  points: readonly Point[];
  start: Pose;
  locked: boolean;
  /** A touch out of the ruler (drawing a segment). */
  onPaper?(point: Point, first: boolean): void;
  /** The ruler moved or turned. */
  onPose?(pose: Pose): void;
  class: string;
  data?: Record<string, string>;
  children?: ComponentChildren;
}

/**
 * The sheet with its segments and the ruler (#57): the ruler slides under the finger, without
 * any jump (#213); two fingers or the round handle at its end turn it around its 0, its edge
 * laid on a segment when close (#214). The ruler is see-through, the segments drawn over its
 * body and under its graduations, so they show whole.
 */
function Sheet({
  lines,
  points,
  start,
  locked,
  onPaper,
  onPose,
  class: name,
  data,
  children,
}: SheetProps) {
  const [pose, setPose] = useState(start);
  const latest = useRef(start);
  const gesture = useRef<Gesture | null>(null);
  const fingers = useRef(new Map<number, Point>());
  const svg = useRef<SVGSVGElement>(null);
  const set = (next: Pose) => {
    latest.current = next;
    setPose(next);
    onPose?.(next);
  };
  const follow = (id: number, point: Point, first: boolean) => {
    const now = gesture.current;
    if (!now || now.mode === 'done') return;
    if (now.mode === 'twist') {
      const [a, b] = now.ids.map((i) => fingers.current.get(i)!);
      const angle = now.pose.angle + bearing(a, b) - now.bearing;
      set(turned(latest.current, angle, lines));
    } else if (id !== now.id) return;
    else if (now.mode === 'turn')
      set(turned(latest.current, bearing(now.pose, point) - KNOB_ANGLE, lines));
    else if (now.mode === 'move') {
      set(moved(latest.current, { x: point.x - now.offset.x, y: point.y - now.offset.y }));
    } else onPaper?.(point, first);
  };
  const lift = (id: number) => {
    if (!fingers.current.delete(id)) return;
    const now = gesture.current;
    if (fingers.current.size === 0) gesture.current = null;
    else if (now?.mode === 'twist' || (now && now.mode !== 'done' && now.id === id)) {
      gesture.current = { mode: 'done' };
    }
  };
  return (
    <svg
      ref={svg}
      class={`sheet ${name}`}
      viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
      role="img"
      aria-label="Feuille et règle"
      data-ruler={`${Math.round(pose.x * 10) / 10},${Math.round(pose.y * 10) / 10},${pose.angle}`}
      {...data}
      onPointerDown={(event) => {
        if (locked) return;
        event.preventDefault();
        const id = event.pointerId;
        const point = toSheet(svg.current!, event);
        const now = gesture.current;
        if (now) {
          // A second finger while one holds the ruler: both turn it around its 0.
          if (now.mode !== 'move' && now.mode !== 'turn') return;
          const first = fingers.current.get(now.id)!;
          if (
            now.mode === 'move' &&
            Math.hypot(first.x - now.at.x, first.y - now.at.y) < SETTLE_MM
          ) {
            set(now.pose);
          }
          gesture.current = {
            mode: 'twist',
            ids: [now.id, id],
            pose: latest.current,
            bearing: bearing(first, point),
          };
        } else {
          const target = event.target as Element;
          let mode: 'move' | 'turn' | 'paper' = 'paper';
          if (target.closest('.knob')) mode = 'turn';
          else if (target.closest('.ruler')) mode = 'move';
          else if (!onPaper) return;
          const pose = latest.current;
          const offset = { x: point.x - pose.x, y: point.y - pose.y };
          gesture.current = { mode, id, offset, pose, at: point };
        }
        fingers.current.set(id, point);
        svg.current!.setPointerCapture(id);
        follow(id, point, true);
      }}
      onPointerMove={(event) => {
        const id = event.pointerId;
        if (locked || !fingers.current.has(id)) return;
        const point = toSheet(svg.current!, event);
        fingers.current.set(id, point);
        follow(id, point, false);
      }}
      onPointerUp={(event) => lift(event.pointerId)}
      onPointerCancel={(event) => lift(event.pointerId)}
    >
      <rect class="paper" width={SHEET.width} height={SHEET.height} rx={2} />
      <RulerBody pose={pose} />
      {lines.map(({ from, to }) => (
        <line
          key={`${from.x},${from.y}`}
          class="segment"
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
        />
      ))}
      {points.map((p) => (
        <circle key={`${p.x},${p.y}`} class="point" cx={p.x} cy={p.y} r={0.9} />
      ))}
      {children}
      <RulerMarks pose={pose} />
    </svg>
  );
}

/** Ends of the segments, each one once. */
function endsOf(lines: readonly Segment[]): Point[] {
  const ends: Point[] = [];
  for (const { from, to } of lines) {
    for (const p of [from, to]) {
      if (!ends.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.01)) ends.push(p);
    }
  }
  return ends;
}

/** Measuring with the ruler, the length typed on the keypad in two rows under the sheet. */
export function RulerMeasure({
  exercise,
  input,
  locked,
  right,
  shown,
  onSubmit,
}: WidgetProps<Extract<ExerciseInput, { kind: 'ruler' }>>) {
  const [sent, setSent] = useState<string | null>(null);
  const start = { ...input.ruler, angle: 0 };
  const pose = useRef<Pose>(start);
  const { entry, press } = useEntry(3, locked, (value) => {
    setSent(value);
    onSubmit(value, { ruler: pose.current });
  });
  const tried = !right && shown === null && entry === sent;
  return (
    <>
      <Work wide>
        <Statement text={exercise.statement} />
        <Sheet
          class="measure"
          lines={input.lines}
          points={endsOf(input.lines)}
          start={start}
          locked={locked}
          onPose={(next) => (pose.current = next)}
        />
      </Work>
      <AnswerZone>
        <div class="measured">
          <Answer entry={entry} right={right} shown={shown} tried={tried} />
          <span class="unit">{input.unit}</span>
        </div>
        <Keypad rows ready={entry !== ''} locked={locked} press={press} />
      </AnswerZone>
    </>
  );
}

/** A pencil stroke from the point: a thin band, which has a height to be seen and touched. */
function Stroke({ start, length, state }: { start: Point; length: number; state: string }) {
  return (
    <rect
      class={`drawn ${state}`}
      x={start.x}
      y={start.y - 0.4}
      width={length}
      height={0.8}
      rx={0.4}
    />
  );
}

/**
 * Drawing a segment from the point (#57): the finger draws it along the sheet from the point,
 * to the millimetre; the ruler helps to stop at the right graduation. Keyboard: arrows, Enter.
 */
export function RulerDraw({
  exercise,
  input,
  locked,
  right,
  shown,
  onSubmit,
}: WidgetProps<Extract<ExerciseInput, { kind: 'draw' }>>) {
  const { start } = input;
  const [length, setLength] = useState(0);
  const [sent, setSent] = useState<number | null>(null);
  const latest = useRef(0);
  const set = (value: number) => {
    latest.current = Math.min(RULER_MM, Math.max(0, Math.round(value)));
    setLength(latest.current);
  };
  const submit = () => {
    if (locked || latest.current === 0) return;
    setSent(latest.current);
    onSubmit(String(latest.current));
  };
  const keys = useRef({ locked, submit });
  keys.current = { locked, submit };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (keys.current.locked) return;
      const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (move !== undefined) set(latest.current + move);
      else if (event.key === 'Enter') keys.current.submit();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const shownLength = shown === null ? null : Number(shown);
  let state = 'placed';
  if (right) state = 'right';
  else if (sent === length) state = 'tried';
  return (
    <>
      <Work wide>
        <Statement text={exercise.statement} />
        <Sheet
          class="draw"
          lines={[]}
          points={[start]}
          start={{ ...input.ruler, angle: 0 }}
          locked={locked}
          data={{ 'data-length': String(length) }}
          onPaper={(point) => set(point.x - start.x)}
        >
          {length > 0 && <Stroke start={start} length={length} state={state} />}
          {shownLength !== null && <Stroke start={start} length={shownLength} state="shown" />}
        </Sheet>
      </Work>
      <AnswerZone>
        <button
          type="button"
          class="submit"
          disabled={locked || length === 0}
          onPointerDown={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          ✓ Valider
        </button>
      </AnswerZone>
    </>
  );
}
