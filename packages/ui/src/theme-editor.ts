/**
 * `@cocoar/vue-ui/theme-editor`: the live Theme Editor and the controller that reads and
 * drives it from code. Its own entry, so an app that does not mount the editor does not load it.
 */
import CoarThemeEditor from './components/theme-editor/CoarThemeEditor.vue';

export default CoarThemeEditor;
export { CoarThemeEditor };
export {
  useThemeEditorController, CoarThemeEditorError,
} from './components/theme-editor/theme-editor-controller';
export type {
  CoarThemeCheckpoint, CoarThemeCheckpointAuthor, CoarThemeCheckpointStore, CoarThemeControl, CoarThemeControlId,
  CoarThemeControlValues, CoarThemeInput, CoarThemeInputLevel, CoarThemeEditorChange, CoarThemeEditorCheckpoints, CoarThemeEditorController, CoarThemeEditorTheme,
  CoarThemeEditorIssue, CoarThemeEditorPatch, CoarThemeEditorPresetInfo, CoarThemeEditorState,
  PaletteKey as CoarThemePaletteKey, PanelSection as CoarThemeEditorSection, SemanticOverride as CoarThemeSemanticOverride,
  StepOverride as CoarThemePaletteStep, ThemeScheme as CoarThemeScheme,
} from './components/theme-editor/theme-editor-controller';
export { serializeRoleTheme } from './theme/role-theme';
export type { CoarRoleTheme } from './theme/role-theme';
