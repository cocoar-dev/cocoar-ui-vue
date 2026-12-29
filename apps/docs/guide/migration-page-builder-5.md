---
description: "Migrating the Page Builder to 5.0: Element Code is the only authoring mode, the panel shows the important properties, and custom elements declare quickProperties instead of inspectors."
---

# Migrating Page Builder to 5.0

The Page Builder had two authoring modes. `properties` wrote values directly into the document; `code` keeps
them in Element Code, where custom code can override them. 5.0 has one: code.

**Documents need no change.** Values, conditions and bindings written in the old mode stay in the document and
render as before. They are the starting values that Element Code can override.

## In the application

| Before | Now |
|---|---|
| `<CoarPageBuilder authoring-mode="code">` | Remove the prop; this is how the Builder works |
| `<CoarPageBuilder>` or `authoring-mode="properties"` | The Builder now writes Element Code, so the page **needs the page code runtime** as soon as an author writes custom code. See [Custom code needs the sandbox](/components/page-builder/authoring-contract#custom-code-needs-the-sandbox) |
| Type `PageBuilderAuthoringMode` | Removed |

| `preview-page-code-values`, `preview-on-action` | Remove them; the Builder runs its preview itself. Give it your `preview-runtime-host` and, for host actions, `preview-actions` |

Values set in the panel show without the runtime. Custom code and its click actions do not.

## Exports

The package exported many of its internal helpers. It now exports what an application needs: the two components, the
runtime, the composition repository, the registry for custom elements, and the checks for documents. If you built
your own runtime from the pieces, use `usePageCodeRuntime()`:

| Removed | Instead |
|---|---|
| `createPageCodeDrafts`, `normalizePageCodeOutput`, `applyPageCodeValues`, the `…RuntimeSource` and `…Id` functions, `PageScriptRuntime` | `usePageCodeRuntime()`; its `pageCodeValues` go to `<CoarPageRenderer>` |
| `constrainElementCode`, `constrainPageRootCode`, `constrainPageStateCode`, `setPageRootQuickProperty`, the `DEFAULT_…_CODE` constants | The Builder writes the code. `readElementQuickProperties()` and `setElementQuickProperty()` stay |
| `resolve…`, `evaluateCondition`, `safe…`, `translation` and other helpers of the renderer | `usePageElement()` in a custom element |
| `compositionReference`, `detachPageComposition` and other steps of a composition | `materializePageComposition()`, `compilePageCompositions()` and the repository |

`feedback.emptyText` is gone from the types: nothing ever read it.

## For authors

The panel shows the important properties of an element. What it no longer offers is set in the element's code:

| Property | In Element Code |
|---|---|
| Condition | `element.visibleWhen = { field: 'country', equals: 'at' }` |
| Default value | `element.defaultValue = 'at'` |
| Validation rules | `element.validation = { ...element.validation, minLength: 8 }` |
| Validate before the action, default button | `element.props.validates = true`, `element.props.default = true` |
| Action values | `element.props.actionValues = { language: 'de' }` |
| Binding | `element.bindings = { text: { source: 'item', path: 'label' } }` |
| Style per breakpoint | `element.responsive = { tablet: { width: '50%' } }` |
| Enter submits the page | `page.enterSubmits = true` in Page Code |

A chip in the panel marks a value that comes from a binding or a breakpoint override of the document. Editing it
replaces the binding, and changes the override in place.

## Custom elements

| Before | Now |
|---|---|
| `inspector` for ordinary props | `quickProperties`, for example `[QUICK_PROPERTY_PRESETS.label]` |
| `inspector` for a source of its own, with `inspectorInCodeMode: true` | `inspector`; it is always shown, and the flag is gone |
| `defaultValueInput` | Removed; the default is set in Element Code |
| `hideStyleSection` | Removed; the panel shows only the style properties you list |

An `inspector` you keep still works. It writes the document, so an assignment in Element Code wins over it.
