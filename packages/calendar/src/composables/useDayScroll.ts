/**
 * `useDayScroll` — the days of a vertical time grid scroll sideways
 * (builder `dayScroll`), instead of paging.
 *
 * The state is one number, `position`: days from the host's anchor
 * date to the first day in view, fractional while the days move. The
 * surface derives both the window of rendered days and the translate
 * from it, so the window can move on under the finger without a jump.
 *
 * Responsibilities:
 *   - one axis per gesture: a touch that starts clearly sideways (past
 *     the threshold, twice as far sideways as up or down) moves the days
 *     and keeps the page from scrolling; any other leaves it to native
 *     vertical scrolling (`touch-action: pan-y` on the columns)
 *   - momentum: the release velocity carries up to `MAX_MOMENTUM_DAYS`
 *     further; the days always come to rest on the start of a day
 *   - our own glide (rAF, ease-out), not `scrollTo({ behavior })`: it
 *     starts reliably right after a flick and can be caught by a finger
 *   - tap vs. pan: a touch that never moves is a tap (`onTap`)
 *   - horizontal wheel / trackpad scrolling, settled on a day after it stops
 *   - `prefers-reduced-motion`: no glide, the days jump to rest
 *
 * The same pointer contract as `usePageSwipe`, so the grid hands it
 * presses on free slots, on the day names and (with `eventDrag(false)`)
 * on events.
 *
 * Internal — not exported from the package barrel.
 */

import { onBeforeUnmount, ref, type Ref } from 'vue';
import type { SwipePointerdownOptions } from './usePageSwipe';

export interface UseDayScrollOptions {
  /** Width of one day column in px; read at the start of each gesture. */
  columnWidth: () => number;
  /** Read on every gesture (C7). */
  enabled: () => boolean;
  /** The days came to rest on a whole-day `position`. */
  onSettle: (position: number) => void;
}

export interface UseDayScrollReturn {
  /** Days from the anchor to the first day in view; fractional while moving. */
  position: Ref<number>;
  /** True while the days glide to rest. */
  settling: Ref<boolean>;
  /** True from the first sideways move until release. */
  isSwiping: Ref<boolean>;
  /** True from a taken pointer until the gesture and its glide end. */
  engaged: Ref<boolean>;
  /** Same contract as `usePageSwipe.onPointerdown`. */
  onPointerdown: (e: PointerEvent, options?: SwipePointerdownOptions) => boolean;
  /** Give up a pointer that has not started moving the days (a long press took it). */
  release: (pointerId: number) => void;
  /** Feed a `wheel` event; horizontal wheel / trackpad scrolling moves the days. */
  onWheel: (e: WheelEvent) => void;
  /** Bring the days to rest on a whole-day position, gliding unless `smooth` is false. */
  scrollTo: (position: number, smooth: boolean) => void;
  /** Put the days at `position` at once: no glide, no `onSettle` (the anchor moved). */
  jumpTo: (position: number) => void;
}

/** Travel before a touch picks its axis. */
const AXIS_THRESHOLD_PX = 10;
/** Sideways must be this many times the vertical travel to move the days. */
const AXIS_RATIO = 2;
/** Travel below which a release is a tap. */
const TAP_SLOP_PX = 8;
/** Velocity is taken over the last this many ms of the pan. */
const VELOCITY_WINDOW_MS = 100;
/** A release this fast always moves on to the next day in its direction. */
const FLICK_PX_PER_MS = 0.3;
/** How far the release velocity carries, as time at that speed. */
const MOMENTUM_MS = 300;
const MAX_MOMENTUM_DAYS = 4;
/** Wheel scrolling is settled on a day when no wheel event came for this long. */
const WHEEL_SETTLE_MS = 140;

export function useDayScroll(options: UseDayScrollOptions): UseDayScrollReturn {
  const position = ref(0);
  const settling = ref(false);
  const isSwiping = ref(false);
  const engaged = ref(false);

  interface Gesture {
    pointerId: number;
    startX: number;
    startY: number;
    startPosition: number;
    columnWidth: number;
    panning: boolean;
    /** The pointer went up or down first — native scrolling owns it. */
    abandoned: boolean;
    samples: Array<{ x: number; t: number }>;
    onTap?: () => void;
  }
  let gesture: Gesture | null = null;
  let glideFrame: number | null = null;
  let wheelTimer: ReturnType<typeof setTimeout> | null = null;

  function reducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function stopGlide(): void {
    if (glideFrame !== null) cancelAnimationFrame(glideFrame);
    glideFrame = null;
    settling.value = false;
  }

  function settle(target: number): void {
    position.value = target;
    settling.value = false;
    engaged.value = false;
    options.onSettle(target);
  }

  /** Glide from where the days are to the whole-day `target`. */
  function glideTo(target: number): void {
    stopGlide();
    const from = position.value;
    const distance = target - from;
    if (distance === 0 || reducedMotion() || typeof requestAnimationFrame === 'undefined') {
      settle(target);
      return;
    }
    const duration = Math.min(450, 200 + 60 * Math.abs(distance));
    let start: number | null = null;
    settling.value = true;
    engaged.value = true;
    const step = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      position.value = from + distance * eased;
      if (t < 1) {
        glideFrame = requestAnimationFrame(step);
      } else {
        glideFrame = null;
        settle(target);
      }
    };
    glideFrame = requestAnimationFrame(step);
  }

  function detach(): void {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    window.removeEventListener('touchmove', onTouchMove);
  }

  function endGesture(): void {
    gesture = null;
    isSwiping.value = false;
    detach();
  }

  function onPointerdown(e: PointerEvent, opts: SwipePointerdownOptions = {}): boolean {
    if (!options.enabled()) return false;
    const isTouch = e.pointerType === 'touch';
    if (!isTouch && !opts.allowMouse) return false;
    if (!isTouch && e.button !== 0) return false;
    // A finger on gliding days catches them where they are; that press
    // is not a tap on what happens to pass under it.
    const caught = settling.value;
    stopGlide();
    if (wheelTimer) {
      clearTimeout(wheelTimer);
      wheelTimer = null;
    }
    gesture = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPosition: position.value,
      columnWidth: options.columnWidth(),
      panning: false,
      abandoned: false,
      samples: [{ x: e.clientX, t: e.timeStamp }],
      onTap: caught ? undefined : opts.onTap,
    };
    engaged.value = true;
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    // Non-passive: once the days move, the page must not scroll too.
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    return true;
  }

  function onTouchMove(e: TouchEvent): void {
    if (gesture?.panning && e.cancelable) e.preventDefault();
  }

  function onPointerMove(e: PointerEvent): void {
    const g = gesture;
    if (!g || e.pointerId !== g.pointerId || g.abandoned) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.panning) {
      if (Math.abs(dx) < AXIS_THRESHOLD_PX && Math.abs(dy) < AXIS_THRESHOLD_PX) return;
      if (Math.abs(dx) < AXIS_RATIO * Math.abs(dy)) {
        g.abandoned = true;
        return;
      }
      g.panning = true;
      isSwiping.value = true;
    }
    g.samples.push({ x: e.clientX, t: e.timeStamp });
    while (g.samples.length > 2 && e.timeStamp - g.samples[0]!.t > VELOCITY_WINDOW_MS) {
      g.samples.shift();
    }
    if (g.columnWidth > 0) position.value = g.startPosition - dx / g.columnWidth;
  }

  function onPointerUp(e: PointerEvent): void {
    const g = gesture;
    if (!g || e.pointerId !== g.pointerId) return;
    endGesture();
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.panning) {
      if (!g.abandoned && Math.abs(dx) <= TAP_SLOP_PX && Math.abs(dy) <= TAP_SLOP_PX) g.onTap?.();
      // Caught mid-glide and let go without moving: rest on the nearest day.
      if (position.value !== Math.round(position.value)) glideTo(Math.round(position.value));
      else engaged.value = false;
      return;
    }
    // Velocity over the last `VELOCITY_WINDOW_MS` before the release: a
    // finger held still before it lifts carries nothing on.
    const recent = g.samples.filter((s) => e.timeStamp - s.t <= VELOCITY_WINDOW_MS);
    const first = recent[0];
    // Floored at one frame so a burst of coalesced events is no infinite flick.
    const velocity = first
      ? (e.clientX - first.x) / Math.max(16, e.timeStamp - first.t)
      : 0; // px per ms, + = finger to the right
    const carry =
      g.columnWidth > 0
        ? Math.max(-MAX_MOMENTUM_DAYS, Math.min(MAX_MOMENTUM_DAYS, (-velocity * MOMENTUM_MS) / g.columnWidth))
        : 0;
    const projected = position.value + carry;
    let target = Math.round(projected);
    if (Math.abs(velocity) >= FLICK_PX_PER_MS) {
      target = velocity < 0 ? Math.ceil(projected) : Math.floor(projected);
    }
    glideTo(target);
  }

  function onPointerCancel(e: PointerEvent): void {
    const g = gesture;
    if (!g || e.pointerId !== g.pointerId) return;
    endGesture();
    glideTo(Math.round(position.value));
  }

  function release(pointerId: number): void {
    if (!gesture || gesture.pointerId !== pointerId || gesture.panning) return;
    endGesture();
    engaged.value = false;
  }

  function onWheel(e: WheelEvent): void {
    if (!options.enabled() || gesture) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    const width = options.columnWidth();
    if (width <= 0) return;
    e.preventDefault();
    stopGlide();
    engaged.value = true;
    // deltaMode 1 = lines, 2 = pages; 0 (pixels) is what trackpads send.
    const px = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaMode === 2 ? e.deltaX * width : e.deltaX;
    position.value += px / width;
    if (wheelTimer) clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      wheelTimer = null;
      glideTo(Math.round(position.value));
    }, WHEEL_SETTLE_MS);
  }

  function scrollTo(target: number, smooth: boolean): void {
    if (gesture) endGesture();
    if (smooth) glideTo(target);
    else {
      stopGlide();
      settle(target);
    }
  }

  function jumpTo(target: number): void {
    if (gesture) endGesture();
    stopGlide();
    if (wheelTimer) {
      clearTimeout(wheelTimer);
      wheelTimer = null;
    }
    engaged.value = false;
    position.value = target;
  }

  onBeforeUnmount(() => {
    detach();
    stopGlide();
    if (wheelTimer) clearTimeout(wheelTimer);
  });

  return {
    position,
    settling,
    isSwiping,
    engaged,
    onPointerdown,
    release,
    onWheel,
    scrollTo,
    jumpTo,
  };
}
