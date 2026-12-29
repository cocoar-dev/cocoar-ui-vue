import { interpolate } from '@cocoar/vue-localization'
import type { TranslatableText, Translate } from '../elements/registry'
import type { AuthoringFinding } from './useAuthoringFindings'

/** What the Builder says about a document, by the last part of its translation key. */
const FINDING_TEXTS = {
  nameReserved: 'Name "{name}" is reserved.',
  nameInvalid: 'Name is required and must be a JavaScript identifier.',
  pageSizeIgnored: 'Page size is owned by the host container — ignored: {properties}.',
  typeUnknown: 'Element type "{type}" is not registered — skipped at runtime.',
  typeNotAllowed: '"{type}" is not in config.allowedElements — skipped at render time.',
  stylePreset: 'Style presets were removed — the "stylePreset" of this node no longer does anything.',
  noAction: 'This element has no action — triggering it will do nothing.',
  actionUnknown: 'Action "{action}" is not in config.availableActions.',
  actionValues: 'Action values must be a JSON-safe object.',
  actionValueField: 'Dynamic action-value key is empty or reserved.',
  actionValue: 'Dynamic action value must be JSON-safe.',
  patternInvalid: 'validation.pattern {pattern} is not a valid regular expression.',
  imageMissing: 'Image has no Asset ID — nothing will render.',
  optionsSource: 'optionsSourceId "{id}" is set, but config.optionsSource is not configured — the static options are used.',
  expressionEmpty: 'Expression binding for "{property}" is empty.',
  expressionTooLong: 'Expression binding for "{property}" exceeds 10,000 characters.',
  bindingContext: 'Binding for "{property}" references unknown context path "{path}".',
  bindingItem: 'Binding for "{property}" references unknown repeat-item path "{path}".',
  bindingField: 'Binding for "{property}" references unknown form field "{path}".',
  bindingSelection: 'Binding for "{property}" references unknown repeat selection "{path}".',
  bindingState: 'Page-state binding for "{property}" requires a path.',
  bindingIndex: 'Binding for "{property}" uses a repeat index outside a Repeat.',
  repeatSource: 'Repeat source "{path}" is not an allowlisted array.',
  repeatKey: 'Repeat key "{path}" is not an allowed item path.',
  repeatField: 'Every row of the repeater shows and changes the same value "{name}". For a choice per row, use the selection of the repeater.',
  fieldUnknown: 'Field "{name}" is not in the field contract.',
  fieldIncompatible: '"{type}" cannot edit field "{name}" ({valueType}).',
  nameDuplicate: 'Duplicate name "{name}" — Page Code references must be unique.',
  visibleDepth: 'visibleWhen nesting exceeds the maximum depth of 4.',
  visibleContext: 'visibleWhen references unknown context path "{path}".',
  visibleItem: 'visibleWhen references unknown repeat-item path "{path}".',
  visibleField: 'visibleWhen references field "{name}", which is not on the page.',
  visibleMalformed: 'visibleWhen is malformed — the node stays always visible.',
  visibleNever: 'visibleWhen.equals can never match the multi-value field "{name}" — the node stays hidden.',
  visibleCircular: 'visibleWhen chain around field "{name}" is circular — hidden controllers cannot be edited, so these fields can lock each other permanently hidden.',
  defaultButtons: '{count} buttons are marked as default — Enter fires only the first in tree order.',
  fieldMissing: 'Contract field "{name}" (required) is not on the page.',
  codeCompile: '{code} does not compile: {reason}',
  codeRun: '{code} failed: {reason}',
} as const

type FindingContent = Pick<AuthoringFinding, 'message' | 'text'>

/** The content of a finding: English for hosts and logs, and what the Builder translates. */
export function findingContent(text: TranslatableText): FindingContent {
  return { message: interpolate(text.fallback, text.params), text }
}

export function findingMessage(name: keyof typeof FINDING_TEXTS, params?: Record<string, unknown>): FindingContent {
  return findingContent({ key: `coar.pageBuilder.finding.${name}`, fallback: FINDING_TEXTS[name], params })
}

/** The finding in the language of the Builder. */
export function findingText(t: Translate, { message, text }: AuthoringFinding): string {
  return text ? t(text.key, text.params, text.fallback) : message
}
