---
description: "Page Builder translation keys — every text of the Builder and the renderer, with its key under coar.pageBuilder and its English default."
---

# Translation keys

<!-- Written by `pnpm skill:sync` from the source of the package. Do not edit. -->

Every text of the Page Builder has a key for [`@cocoar/vue-localization`](/foundations/localization/translations).
A key without a translation shows the English text, so an English application needs no setup. Values in `{braces}` are
filled in; a translation keeps the placeholders it needs. Text between backticks shows as code.

Some messages for developers stay English: errors of the sandbox, of the JSON tab, of a compositions repository and of
[`validatePageDocument()`](./authoring-contract).

## Tabs, toolbar and panes

| Key | English |
|---|---|
| `coar.pageBuilder.chrome.builderTools` | `Builder tools` |
| `coar.pageBuilder.chrome.closeLibrary` | `Close element library` |
| `coar.pageBuilder.chrome.closeOutline` | `Close structure` |
| `coar.pageBuilder.chrome.collapseInspector` | `Collapse properties` |
| `coar.pageBuilder.chrome.expandInspector` | `Expand properties` |
| `coar.pageBuilder.chrome.hostContainer` | `Host container` |
| `coar.pageBuilder.chrome.hostLanguage` | `Host` |
| `coar.pageBuilder.chrome.insert` | `Insert` |
| `coar.pageBuilder.chrome.insertElements` | `Insert elements` |
| `coar.pageBuilder.chrome.jsonApply` | `Apply →` |
| `coar.pageBuilder.chrome.jsonHint` | `Paste or edit JSON, then click Apply` |
| `coar.pageBuilder.chrome.jsonInvalid` | `Invalid JSON` |
| `coar.pageBuilder.chrome.language` | `Language` |
| `coar.pageBuilder.chrome.outline` | `Structure` |
| `coar.pageBuilder.chrome.previewMissing` | `Preview values are missing` |
| `coar.pageBuilder.chrome.previewMissingHint` | `The host must supply the preview context and locale its config declares.` |
| `coar.pageBuilder.chrome.previewWidth` | `Preview width` |
| `coar.pageBuilder.chrome.redo` | `Redo (Ctrl+Y)` |
| `coar.pageBuilder.chrome.tabEditor` | `Editor` |
| `coar.pageBuilder.chrome.tabJson` | `JSON` |
| `coar.pageBuilder.chrome.tabLogic` | `Logic` |
| `coar.pageBuilder.chrome.tabPreview` | `Preview` |
| `coar.pageBuilder.chrome.tabTranslations` | `Translations` |
| `coar.pageBuilder.chrome.undo` | `Undo (Ctrl+Z)` |

## Element library

| Key | English |
|---|---|
| `coar.pageBuilder.palette.add` | `Add {label}: click, or drag it to its place` |
| `coar.pageBuilder.palette.compositions` | `Compositions` |
| `coar.pageBuilder.palette.containers` | `Containers` |
| `coar.pageBuilder.palette.elements` | `Elements` |
| `coar.pageBuilder.palette.fieldBound` | `Already on the page` |
| `coar.pageBuilder.palette.fieldNoElement` | `No compatible element available` |
| `coar.pageBuilder.palette.fields` | `Fields` |
| `coar.pageBuilder.palette.inputs` | `Inputs` |
| `coar.pageBuilder.palette.library` | `Element library` |
| `coar.pageBuilder.palette.noCompositions` | `No matching compositions` |
| `coar.pageBuilder.palette.noContainers` | `No matching containers` |
| `coar.pageBuilder.palette.noElements` | `No matching elements` |
| `coar.pageBuilder.palette.noFields` | `No matching fields` |
| `coar.pageBuilder.palette.search` | `Search elements` |
| `coar.pageBuilder.palette.searchPlaceholder` | `Search elements…` |

## Structure

| Key | English |
|---|---|
| `coar.pageBuilder.outline.addChild` | `Add child` |
| `coar.pageBuilder.outline.column` | `Column` |
| `coar.pageBuilder.outline.linkedComposition` | `Linked composition {id}@{version}` |
| `coar.pageBuilder.outline.row` | `Row` |
| `coar.pageBuilder.outline.treeLabel` | `Page structure` |
| `coar.pageBuilder.outline.validationIssues` | `Validation issues` |

## Canvas

| Key | English |
|---|---|
| `coar.pageBuilder.canvas.emptyContainer` | `Empty {type} — drop something here` |
| `coar.pageBuilder.canvas.feedbackMessage` | `Feedback message` |
| `coar.pageBuilder.canvas.formErrorHere` | `Action errors appear here` |
| `coar.pageBuilder.canvas.hiddenAt` | `Hidden at the size {size}` |
| `coar.pageBuilder.canvas.notAllowed` | `Not in allowedElements — skipped at runtime` |
| `coar.pageBuilder.canvas.unknownType` | `Unknown type "{type}" — skipped at runtime` |
| `coar.pageBuilder.canvas.visibleWhen` | `Shown conditionally — depends on "{field}"` |
| `coar.pageBuilder.canvas.zoomFit` | `Fit to width` |
| `coar.pageBuilder.canvas.zoomIn` | `Zoom in` |
| `coar.pageBuilder.canvas.zoomLevel` | `Zoom level in percent` |
| `coar.pageBuilder.canvas.zoomOut` | `Zoom out` |
| `coar.pageBuilder.canvas.zoomReset` | `Reset zoom` |

## Elements

| Key | English |
|---|---|
| `coar.pageBuilder.type.button` | `Button` |
| `coar.pageBuilder.type.card` | `Card` |
| `coar.pageBuilder.type.checkbox` | `Checkbox` |
| `coar.pageBuilder.type.dateInput` | `Date` |
| `coar.pageBuilder.type.dateTimeInput` | `Date & Time` |
| `coar.pageBuilder.type.divider` | `Divider` |
| `coar.pageBuilder.type.feedback` | `Feedback zone` |
| `coar.pageBuilder.type.heading` | `Heading` |
| `coar.pageBuilder.type.image` | `Image` |
| `coar.pageBuilder.type.link` | `Link` |
| `coar.pageBuilder.type.multiSelect` | `Multi Select` |
| `coar.pageBuilder.type.note` | `Note` |
| `coar.pageBuilder.type.numberInput` | `Number Input` |
| `coar.pageBuilder.type.otpInput` | `OTP Input` |
| `coar.pageBuilder.type.page` | `Page` |
| `coar.pageBuilder.type.paragraph` | `Paragraph` |
| `coar.pageBuilder.type.passwordInput` | `Password` |
| `coar.pageBuilder.type.radioGroup` | `Radio Group` |
| `coar.pageBuilder.type.repeat` | `Repeat` |
| `coar.pageBuilder.type.section` | `Section` |
| `coar.pageBuilder.type.select` | `Select` |
| `coar.pageBuilder.type.spacer` | `Spacer` |
| `coar.pageBuilder.type.stack` | `Stack` |
| `coar.pageBuilder.type.switch` | `Switch` |
| `coar.pageBuilder.type.textInput` | `Text Input` |
| `coar.pageBuilder.type.visualMarkup` | `Visual markup` |

## Texts of a new element

| Key | English |
|---|---|
| `coar.pageBuilder.default.button` | `Button` |
| `coar.pageBuilder.default.checkbox` | `Checkbox` |
| `coar.pageBuilder.default.date` | `Date` |
| `coar.pageBuilder.default.dateTime` | `Date & time` |
| `coar.pageBuilder.default.heading` | `Heading` |
| `coar.pageBuilder.default.link` | `Link` |
| `coar.pageBuilder.default.multiSelect` | `Multi select` |
| `coar.pageBuilder.default.note` | `Note text.` |
| `coar.pageBuilder.default.number` | `Number` |
| `coar.pageBuilder.default.optionA` | `Option A` |
| `coar.pageBuilder.default.optionB` | `Option B` |
| `coar.pageBuilder.default.otp` | `Code` |
| `coar.pageBuilder.default.paragraph` | `Paragraph text.` |
| `coar.pageBuilder.default.password` | `Password` |
| `coar.pageBuilder.default.radioGroup` | `Choose one` |
| `coar.pageBuilder.default.select` | `Select` |
| `coar.pageBuilder.default.switch` | `Switch` |
| `coar.pageBuilder.default.textInput` | `Label` |

## Properties panel

| Key | English |
|---|---|
| `coar.pageBuilder.props.addElementCode` | `Add element code` |
| `coar.pageBuilder.props.addOption` | `Add option` |
| `coar.pageBuilder.props.addPageCode` | `Add Page Code` |
| `coar.pageBuilder.props.change` | `Change…` |
| `coar.pageBuilder.props.choose` | `Choose…` |
| `coar.pageBuilder.props.clear` | `Clear` |
| `coar.pageBuilder.props.customName` | `Custom name…` |
| `coar.pageBuilder.props.customNameLabel` | `Custom name` |
| `coar.pageBuilder.props.editElementCode` | `Edit element code` |
| `coar.pageBuilder.props.editPageCode` | `Edit Page Code` |
| `coar.pageBuilder.props.editPageState` | `Edit Page State` |
| `coar.pageBuilder.props.elementHint` | `All other values belong to the code of this element. Code cannot change its type or name.` |
| `coar.pageBuilder.props.elementType` | `Element` |
| `coar.pageBuilder.props.emptyHint` | `Click a node in the outline or canvas to edit it.` |
| `coar.pageBuilder.props.emptyTitle` | `No node selected` |
| `coar.pageBuilder.props.name` | `Name` |
| `coar.pageBuilder.props.noImage` | `No image` |
| `coar.pageBuilder.props.noPreview` | `No preview` |
| `coar.pageBuilder.props.none` | `— none` |
| `coar.pageBuilder.props.notConfigured` | `{id} (not configured)` |
| `coar.pageBuilder.props.optionLabelPlaceholder` | `label` |
| `coar.pageBuilder.props.optionValuePlaceholder` | `value` |
| `coar.pageBuilder.props.options` | `Options` |
| `coar.pageBuilder.props.pageHint` | `Shared customer-authored data is configured as Page State. Element behavior stays with each element.` |
| `coar.pageBuilder.props.panelTitle` | `Properties` |
| `coar.pageBuilder.props.quickHint` | `These controls write locked assignments before your custom code. Custom code can override them.` |
| `coar.pageBuilder.props.quickTitle` | `Quick properties` |
| `coar.pageBuilder.props.removeOption` | `Remove option` |
| `coar.pageBuilder.props.section.visualMarkup` | `Visual markup` |
| `coar.pageBuilder.props.structure` | `Structure` |

## Properties panel: controls

| Key | English |
|---|---|
| `coar.pageBuilder.quick.action` | `Action` |
| `coar.pageBuilder.quick.actionInCode` | `The click code of this element runs instead.` |
| `coar.pageBuilder.quick.align` | `Align` |
| `coar.pageBuilder.quick.allSides` | `all sides` |
| `coar.pageBuilder.quick.alttext` | `Alt text` |
| `coar.pageBuilder.quick.bottom` | `Bottom` |
| `coar.pageBuilder.quick.bound` | `Bound` |
| `coar.pageBuilder.quick.boundHint` | `The document binds this property to data. Editing replaces the binding.` |
| `coar.pageBuilder.quick.checkfieldsfirst` | `Check fields first` |
| `coar.pageBuilder.quick.datasource` | `Data source` |
| `coar.pageBuilder.quick.direction` | `Direction` |
| `coar.pageBuilder.quick.disabled` | `Disabled` |
| `coar.pageBuilder.quick.enterHint` | `Enter in a text field triggers the first visible button with this mark. Without one it is the first that checks the fields.` |
| `coar.pageBuilder.quick.gap` | `Gap` |
| `coar.pageBuilder.quick.height` | `Height` |
| `coar.pageBuilder.quick.hideDetails` | `Hide {label} details` |
| `coar.pageBuilder.quick.image` | `Image` |
| `coar.pageBuilder.quick.justify` | `Justify` |
| `coar.pageBuilder.quick.label` | `Label` |
| `coar.pageBuilder.quick.left` | `Left` |
| `coar.pageBuilder.quick.level` | `Level` |
| `coar.pageBuilder.quick.maxheight` | `Max height` |
| `coar.pageBuilder.quick.maxwidth` | `Max width` |
| `coar.pageBuilder.quick.minheight` | `Min height` |
| `coar.pageBuilder.quick.minwidth` | `Min width` |
| `coar.pageBuilder.quick.openTranslation` | `Open {key} in Translations` |
| `coar.pageBuilder.quick.options` | `Options` |
| `coar.pageBuilder.quick.overflow` | `Overflow` |
| `coar.pageBuilder.quick.overrideHint` | `This value applies from the size {size} on. Editing changes it there; smaller screens keep theirs.` |
| `coar.pageBuilder.quick.padding` | `Padding` |
| `coar.pageBuilder.quick.perSide` | `per side` |
| `coar.pageBuilder.quick.placeholder` | `Placeholder` |
| `coar.pageBuilder.quick.removeAssignment` | `Remove the {label} assignment` |
| `coar.pageBuilder.quick.required` | `Required` |
| `coar.pageBuilder.quick.reset` | `Reset` |
| `coar.pageBuilder.quick.right` | `Right` |
| `coar.pageBuilder.quick.showDetails` | `Show {label} details` |
| `coar.pageBuilder.quick.size` | `Size` |
| `coar.pageBuilder.quick.sizesHint` | `Layout values apply to all screen sizes, unless a size is named beside them.` |
| `coar.pageBuilder.quick.text` | `Text` |
| `coar.pageBuilder.quick.top` | `Top` |
| `coar.pageBuilder.quick.triggeredbyenter` | `Triggered by Enter` |
| `coar.pageBuilder.quick.unsplittable` | `This value cannot be split into sides — edit it above as a whole.` |
| `coar.pageBuilder.quick.variant` | `Variant` |
| `coar.pageBuilder.quick.visibleon` | `Visible on` |
| `coar.pageBuilder.quick.width` | `Width` |

## Properties panel: choices

| Key | English |
|---|---|
| `coar.pageBuilder.option.align.center` | `center` |
| `coar.pageBuilder.option.align.end` | `end` |
| `coar.pageBuilder.option.align.start` | `start` |
| `coar.pageBuilder.option.align.stretch` | `stretch` |
| `coar.pageBuilder.option.direction.column` | `column` |
| `coar.pageBuilder.option.direction.row` | `row` |
| `coar.pageBuilder.option.justify.center` | `center` |
| `coar.pageBuilder.option.justify.end` | `end` |
| `coar.pageBuilder.option.justify.space-around` | `space-around` |
| `coar.pageBuilder.option.justify.space-between` | `space-between` |
| `coar.pageBuilder.option.justify.space-evenly` | `space-evenly` |
| `coar.pageBuilder.option.justify.start` | `start` |
| `coar.pageBuilder.option.level.1` | `H1` |
| `coar.pageBuilder.option.level.2` | `H2` |
| `coar.pageBuilder.option.level.3` | `H3` |
| `coar.pageBuilder.option.level.4` | `H4` |
| `coar.pageBuilder.option.level.5` | `H5` |
| `coar.pageBuilder.option.level.6` | `H6` |
| `coar.pageBuilder.option.overflow.auto` | `auto` |
| `coar.pageBuilder.option.overflow.clip` | `clip` |
| `coar.pageBuilder.option.overflow.hidden` | `hidden` |
| `coar.pageBuilder.option.overflow.scroll` | `scroll` |
| `coar.pageBuilder.option.overflow.visible` | `visible` |
| `coar.pageBuilder.option.size.fill` | `fill` |
| `coar.pageBuilder.option.size.fit` | `fit` |
| `coar.pageBuilder.option.size.fixed` | `fixed` |
| `coar.pageBuilder.option.size.grow` | `grow` |
| `coar.pageBuilder.option.variant.danger` | `danger` |
| `coar.pageBuilder.option.variant.ghost` | `ghost` |
| `coar.pageBuilder.option.variant.primary` | `primary` |
| `coar.pageBuilder.option.variant.secondary` | `secondary` |

## Screen sizes

| Key | English |
|---|---|
| `coar.pageBuilder.breakpoint.compact` | `Compact` |
| `coar.pageBuilder.breakpoint.desktop` | `Desktop` |
| `coar.pageBuilder.breakpoint.fluid` | `Fluid` |
| `coar.pageBuilder.breakpoint.phone` | `Phone` |
| `coar.pageBuilder.breakpoint.tablet` | `Tablet` |

## Placeholders of select fields, in the Builder and on the page

| Key | English |
|---|---|
| `coar.pageBuilder.placeholder.multiSelect` | `Select options...` |
| `coar.pageBuilder.placeholder.select` | `Select an option...` |

## Shared buttons

| Key | English |
|---|---|
| `coar.pageBuilder.common.cancel` | `Cancel` |
| `coar.pageBuilder.common.delete` | `Delete` |
| `coar.pageBuilder.common.duplicate` | `Duplicate` |
| `coar.pageBuilder.common.moveDown` | `Move down` |
| `coar.pageBuilder.common.moveUp` | `Move up` |

## Code editors

| Key | English |
|---|---|
| `coar.pageBuilder.code.applyElement` | `Apply element code` |
| `coar.pageBuilder.code.applyPage` | `Apply Page Code` |
| `coar.pageBuilder.code.applyState` | `Apply state` |
| `coar.pageBuilder.code.elementHint` | `` Locked lines belong to the PageBuilder and cannot be renamed or deleted. Edit only the `compute` and `click` bodies between them. Configuration and runtime inputs are separated: `element.*` is only this element, shared inputs live on `page.*`, and the event payload lives on `action.payload`. `` |
| `coar.pageBuilder.code.elementTitle` | `Element Code · {name}` |
| `coar.pageBuilder.code.pageHint` | `` Page Root Code can configure only `page.style`, `page.responsive`, and `page.enterSubmits`. The tree, element types, names, and children remain owned by the visual builder. Reactive inputs are available on `runtime.*`. `` |
| `coar.pageBuilder.code.pageRoot` | `Page Root` |
| `coar.pageBuilder.code.pageState` | `Page State` |
| `coar.pageBuilder.code.pageTitle` | `Page Code · Root` |
| `coar.pageBuilder.code.revert` | `Revert` |
| `coar.pageBuilder.code.stateActions` | `` Element actions may mutate `state`; dependent element scripts update reactively. `` |
| `coar.pageBuilder.code.stateHint` | `` The locked `definePageState` frame belongs to the Builder; only its object body is editable. `` |
| `coar.pageBuilder.code.stateIntro` | `Customer-authored shared state for this page and all of its element scripts.` |
| `coar.pageBuilder.code.target` | `Mutable target` |
| `coar.pageBuilder.code.unsaved` | `Unsaved changes` |

## Translations tab

| Key | English |
|---|---|
| `coar.pageBuilder.translations.actions` | `Actions` |
| `coar.pageBuilder.translations.addKey` | `Add key` |
| `coar.pageBuilder.translations.deleteHint` | `Delete unused key` |
| `coar.pageBuilder.translations.empty` | `No page translations yet` |
| `coar.pageBuilder.translations.emptyHint` | `Editing a localizable Quick Property creates its stable key automatically.` |
| `coar.pageBuilder.translations.intro` | `Page-owned text is stored once by key. Element properties only reference these keys.` |
| `coar.pageBuilder.translations.key` | `Key` |
| `coar.pageBuilder.translations.language` | `Editing language` |
| `coar.pageBuilder.translations.missing` | `Missing translation` |
| `coar.pageBuilder.translations.noMatch` | `No matching translation keys` |
| `coar.pageBuilder.translations.required` | `Required` |
| `coar.pageBuilder.translations.search` | `Search translation keys…` |
| `coar.pageBuilder.translations.unused` | `Unused` |
| `coar.pageBuilder.translations.unusedHint` | `No element currently references this key` |
| `coar.pageBuilder.translations.usage` | `Usage` |
| `coar.pageBuilder.translations.usedBy` | `Used by {count} property reference(s)` |

## Compositions tab

| Key | English |
|---|---|
| `coar.pageBuilder.compositions.count` | `{count} compositions` |
| `coar.pageBuilder.compositions.create` | `Create from selected subtree` |
| `coar.pageBuilder.compositions.createHint` | `Select any element or container below the page root.` |
| `coar.pageBuilder.compositions.detach` | `Detach` |
| `coar.pageBuilder.compositions.empty` | `The host repository is empty. Save the selected subtree above to create the first reusable composition.` |
| `coar.pageBuilder.compositions.externalHint` | `This page uses an immutable composition version. Update it explicitly or detach it for page-local changes.` |
| `coar.pageBuilder.compositions.inlineHint` | `The selected node is inside this composition instance. Local edits remain on this page until you publish a new version.` |
| `coar.pageBuilder.compositions.insertAfter` | `Insert after selection` |
| `coar.pageBuilder.compositions.insertChild` | `Insert as child` |
| `coar.pageBuilder.compositions.intro` | `Store any selected subtree once and reuse a versioned, linked instance on other pages.` |
| `coar.pageBuilder.compositions.library` | `Library` |
| `coar.pageBuilder.compositions.linked` | `Linked selection` |
| `coar.pageBuilder.compositions.namePlaceholder` | `e.g. Brand panel` |
| `coar.pageBuilder.compositions.nothingSelected` | `Nothing selected` |
| `coar.pageBuilder.compositions.one` | `Composition` |
| `coar.pageBuilder.compositions.open` | `Open composition` |
| `coar.pageBuilder.compositions.pinned` | `Pinned version` |
| `coar.pageBuilder.compositions.problems` | `Reference problems` |
| `coar.pageBuilder.compositions.publish` | `Publish new version` |
| `coar.pageBuilder.compositions.refresh` | `Refresh` |
| `coar.pageBuilder.compositions.save` | `Save composition` |
| `coar.pageBuilder.compositions.title` | `Reusable compositions` |
| `coar.pageBuilder.compositions.upToDate` | `Up to date` |
| `coar.pageBuilder.compositions.update` | `Update to latest` |
| `coar.pageBuilder.compositions.version` | `Version` |

## Visual markup

| Key | English |
|---|---|
| `coar.pageBuilder.visualMarkup.css` | `Iframe-local CSS` |
| `coar.pageBuilder.visualMarkup.cssHint` | `Supports keyframes, media queries, custom properties and reduced motion.` |
| `coar.pageBuilder.visualMarkup.html` | `Decorative HTML / inline SVG` |
| `coar.pageBuilder.visualMarkup.htmlHint` | `Scripts, links, forms, event handlers and external resources are rejected.` |
| `coar.pageBuilder.visualMarkup.invalid` | `Visual markup: {reason}` |
| `coar.pageBuilder.visualMarkup.preview` | `Invalid visual markup` |

## Findings about the document

| Key | English |
|---|---|
| `coar.pageBuilder.finding.actionUnknown` | `Action "{action}" is not in config.availableActions.` |
| `coar.pageBuilder.finding.actionValue` | `Dynamic action value must be JSON-safe.` |
| `coar.pageBuilder.finding.actionValueField` | `Dynamic action-value key is empty or reserved.` |
| `coar.pageBuilder.finding.actionValues` | `Action values must be a JSON-safe object.` |
| `coar.pageBuilder.finding.bindingContext` | `Binding for "{property}" references unknown context path "{path}".` |
| `coar.pageBuilder.finding.bindingField` | `Binding for "{property}" references unknown form field "{path}".` |
| `coar.pageBuilder.finding.bindingIndex` | `Binding for "{property}" uses a repeat index outside a Repeat.` |
| `coar.pageBuilder.finding.bindingItem` | `Binding for "{property}" references unknown repeat-item path "{path}".` |
| `coar.pageBuilder.finding.bindingSelection` | `Binding for "{property}" references unknown repeat selection "{path}".` |
| `coar.pageBuilder.finding.bindingState` | `Page-state binding for "{property}" requires a path.` |
| `coar.pageBuilder.finding.codeCompile` | `{code} does not compile: {reason}` |
| `coar.pageBuilder.finding.codeRun` | `{code} failed: {reason}` |
| `coar.pageBuilder.finding.defaultButtons` | `{count} buttons are marked as default — Enter fires only the first in tree order.` |
| `coar.pageBuilder.finding.expressionEmpty` | `Expression binding for "{property}" is empty.` |
| `coar.pageBuilder.finding.expressionTooLong` | `Expression binding for "{property}" exceeds 10,000 characters.` |
| `coar.pageBuilder.finding.fieldIncompatible` | `"{type}" cannot edit field "{name}" ({valueType}).` |
| `coar.pageBuilder.finding.fieldMissing` | `Contract field "{name}" (required) is not on the page.` |
| `coar.pageBuilder.finding.fieldUnknown` | `Field "{name}" is not in the field contract.` |
| `coar.pageBuilder.finding.imageMissing` | `Image has no Asset ID — nothing will render.` |
| `coar.pageBuilder.finding.nameDuplicate` | `Duplicate name "{name}" — Page Code references must be unique.` |
| `coar.pageBuilder.finding.nameInvalid` | `Name is required and must be a JavaScript identifier.` |
| `coar.pageBuilder.finding.nameReserved` | `Name "{name}" is reserved.` |
| `coar.pageBuilder.finding.noAction` | `This element has no action — triggering it will do nothing.` |
| `coar.pageBuilder.finding.optionsSource` | `optionsSourceId "{id}" is set, but config.optionsSource is not configured — the static options are used.` |
| `coar.pageBuilder.finding.pageSizeIgnored` | `Page size is owned by the host container — ignored: {properties}.` |
| `coar.pageBuilder.finding.patternInvalid` | `validation.pattern {pattern} is not a valid regular expression.` |
| `coar.pageBuilder.finding.repeatField` | `Every row of the repeater shows and changes the same value "{name}". For a choice per row, use the selection of the repeater.` |
| `coar.pageBuilder.finding.repeatKey` | `Repeat key "{path}" is not an allowed item path.` |
| `coar.pageBuilder.finding.repeatSource` | `Repeat source "{path}" is not an allowlisted array.` |
| `coar.pageBuilder.finding.stylePreset` | `Style presets were removed — the "stylePreset" of this node no longer does anything.` |
| `coar.pageBuilder.finding.typeNotAllowed` | `"{type}" is not in config.allowedElements — skipped at render time.` |
| `coar.pageBuilder.finding.typeUnknown` | `Element type "{type}" is not registered — skipped at runtime.` |
| `coar.pageBuilder.finding.visibleCircular` | `visibleWhen chain around field "{name}" is circular — hidden controllers cannot be edited, so these fields can lock each other permanently hidden.` |
| `coar.pageBuilder.finding.visibleContext` | `visibleWhen references unknown context path "{path}".` |
| `coar.pageBuilder.finding.visibleDepth` | `visibleWhen nesting exceeds the maximum depth of 4.` |
| `coar.pageBuilder.finding.visibleField` | `visibleWhen references field "{name}", which is not on the page.` |
| `coar.pageBuilder.finding.visibleItem` | `visibleWhen references unknown repeat-item path "{path}".` |
| `coar.pageBuilder.finding.visibleMalformed` | `visibleWhen is malformed — the node stays always visible.` |
| `coar.pageBuilder.finding.visibleNever` | `visibleWhen.equals can never match the multi-value field "{name}" — the node stays hidden.` |

## Validation messages on the page

| Key | English |
|---|---|
| `coar.pageBuilder.validation.email` | `Enter a valid email address` |
| `coar.pageBuilder.validation.matchField` | `Does not match` |
| `coar.pageBuilder.validation.maxLength` | `Maximum {n} characters` |
| `coar.pageBuilder.validation.minLength` | `Minimum {n} characters` |
| `coar.pageBuilder.validation.pattern` | `Invalid format` |
| `coar.pageBuilder.validation.required` | `This field is required` |

## Failed actions on the page

| Key | English |
|---|---|
| `coar.pageBuilder.formError.actionFailed` | `Something went wrong. Please try again.` |
