/** Zoom of the whole page (index.html): below 1 on a screen smaller than the tablet. */
export function pageZoom(): number {
  return Number(document.documentElement.style.zoom) || 1;
}
