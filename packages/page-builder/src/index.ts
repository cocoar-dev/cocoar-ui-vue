// Roles a role theme (such as Compact) gives the builder chrome; inert without one.
import './styles/compact.css';

export { default as CoarPageRenderer } from './CoarPageRenderer.vue';
export { default as CoarPageBuilder } from './CoarPageBuilder.vue';

export type { ActionValues, ActionHandler, CustomValidator } from './context';
export { FORM_ERROR_KEY } from './context';

export type {
  PageNode,
  PageCompositionReference,
  PageCompositionOrigin,
  ElementType,
  NodeStyle,
  PageBreakpoint,
  ResponsiveNodeStyles,
  PageContextValueType,
  PageContextItemField,
  PageContextField,
  RuntimeBinding,
  RuntimeExpressionBinding,
  RuntimeExpressionValues,
  RuntimeTemplate,
  PropertyBinding,
  LocalizedValue,
  TranslationBinding,
  PageTranslations,
  FieldValidation,
  VisibleWhen,
  ContainerNode,
  BuiltinNode,
  ElementNode,
  ElementProps,
  EmptyProps,
  OptionItem,
  PageRootNode,
  PagePreviewViewport,
  StackNode,
  CardNode,
  SectionNode,
  RepeatNode,
  RepeatSelection,
  DividerNode,
  SpacerNode,
  HeadingNode,
  ParagraphNode,
  NoteNode,
  FeedbackNode,
  TextInputNode,
  PasswordInputNode,
  NumberInputNode,
  CheckboxNode,
  SwitchNode,
  RadioGroupNode,
  SelectNode,
  MultiSelectNode,
  OtpInputNode,
  DateInputNode,
  DateTimeInputNode,
  ActionProps,
  ButtonNode,
  LinkNode,
  ImageNode,
  VisualMarkupNode,
  PageConfig,
  PageVisualFont,
  PageVisualMarkupConfig,
  PageValueType,
  PageFieldSpec,
} from './schema';

export {
  compilePageCompositions,
  createInMemoryPageCompositionRepository,
  materializePageComposition,
  validatePageCompositionReferences,
  type CreatePageCompositionInput,
  type MaybePromise,
  type PageCompositionDefinition,
  type PageCompositionIssue,
  type PageCompositionRepository,
  type PageCompositionSummary,
  type PublishPageCompositionInput,
} from './compositions';

export { CURRENT_PAGE_SCHEMA_VERSION } from './schema';
export type { PageCompositionManagement } from './builder/usePageCompositions';

// ─── Browser Page Runtime ────────────────────────────────────────────────────

export {
  withRuntimeEndowmentContext,
  type ContextualRuntimeEndowmentMethod,
  type ContextualRuntimeEndowmentMethodHandler,
  type RuntimeEndowmentContext,
  type RuntimeEndowmentObject,
  type RuntimeEndowments,
} from '#page-runtime-worker';
export {
  PageRuntimeHost,
  PageRuntimeSession,
  definePageRuntimeHost,
  type PageRuntimeGrantContext,
  type PageRuntimeHostOptions,
  type PageRuntimeSessionOptions,
} from './runtime/PageRuntimeHost';
export {
  type RuntimeBootstrapMetrics,
  type RuntimeDefinition,
  type RuntimeInitializationMetrics,
  type RuntimeReactiveUpdate,
  type RuntimeResourceState,
  type RuntimeValue,
} from './runtime/runtimeProtocol';
export {
  usePageCodeRuntime,
  type PageCodeError,
  type PageCodeRuntimeOptions,
} from './runtime/usePageCodeRuntime';
export {
  PAGE_BREAKPOINT_WIDTHS,
  breakpointForWidth,
} from './responsive';

export {
  normalizePageSchema,
  migrateLegacyTypes,
  KNOWN_ELEMENT_TYPES,
  type NormalizeIssue,
  type NormalizeOptions,
  type NormalizeResult,
} from './builder/schemaNormalize';

export { migrateV1PropsBag } from './builder/schemaMigrateV1';

// ─── Element registry (consumer-facing) ───────────────────────────────────────

export {
  definePageElement,
  mergeElementRegistries,
  PAGE_ELEMENT_TYPES_KEY,
  QUICK_PROPERTY_PRESETS,
  QUICK_COMPOUND_PRESETS,
  type PageElementDefinition,
  type PageElementBuilderDefinition,
  type PageElementQuickProperty,
  type PageElementQuickPropertyOption,
  type PageElementQuickCompound,
  type PageElementQuickCompoundPart,
  type PageElementQuickEntry,
  type QuickPropertyPath,
  type PageElementRegistry,
  type ElementValueSpec,
  type ElementLintIssue,
  type I18nText,
  type TranslatableText,
  type Translate,
} from './elements/registry';

export { usePageElement, type PageElementContext } from './elements/usePageElement';
export { useResolvedOptions } from './elements/useResolvedOptions';

export { validatePageDocument, type PageDocumentIssue, type PageDocumentValidationResult } from './documentValidation';

/**
 * The builder's authoring findings — the same list `<CoarPageBuilder>` draws
 * in its outline and props panel and emits via `@findings`. Exported for
 * hosts that need them OUTSIDE a mounted builder (a save gate, a document
 * dashboard). Call it in a component `setup()`: it resolves the element
 * registry reactively, honouring `config.elementTypes` and an app-level
 * `PAGE_ELEMENT_TYPES_KEY` provide alike.
 *
 * Not the activation contract — `validatePageDocument` is what the runtime
 * enforces. These are UX hints on top of it.
 */
export {
  useAuthoringFindings,
  type AuthoringFinding,
  type FindingSeverity,
  type UseAuthoringFindingsReturn,
} from './builder/useAuthoringFindings';

export {
  collectPageRuntimeExpressions,
  type PageRuntimeExpressionDefinition,
} from './runtimeExpressions';
export {
  readElementQuickProperties,
  setElementQuickProperty,
  type PageCodeRuntimeValues,
} from './pageCode';

export {
  defineFields,
  type TypedFieldSpec,
  type ValueTypeFor,
} from './elements/fieldContract';

/** Shared options-list editor, exported so consumer inspectors can reuse it. */
export { default as OptionsEditor } from './builder/props/OptionsEditor.vue';
export type { EditorOption } from './builder/props/OptionsEditor.vue';
