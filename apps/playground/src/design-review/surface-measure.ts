// Compare the same slice even when the page itself is scrolled. For the
// collection the listbox, not the virtual spacer or overscan, is the slice.
export function measureSurface(root: HTMLElement) {
  const box = root.getBoundingClientRect();
  const viewport = root.querySelector('[role=listbox]')?.getBoundingClientRect();
  const top = viewport?.top ?? box.top;
  const bottom = viewport?.bottom ?? Math.min(box.bottom, top + 480);
  const entries = Array.from(root.querySelectorAll<HTMLElement>('[data-entry]'));
  const label = root.querySelector('[data-label]');
  const style = label && getComputedStyle(label);
  let anchor: number | undefined;
  let visible = 0;
  let wraps = 0;
  const range = document.createRange();
  for (const entry of entries) {
    const rect = entry.getBoundingClientRect();
    // Prefer a selected order only while it is actually on screen. Otherwise
    // preserve the first visible order, even after scrolling past the selection.
    if (viewport && rect.bottom > top && rect.top < bottom) {
      if (!anchor || entry.classList.contains('selected')) anchor = Number(entry.dataset.order);
    }
    if (rect.top < top - 0.5 || rect.bottom > bottom + 0.5) continue;
    visible++;
    range.selectNodeContents(entry.querySelector('[data-label]')!);
    wraps += Math.max(0, range.getClientRects().length - 1);
  }
  return {
    anchor,
    height: Math.round(box.height),
    width: Math.round(box.width),
    type: style ? style.fontSize + ' / ' + style.lineHeight : '–',
    visible,
    wraps,
  };
}

export type SurfaceMeasure = ReturnType<typeof measureSurface>;
