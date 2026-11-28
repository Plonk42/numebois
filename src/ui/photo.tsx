import { useState } from 'preact/hooks';

/** How long the flash and the words stay after a photo. */
const SAID_MS = 2500;

const two = (n: number) => String(n).padStart(2, '0');

/** `paysage-2026-11-28-15h30-12.jpg`: in the order of the day, never twice the same. */
export function photoName(date: Date): string {
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  const time = `${two(date.getHours())}h${two(date.getMinutes())}-${two(date.getSeconds())}`;
  return `paysage-${day}-${time}.jpg`;
}

/** Downloaded, the photo lands in the device's Download folder, which the gallery shows. */
function keep(photo: Blob, name: string): void {
  const url = URL.createObjectURL(photo);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  // Some browsers read the address after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

interface Props {
  /** Place in the column of round buttons on the right, under the sound button. */
  row: number;
  onTake(): Promise<Blob | null>;
}

/** A camera: the landscape as the child sees it, kept in the gallery of the tablet. */
export function PhotoButton({ row, onTake }: Props) {
  const [taken, setTaken] = useState(false);
  const take = () => {
    if (taken) return;
    void onTake().then((photo) => {
      if (!photo) return;
      keep(photo, photoName(new Date()));
      setTaken(true);
      setTimeout(() => setTaken(false), SAID_MS);
    });
  };
  return (
    <>
      <button
        id="photo-button"
        type="button"
        aria-label="Prendre une photo"
        style={{ top: `${12 + 68 * row}px` }}
        onPointerDown={take}
      >
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path class="body" d="M4 11h6l2-4h8l2 4h6v15H4z" />
          <circle class="lens" cx="16" cy="18" r="5" />
        </svg>
      </button>
      {taken && (
        <>
          <div id="photo-flash" />
          <p id="photo-said" style={{ top: `${12 + 68 * row}px` }}>
            Ta photo est dans la galerie.
          </p>
        </>
      )}
    </>
  );
}
