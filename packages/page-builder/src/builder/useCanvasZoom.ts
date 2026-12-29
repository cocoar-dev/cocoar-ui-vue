import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue';

/**
 * Canvas zoom for the builder.
 *
 * Scaling with `transform`, not the `zoom` property: `zoom` relayouts, so the
 * authored page would resolve its responsive rules against a different width
 * than the real viewport — an editor must not silently change the layout it is
 * showing. The cost is that a transform never affects the layout box, so the
 * scrollable area has to be re-derived from the content size.
 *
 * The content's own width is pinned to the viewport width it would have at
 * 100%. Without that pin the content would fill the scaled frame, whose size is
 * computed from the content — a feedback loop that collapses the canvas to a
 * couple of pixels.
 *
 * It starts fitted: the simulated device is usually wider than the pane, and
 * the middle of the page would lie out of sight. The scrolling element needs
 * `scrollbar-gutter: stable`, or a scrollbar that comes and goes with the
 * fitted height would change the width it is fitted to.
 *
 * Pointer hit-testing needs no changes: the DnD engine works in client
 * coordinates throughout and `getBoundingClientRect()` already reports the
 * transformed rect.
 */
export const CANVAS_ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;

const FULL_SIZE = 1;
const MIN_ZOOM = CANVAS_ZOOM_STEPS[0];
const MAX_ZOOM = CANVAS_ZOOM_STEPS[CANVAS_ZOOM_STEPS.length - 1];

const clamp = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

export interface CanvasZoomOptions {
  /**
   * Pin the content to the viewport's width. Required whenever the content has
   * no intrinsic width — the editor canvas always, and the preview while its
   * frame is fluid (`width: 100%`). Without the pin, measuring a
   * percentage-width child to size its own parent feeds back and collapses it.
   * A frame with a simulated device width must NOT be pinned; it keeps its own.
   */
  pinToViewportWidth?: boolean | Ref<boolean>;
  /**
   * Overrides the pinned width, e.g. once the editor simulates a device width.
   * Ignored unless `pinToViewportWidth` is set.
   */
  pinnedWidth?: Ref<number | null | undefined>;
}

export function useCanvasZoom(
  viewportRef: Ref<HTMLElement | null>,
  contentRef: Ref<HTMLElement | null>,
  options: CanvasZoomOptions = {},
) {
  const pinWidth = computed(() => {
    const option = options.pinToViewportWidth ?? false;
    return typeof option === 'boolean' ? option : option.value;
  });
  /** Layout width the content is pinned to — the viewport's content box. */
  const viewportWidth = ref<number | null>(null);
  const contentWidth = ref<number | null>(null);
  const contentHeight = ref<number | null>(null);
  /** The width the content is actually laid out at, whatever pins it. */
  const pinnedWidth = computed(() => {
    if (!pinWidth.value) return null;
    const override = options.pinnedWidth?.value;
    return override ?? viewportWidth.value;
  });
  const layoutWidth = computed(() => (pinWidth.value ? pinnedWidth.value : contentWidth.value));

  /** The level the author picked; null while the canvas fits its pane. */
  const pickedZoom = ref<number | null>(null);
  const isFitted = computed(() => pickedZoom.value === null);
  /** The whole width in view, in whole percent and never enlarged. */
  const fittingZoom = computed(() => {
    if (!viewportWidth.value || !layoutWidth.value) return FULL_SIZE;
    return clamp(Math.min(FULL_SIZE, Math.floor((viewportWidth.value / layoutWidth.value) * 100) / 100));
  });
  const zoom = computed(() => pickedZoom.value ?? fittingZoom.value);

  let viewportObserver: ResizeObserver | null = null;
  let contentObserver: ResizeObserver | null = null;

  function measureViewport() {
    const el = viewportRef.value;
    if (!el) return;
    const style = getComputedStyle(el);
    const inner = el.clientWidth
      - parseFloat(style.paddingLeft || '0')
      - parseFloat(style.paddingRight || '0');
    viewportWidth.value = inner > 0 ? inner : null;
  }

  function measureContent() {
    // offsetWidth/Height are pre-transform, i.e. the untouched layout size.
    const el = contentRef.value;
    contentWidth.value = el?.offsetWidth ?? null;
    contentHeight.value = el?.offsetHeight ?? null;
  }

  function observe(el: HTMLElement | null, onChange: () => void): ResizeObserver | null {
    if (!el || typeof ResizeObserver === 'undefined') return null;
    const observer = new ResizeObserver(() => onChange());
    observer.observe(el);
    onChange();
    return observer;
  }

  watch(viewportRef, (el) => {
    viewportObserver?.disconnect();
    viewportObserver = observe(el, measureViewport);
  }, { immediate: true });

  watch(contentRef, (el) => {
    contentObserver?.disconnect();
    contentObserver = observe(el, measureContent);
  }, { immediate: true });

  onBeforeUnmount(() => {
    viewportObserver?.disconnect();
    contentObserver?.disconnect();
    viewportObserver = contentObserver = null;
  });

  const contentStyle = computed(() => {
    const style: Record<string, string> = {};
    if (pinWidth.value && pinnedWidth.value != null) style.width = `${pinnedWidth.value}px`;
    if (zoom.value !== 1) {
      style.transform = `scale(${zoom.value})`;
      style.transformOrigin = 'top left';
    }
    return style;
  });

  /** Reserves the space the scaled content occupies, which a transform does not. */
  const frameStyle = computed(() => {
    if (zoom.value === 1 || layoutWidth.value === null || contentHeight.value === null) return {};
    return {
      width: `${layoutWidth.value * zoom.value}px`,
      height: `${contentHeight.value * zoom.value}px`,
    };
  });

  function setZoom(value: number) {
    pickedZoom.value = clamp(value);
  }

  /**
   * Moves to the neighbouring step. Written against the current value rather
   * than an index, because a typed level like 47% sits between steps — indexing
   * would jump past 50% to 75%.
   */
  function step(direction: 1 | -1) {
    const EPSILON = 0.001;
    if (direction > 0) {
      setZoom(CANVAS_ZOOM_STEPS.find((s) => s > zoom.value + EPSILON) ?? MAX_ZOOM);
      return;
    }
    const lower = CANVAS_ZOOM_STEPS.filter((s) => s < zoom.value - EPSILON);
    setZoom(lower.length > 0 ? lower[lower.length - 1] : MIN_ZOOM);
  }

  function reset() {
    setZoom(FULL_SIZE);
  }

  /** Follows the width of the pane again, until the author picks a level. */
  function fit() {
    pickedZoom.value = null;
  }

  return { zoom, isFitted, setZoom, step, reset, fit, contentStyle, frameStyle };
}
