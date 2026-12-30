import { onBeforeUnmount, ref, type Ref } from 'vue'

/** The animation the renderer's stylesheet runs on a field the browser fills in. */
const AUTOFILL_ANIMATION = 'coar-page-autofill'
/** Time the page code has to work with the values once they arrive. */
const SETTLE_MS = 1000

/** Shown as filled in, but empty for scripts. Browsers without `:autofill` never withhold. */
function isWithheld(target: unknown): target is HTMLInputElement {
  if (!(target instanceof HTMLInputElement) || target.value !== '') return false
  try {
    return target.matches(':autofill')
  } catch {
    return false
  }
}

/**
 * Chrome shows saved credentials as soon as the page loads, but gives their
 * values to scripts only with the first click or key. Until then a page
 * calculates with empty fields, and a button it disables because of them would
 * swallow that very click: the values arrive before `pointerdown`, the answer
 * of the page code after it.
 *
 * `isPending` is true from the moment a field shows withheld values until the
 * page code had time to work with them.
 */
export function useWithheldAutofill(root: Ref<HTMLElement | null>) {
  const isPending = ref(false)
  let settling: ReturnType<typeof setTimeout> | undefined

  function onAnimationStart(event: AnimationEvent) {
    if (event.animationName !== AUTOFILL_ANIMATION || !isWithheld(event.target)) return
    clearTimeout(settling)
    isPending.value = true
  }

  function onInput() {
    if (!isPending.value || [...(root.value?.querySelectorAll('input') ?? [])].some(isWithheld)) return
    clearTimeout(settling)
    settling = setTimeout(() => { isPending.value = false }, SETTLE_MS)
  }

  onBeforeUnmount(() => clearTimeout(settling))
  return { isPending, onAnimationStart, onInput }
}
