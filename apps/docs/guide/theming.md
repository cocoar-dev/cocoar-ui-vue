---
description: "Theme Cocoar with CSS custom properties: set five oklch base colors and all shade scales for light and dark mode recalculate automatically."
---

# Theming

The defaults below remain unchanged. The experimental [compact presentation](../foundations/compact-presentation)
adds an opt-in Slate palette and smaller typography; use its appearance inputs and documented scope boundaries.

This page covers the brand colours. They are one part of a theme: corners, spacing, density, depth, type and motion are set the same way, starting from a preset. See [Shaping the look of an app](./app-look).

Cocoar uses an **oklch-based** color system. You set a few base colors, and the entire palette — including all shades for light and dark mode — is auto-calculated.

## Quick Start

Override the CSS custom properties on `:root` to match your brand:

```css
:root {
  --coar-accent: #1183CD;   /* Your brand color → primary buttons, links, focus rings */
}
```

That's it. All accent shades (50–900), in both light and dark mode, recalculate from this single value.

## Customizable Base Colors

| Variable | Default | Purpose |
|----------|---------|---------|
| `--coar-accent` | `#1183CD` | Brand/accent color — primary buttons, active states, links |
| `--coar-success` | `#1e8f48` | Success states — confirmations, positive feedback |
| `--coar-error` | `#d63b3b` | Error states — validation errors, destructive actions |
| `--coar-warning` | `#cc821f` | Warning states — caution, attention needed |
| `--coar-info` | `#5e6b84` | Info states — neutral informational context |

### Example: Red Brand

```css
:root {
  --coar-accent: #C41E3A;   /* Red brand */
  --coar-error:  #8B0000;   /* Darker red so errors are distinguishable */
}
```

### Example: Purple Brand

```css
:root {
  --coar-accent: #7C3AED;
}
```

## How It Works

Each base color generates a 10-step shade scale using **oklch relative color syntax**:

```css
/* You set this: */
--coar-accent: #1183CD;

/* The library calculates these: */
--coar-color-accent-50:  oklch(from var(--coar-accent) 0.97 0.012 h);  /* lightest */
--coar-color-accent-100: oklch(from var(--coar-accent) 0.92 0.035 h);
--coar-color-accent-200: oklch(from var(--coar-accent) 0.84 0.075 h);
/* ... */
--coar-color-accent-500: var(--coar-accent);                            /* = your exact color */
/* ... */
--coar-color-accent-900: oklch(from var(--coar-accent) 0.31 0.095 h);  /* darkest */
```

The `h` (hue) is extracted from your color. Lightness and chroma follow a designed curve that keeps shades vibrant instead of washed out. `accent-500` is always your exact brand color.

This works because **oklch is perceptually uniform** — unlike HSL, a lightness of 0.5 in oklch looks equally "medium" for blue, red, and yellow.

## Fine-Tuning Individual Shades

If an auto-calculated shade doesn't look right for your specific color, override it:

```css
:root {
  --coar-accent: #FF6600;

  /* Auto-calculated 50 too warm? Override just that one: */
  --coar-color-accent-50: #FFF5EB;
}
```

## Dark Mode

Dark mode shades are calculated from the same base variables — no need to set anything extra. The library uses a separate lightness/chroma curve designed for dark backgrounds:

- Low numbers (50–200): dark with a subtle color tint
- Mid range (300–500): vibrant and saturated
- High numbers (600–900): lighter for text on dark backgrounds

The primary button color (`accent-500`) stays identical in both modes.

## Browser Support

The oklch color system requires:
- Chrome 119+
- Firefox 128+
- Safari 18+

This covers all modern browsers. For older browsers, consider providing hex fallbacks for your specific brand color.

### Different presets inside one another (Preview)

The browser requirements above still apply to a single preset, ordinary light/dark
switching and applications without a preset. Different presets **nested inside one
another**, such as Enterprise around a Compact section, additionally use CSS
`@scope` to keep the inner preset's typography, geometry and package inputs independent.

- **Chrome / Edge 119+:** already covered by the baseline above.
- **Firefox 146+:** required for reliable isolation of different nested presets.
- **Safari 18+:** supports `@scope`. Safari 26.0–26.3 has a regression for scoped
  rules applied directly to `<input>` and `<textarea>`; Safari 26.4 fixes it.
  Apply preset and mode classes to `html` or a container, not directly to native fields.

Without `@scope`, the exported stylesheet keeps its unscoped fallback: a single
preset still works, but values from an outer preset can affect an inner, different
preset, particularly at light/dark, reset and mobile boundaries. On those browsers,
use one preset per ancestor chain rather than relying on nested isolation.
Separate pages or sibling areas with different presets do not have this conflict.

This restriction is about mixing presets, not about the usual light/dark switch.
For the markup and export contract, see [Theme Editor](../foundations/theming).
