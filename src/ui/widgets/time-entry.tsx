import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { parseTime, timeText } from '../../core/time';
import type { ExerciseInput } from '../../core/types';
import { Keypad, type Key } from './keypad';
import type { WidgetProps } from './index';

const FIELDS = [
  { name: 'hours', unit: 'h', label: 'Heures' },
  { name: 'minutes', unit: 'min', label: 'Minutes' },
  { name: 'seconds', unit: 's', label: 'Secondes' },
] as const;

/**
 * A digit typed in box `at`, each box up to its `limits`: a full box starts again, a digit that
 * cannot follow goes on to the next box (« 1h35 » typed 1, 3, 5), and the cursor goes on when
 * no digit can follow.
 */
export function typeDigit(
  values: readonly string[],
  at: number,
  key: string,
  limits: readonly number[],
): { values: string[]; at: number } {
  const next = [...values];
  const value = values[at].length >= 2 ? key : values[at] + key;
  const last = values.length - 1;
  if (value.length === 2 && Number(value) > limits[at] && at < last) {
    next[at + 1] = '';
    return typeDigit(next, at + 1, key, limits);
  }
  next[at] = value;
  const full = value.length === 2 || Number(value) * 10 > limits[at];
  return { values: next, at: full ? Math.min(at + 1, last) : at };
}

/**
 * A time written in its boxes (#55), as at school: « 14h10 », or « 3h45min20s ». The hours box
 * is orange like the hour hand, the minutes box blue like the minute hand. A touch on a box
 * empties it to write it again; the cursor goes on by itself when a box is full, or on a touch
 * of the « h » between the boxes: « 1h23 » is typed 1, h, 2, 3, as it is written.
 * Keyboard: digits, Backspace, Enter, `h` or the arrows from box to box.
 */
export function TimeEntry({
  input,
  locked,
  right,
  shown,
  onSubmit,
}: WidgetProps<Extract<ExerciseInput, { kind: 'time' }>>) {
  const fields = input.seconds ? FIELDS : FIELDS.slice(0, 2);
  const limits = [input.maxHours, 59, 59];
  const [values, setValues] = useState<string[]>(fields.map(() => ''));
  const [active, setActive] = useState(0);
  const [sent, setSent] = useState<string | null>(null);
  // Fast typing comes before the next render: read and write the latest state here.
  const latest = useRef({ values, active });
  const update = (next: string[], at: number) => {
    latest.current = { values: next, active: at };
    setValues(next);
    setActive(at);
  };
  const answerOf = (boxes: readonly string[]) =>
    timeText({
      hours: Number(boxes[0]),
      minutes: Number(boxes[1]),
      ...(input.seconds ? { seconds: Number(boxes[2]) } : {}),
    });

  /** A number: on to that box, from the unit before it (« 3 » then « h » stays on the minutes). */
  const press = (key: Key | 'next' | 'previous' | number) => {
    if (locked) return;
    const { values: now, active: at } = latest.current;
    if (typeof key === 'number') return update(now, key);
    if (key === 'submit') {
      if (now[0] === '') return;
      const answer = answerOf(now);
      setSent(answer);
      onSubmit(answer);
      return;
    }
    if (key === 'next') return update(now, Math.min(at + 1, fields.length - 1));
    if (key === 'previous') return update(now, Math.max(at - 1, 0));
    const next = [...now];
    if (key === 'erase') {
      if (now[at] === '' && at > 0) {
        next[at - 1] = now[at - 1].slice(0, -1);
        return update(next, at - 1);
      }
      next[at] = now[at].slice(0, -1);
      return update(next, at);
    }
    const typed = typeDigit(now, at, key, limits);
    update(typed.values, typed.at);
  };
  const pressRef = useRef(press);
  pressRef.current = press;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const key = event.key;
      if (/^\d$/.test(key)) pressRef.current(key as Key);
      else if (key === 'Backspace') pressRef.current('erase');
      else if (key === 'Enter') pressRef.current('submit');
      else if (key === 'h') pressRef.current(1);
      else if (key === ':' || key === 'ArrowRight') pressRef.current('next');
      else if (key === 'ArrowLeft') pressRef.current('previous');
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const shownTime = shown === null ? null : parseTime(shown);
  const pad = (n: number | undefined) => String(n ?? 0).padStart(2, '0');
  const boxes = shownTime
    ? [String(shownTime.hours), pad(shownTime.minutes), pad(shownTime.seconds)]
    : values;
  let state = '';
  if (right) state = ' right';
  else if (shownTime) state = ' shown';
  else if (sent !== null && sent === answerOf(values)) state = ' tried';
  return (
    <>
      <div
        class={`time-entry${input.seconds ? ' with-seconds' : ''}`}
        aria-label={shown === null ? 'Ta réponse' : 'La réponse'}
      >
        {fields.map((field, i) => (
          <Fragment key={field.name}>
            <button
              type="button"
              class={`box ${field.name}${state}${!state && i === active && !locked ? ' active' : ''}`}
              aria-label={field.label}
              disabled={locked}
              onPointerDown={(event) => {
                event.preventDefault();
                if (locked) return;
                const next = [...latest.current.values];
                next[i] = '';
                update(next, i);
              }}
            >
              {boxes[i]}
            </button>
            {/* « 14h10 »: the minutes need no unit, unless a duration or the seconds. */}
            {i < fields.length - 1 ? (
              <button
                type="button"
                class="unit"
                disabled={locked}
                onPointerDown={(event) => {
                  event.preventDefault();
                  press(i + 1);
                }}
              >
                {field.unit}
              </button>
            ) : (
              (field.name !== 'minutes' || input.duration) && <span class="unit">{field.unit}</span>
            )}
          </Fragment>
        ))}
      </div>
      <Keypad ready={values[0] !== ''} locked={locked} press={press} />
    </>
  );
}
