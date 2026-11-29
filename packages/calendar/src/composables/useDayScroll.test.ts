/**
 * `useDayScroll` — the gesture behind `builder.dayScroll`.
 *
 * `prefers-reduced-motion` is on in these tests, so the days come to
 * rest at once and the target of a gesture can be read directly.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import { useDayScroll, type UseDayScrollReturn } from './useDayScroll';

const COLUMN = 100;

function pointer(type: string, x: number, y: number, t: number, pointerType = 'touch'): PointerEvent {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  Object.defineProperty(e, 'pointerType', { value: pointerType });
  Object.defineProperty(e, 'timeStamp', { value: t });
  return e as unknown as PointerEvent;
}

let scroll!: UseDayScrollReturn;
let settled: number[];
let unmount: () => void;

beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') }));
  settled = [];
  const wrapper = mount(
    defineComponent({
      setup() {
        scroll = useDayScroll({
          columnWidth: () => COLUMN,
          enabled: () => true,
          onSettle: (p) => settled.push(p),
        });
        return () => h('div');
      },
    }),
  );
  unmount = () => wrapper.unmount();
});
afterEach(() => {
  unmount();
  vi.unstubAllGlobals();
});

/** A pan from x = 500 along `xs`, one move every `step` ms, released after `hold` ms. */
interface PanOptions {
  step?: number;
  hold?: number;
  y?: () => number;
}
function pan(xs: number[], { step = 16, hold = 0, y = () => 300 }: PanOptions = {}): void {
  let t = 0;
  scroll.onPointerdown(pointer('pointerdown', 500, 300, t));
  for (const x of xs) {
    t += step;
    window.dispatchEvent(pointer('pointermove', x, y(), t));
  }
  t += hold;
  window.dispatchEvent(pointer('pointerup', xs[xs.length - 1]!, y(), t));
}

describe('useDayScroll', () => {
  it('follows the finger, and a slow release rests on the nearest day', () => {
    // 160 px left = 1.6 days, held still before the lift.
    pan([480, 440, 400, 370, 340], { step: 30, hold: 200 });
    expect(settled).toEqual([2]);
    expect(scroll.position.value).toBe(2);
  });

  it('rests on the day it came from when released short of half a day', () => {
    pan([488, 470, 460], { step: 40, hold: 200 });
    expect(settled).toEqual([0]);
  });

  it('a flick moves on at least one day in its direction, at most four days further', () => {
    pan([490, 470, 450], { step: 8 });
    expect(settled.at(-1)).toBeGreaterThanOrEqual(1);
    settled.length = 0;
    // A very fast flick to the right: back by at most the pan plus four days.
    scroll.jumpTo(10);
    pan([520, 700, 900], { step: 4 });
    expect(settled.at(-1)).toBeLessThan(10);
    expect(settled.at(-1)).toBeGreaterThanOrEqual(10 - 4 - 4);
    expect(Number.isInteger(settled.at(-1))).toBe(true);
  });

  it('a pan that starts up or down leaves the days alone', () => {
    let y = 300;
    pan([495, 490, 485], { y: () => (y -= 30) });
    expect(scroll.position.value).toBe(0);
    expect(settled).toEqual([]);
  });

  it('a touch that never moves is a tap, not a settle', () => {
    const onTap = vi.fn();
    scroll.onPointerdown(pointer('pointerdown', 500, 300, 0), { onTap });
    window.dispatchEvent(pointer('pointerup', 503, 302, 80));
    expect(onTap).toHaveBeenCalledOnce();
    expect(settled).toEqual([]);
  });

  it('takes a mouse only with allowMouse (the day names)', () => {
    expect(scroll.onPointerdown(pointer('pointerdown', 500, 300, 0, 'mouse'))).toBe(false);
    expect(scroll.onPointerdown(pointer('pointerdown', 500, 300, 0, 'mouse'), { allowMouse: true })).toBe(true);
  });

  it('horizontal wheel scrolling moves the days and rests on a day after it stops', () => {
    vi.useFakeTimers();
    for (let i = 0; i < 6; i++) {
      scroll.onWheel(new WheelEvent('wheel', { deltaX: 30, deltaY: 2, cancelable: true }));
    }
    expect(scroll.position.value).toBeCloseTo(1.8);
    vi.advanceTimersByTime(200);
    expect(settled).toEqual([2]);
    vi.useRealTimers();
  });

  it('scrollTo rests on the day; jumpTo moves without reporting', () => {
    scroll.scrollTo(7, true);
    expect(settled).toEqual([7]);
    scroll.jumpTo(0);
    expect(scroll.position.value).toBe(0);
    expect(settled).toEqual([7]);
  });
});
