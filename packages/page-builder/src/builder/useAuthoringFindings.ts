import { computed, type Ref } from 'vue';
import { isElementAllowed } from '../schema';
import type { ActionProps, ButtonNode, ElementNode, PageConfig, PageNode } from '../schema';
import { compilePagePattern, isUnsafeFieldName } from '../renderSafety';
import { PAGE_ROOT_IGNORED_STYLE_KEYS } from '../styleMapping';
import { isJsonSafeActionValue, isJsonSafeActionValues, isSafeActionValueField } from '../actionValues';
import type { TranslatableText } from '../elements/registry';
import { useMergedElements } from '../elements/useMergedElements';
import { isFieldCompatible } from '../elements/fieldContract';
import { validatePageDocument } from '../documentValidation';
import { isValidElementName } from './nodeDefaults';
import { applyPageCodeValues, elementCodeHasClickAction } from '../pageCode';
import { findingContent, findingMessage } from './findingTexts';

export type FindingSeverity = 'warning' | 'error';

export interface AuthoringFinding {
  /** Stable ID of the node the issue belongs to. */
  nodeId: string
  /** Which property of the node is the problem (used to surface the issue near a specific field). */
  field?: string
  /** Human-readable explanation, in English. */
  message: string
  /** The message as the Builder translates it; without it, the Builder shows `message`. */
  text?: TranslatableText
  severity: FindingSeverity
}

/**
 * Walk the schema reactively and surface common authoring mistakes — buttons
 * without actions, duplicate field names, images without assets, action IDs
 * that aren't in the configured allowlist. Builder UI consumes these to draw
 * warning icons in the outline and inline hints in the props panel.
 *
 * The renderer does NOT consult these — disallowed elements (the actual
 * security boundary) are enforced separately. Validation is purely a UX
 * scaffold for the builder.
 */
export function useAuthoringFindings(
  schema: Ref<PageNode>,
  config: Ref<PageConfig | undefined>,
  /** Findings from outside the document walk, such as the errors of a running preview. */
  additional?: Readonly<Ref<readonly AuthoringFinding[]>>,
) {
  // Runs in component setup, so the inject inside resolves normally.
  const elements = useMergedElements(config);

  const findings = computed<AuthoringFinding[]>(() => {
    // Values set in the panel live in the code; judge the document with them applied.
    const page = applyPageCodeValues(schema.value);
    const out: AuthoringFinding[] = [];
    const namedElements: Array<{ node: PageNode; name: string }> = [];
    const namedFields: Array<{ node: PageNode; name: string }> = [];
    const conditionalNodes: Array<{ node: PageNode; vw: unknown }> = [];
    const registry = elements.value;
    const knownActions = new Set(config.value?.availableActions?.map((a) => a.id) ?? []);
    const hasAvailableActions = (config.value?.availableActions?.length ?? 0) > 0;
    const root = schema.value as import('../schema').PageRootNode;
    const codeDriven = schema.value.type === 'page'
      && (!!root.pageCode?.trim() || !!root.rootCode?.trim() || !!root.stateCode?.trim());

    // Binding validation needs page-wide names even when the referenced node
    // appears later in tree order. Repeat ancestry, on the other hand, is
    // deliberately local: `item` and `index` only exist inside that repeat.
    const knownFieldNames = new Set<string>();
    const knownSelectionNames = new Set<string>();
    const repeatAncestor = new Map<string, import('../schema').RepeatNode | undefined>();
    const indexBindingScope = (
      current: PageNode,
      parentRepeat?: import('../schema').RepeatNode,
    ) => {
      repeatAncestor.set(current.id, parentRepeat);
      if (current.type !== 'page') {
        const element = current as ElementNode;
        if (registry[current.type]?.value && isValidElementName(element.name) && element.name !== '$selection') {
          knownFieldNames.add(element.name!);
        }
        if (current.type === 'repeat') {
          const selectionName = (current as import('../schema').RepeatNode).props.selection?.name;
          if (selectionName) knownSelectionNames.add(selectionName);
        }
      }
      const nextRepeat = current.type === 'repeat'
        ? current as import('../schema').RepeatNode
        : parentRepeat;
      if ('children' in current && Array.isArray(current.children)) {
        for (const child of current.children) indexBindingScope(child, nextRepeat);
      }
    };
    indexBindingScope(page);

    walk(page, (n) => {
      if (n.type !== 'page') {
        const name = (n as ElementNode).name;
        if (typeof name === 'string' && isUnsafeFieldName(name)) {
          out.push({
            nodeId: n.id,
            field: 'name',
            severity: 'error',
            ...findingMessage('nameReserved', { name }),
          });
        } else if (!isValidElementName(name)) {
          out.push({
            nodeId: n.id,
            field: 'name',
            severity: 'error',
            ...findingMessage('nameInvalid'),
          });
        } else {
          namedElements.push({ node: n, name });
        }
      }

      // ── The page is exactly its host container, so size values on the root
      //    are dropped. Page Root Code can still assign them, so say so rather
      //    than let the author wonder why nothing happens ──
      if (n.type === 'page') {
        const sized = PAGE_ROOT_IGNORED_STYLE_KEYS.filter(
          (key) => (n.style as Record<string, unknown> | undefined)?.[key] !== undefined,
        );
        if (sized.length > 0) {
          out.push({
            nodeId: n.id,
            field: 'style',
            severity: 'warning',
            ...findingMessage('pageSizeIgnored', { properties: sized.join(', ') }),
          });
        }
      }

      // ── Type must be registered and allowed — otherwise the runtime SKIPS
      //    the node silently, which the author must learn about before saving ──
      const def = n.type === 'page' ? undefined : registry[n.type];
      if (n.type !== 'page' && !def) {
        out.push({
          nodeId: n.id,
          field: 'type',
          severity: 'warning',
          ...findingMessage('typeUnknown', { type: String(n.type) }),
        });
        return;
      }
      if (!isElementAllowed(n.type, config.value)) {
        out.push({
          nodeId: n.id,
          field: 'type',
          severity: 'error',
          ...findingMessage('typeNotAllowed', { type: n.type }),
        });
      }

      // ── Style presets were removed. A document written against an older
      //    version still carries the key; say so rather than let the author
      //    wonder why the look is gone — and never strip it silently ──
      if ((n as { stylePreset?: unknown }).stylePreset !== undefined) {
        out.push({
          nodeId: n.id,
          field: 'stylePreset',
          severity: 'warning',
          ...findingMessage('stylePreset'),
        });
      }

      // ── Registry-declared action elements: shared wiring + payload ──────
      if (def?.action && !codeDriven) {
        const actionProps = (n as ElementNode<string, ActionProps>).props;
        const action = actionProps.action;
        if (!action && elementCodeHasClickAction((n as ElementNode).elementCode ?? '')) {
          // Its click code is the action.
        } else if (!action) {
          out.push({
            nodeId: n.id,
            field: 'action',
            severity: 'warning',
            ...findingMessage('noAction'),
          });
        } else if (hasAvailableActions && !knownActions.has(action)) {
          out.push({
            nodeId: n.id,
            field: 'action',
            severity: 'warning',
            ...findingMessage('actionUnknown', { action }),
          });
        }
        if (actionProps.actionValues !== undefined && !isJsonSafeActionValues(actionProps.actionValues)) {
          out.push({
            nodeId: n.id,
            field: 'actionValues',
            severity: 'error',
            ...findingMessage('actionValues'),
          });
        }
        if (actionProps.actionValueField !== undefined && !isSafeActionValueField(actionProps.actionValueField)) {
          out.push({
            nodeId: n.id,
            field: 'actionValueField',
            severity: 'error',
            ...findingMessage('actionValueField'),
          });
        }
        if (actionProps.actionValue !== undefined && !isJsonSafeActionValue(actionProps.actionValue)) {
          out.push({
            nodeId: n.id,
            field: 'actionValue',
            severity: 'error',
            ...findingMessage('actionValue'),
          });
        }
      }

      // ── String-rule elements (textRules): pattern must compile ─────────
      // Cast: without a type-literal check there is no narrowing past the root.
      const pattern = def?.value?.textRules ? (n as ElementNode).validation?.pattern : undefined;
      if (pattern && compilePagePattern(pattern) === null) {
        out.push({
          nodeId: n.id,
          field: 'validation',
          severity: 'error',
          ...findingMessage('patternInvalid', { pattern: JSON.stringify(pattern) }),
        });
      }

      // ── Image: assetId required ────────────────────────────────────────
      if (!codeDriven && n.type === 'image' && !n.props.assetId) {
        out.push({
          nodeId: n.id,
          field: 'assetId',
          severity: 'error',
          ...findingMessage('imageMissing'),
        });
      }

      // ── Dynamic options: the source callback must be configured ────────
      const sourceId = ((n as ElementNode).props as { optionsSourceId?: unknown } | undefined)
        ?.optionsSourceId;
      if (typeof sourceId === 'string' && sourceId && !config.value?.optionsSource) {
        out.push({
          nodeId: n.id,
          field: 'optionsSourceId',
          severity: 'warning',
          ...findingMessage('optionsSource', { id: sourceId }),
        });
      }

      // ── Element-owned lint: merged into the same issue list ────────────
      if (def?.builder?.lint) {
        for (const found of def.builder.lint(n as ElementNode, config.value)) {
          out.push({
            nodeId: n.id,
            severity: found.severity,
            ...findingContent(found.message),
          });
        }
      }

      // ── Value elements: collect names for duplicate detection ──────────
      if (def?.value) {
        const name = (n as { name?: string }).name;
        if (isValidElementName(name) && name !== '$selection') {
          namedFields.push({ node: n, name });
          // One name, one value: the repeater has no value per row.
          if (repeatAncestor.get(n.id)) {
            out.push({ nodeId: n.id, field: 'name', severity: 'warning', ...findingMessage('repeatField', { name }) });
          }
        }
      }

      // ── Conditional visibility: checked against the named fields later ─
      const vw = (n as ElementNode).visibleWhen;
      if (vw !== undefined) conditionalNodes.push({ node: n, vw });

      // ── Runtime bindings: only declared context/item paths are authorable ─
      for (const [prop, binding] of Object.entries((n as ElementNode).bindings ?? {})) {
        if (!binding || typeof binding !== 'object' || !('source' in binding)) continue;
        if (binding.source === 'expression') {
          const source = typeof binding.expression === 'string' ? binding.expression.trim() : '';
          if (!source) out.push({ nodeId: n.id, field: `bindings.${prop}`, severity: 'error', ...findingMessage('expressionEmpty', { property: prop }) });
          else if (source.length > 10_000) out.push({ nodeId: n.id, field: `bindings.${prop}`, severity: 'error', ...findingMessage('expressionTooLong', { property: prop }) });
          continue;
        }
        if (binding.source === 'context') {
          const known = config.value?.contextFields?.some((field) => field.path === binding.path);
          if (!known) out.push({ nodeId: n.id, field: `bindings.${prop}`, severity: 'error', ...findingMessage('bindingContext', { property: prop, path: String(binding.path ?? '') }) });
        }
        if (binding.source === 'state' && !binding.path) {
          out.push({ nodeId: n.id, field: `bindings.${prop}`, severity: 'error', ...findingMessage('bindingState', { property: prop }) });
        }
        if (binding.source === 'item') {
          const repeat = repeatAncestor.get(n.id);
          const contract = config.value?.contextFields?.find((field) => field.path === repeat?.props.contextPath && field.type === 'array');
          const known = contract?.itemFields?.some((item) => item.path === binding.path);
          if (!known) out.push({ nodeId: n.id, field: `bindings.${prop}`, severity: 'error', ...findingMessage('bindingItem', { property: prop, path: String(binding.path ?? '') }) });
        }
        if (binding.source === 'index' && !repeatAncestor.get(n.id)) {
          out.push({ nodeId: n.id, field: `bindings.${prop}`, severity: 'error', ...findingMessage('bindingIndex', { property: prop }) });
        }
        if (binding.source === 'field' && (!binding.path || !knownFieldNames.has(binding.path))) {
          out.push({ nodeId: n.id, field: `bindings.${prop}`, severity: 'error', ...findingMessage('bindingField', { property: prop, path: String(binding.path ?? '') }) });
        }
        if (binding.source === 'selection' && (!binding.path || !knownSelectionNames.has(binding.path))) {
          out.push({ nodeId: n.id, field: `bindings.${prop}`, severity: 'error', ...findingMessage('bindingSelection', { property: prop, path: String(binding.path ?? '') }) });
        }
      }

      if (n.type === 'repeat' && !codeDriven) {
        const repeat = n as import('../schema').RepeatNode;
        const contract = config.value?.contextFields?.find((field) => field.path === repeat.props.contextPath && field.type === 'array');
        if (!contract) out.push({ nodeId: n.id, field: 'props.contextPath', severity: 'error', ...findingMessage('repeatSource', { path: repeat.props.contextPath }) });
        else if (!contract.itemFields?.some((field) => field.path === repeat.props.keyPath)) out.push({ nodeId: n.id, field: 'props.keyPath', severity: 'error', ...findingMessage('repeatKey', { path: repeat.props.keyPath }) });
      }

      // ── Field contract: bindings must exist and be type-compatible ─────
      const contract = config.value?.dataContract;
      if (contract && def?.value) {
        const name = (n as { name?: string }).name;
        const field = name ? contract.find((f) => f.name === name) : undefined;
        if (name && name !== '$selection' && !field && !config.value?.allowCustomFields) {
          out.push({
            nodeId: n.id,
            field: 'name',
            severity: 'error',
            ...findingMessage('fieldUnknown', { name }),
          });
        } else if (field && !isFieldCompatible(def, field)) {
          out.push({
            nodeId: n.id,
            field: 'name',
            severity: 'error',
            ...findingMessage('fieldIncompatible', { type: n.type, name: field.name, valueType: field.valueType }),
          });
        }
      }
    });

    // ── Every public element name is page-wide unique ───────────────────
    const seen = new Map<string, PageNode[]>();
    for (const { node, name } of namedElements) {
      const list = seen.get(name) ?? [];
      list.push(node);
      seen.set(name, list);
    }
    for (const [name, nodes] of seen) {
      if (nodes.length < 2) continue;
      for (const n of nodes) {
        out.push({
          nodeId: n.id,
          field: 'name',
          severity: 'error',
          ...findingMessage('nameDuplicate', { name }),
        });
      }
    }

    // ── visibleWhen: the controlling field must exist on the page, and an
    //    `equals` condition on an array-valued controller can never match ──
    const boundNames = new Set(namedFields.map((f) => f.name));
    for (const { node: n, vw } of conditionalNodes) {
      const extended = vw as import('../schema').VisibleWhen;
      if (extended?.source || extended?.all || extended?.any) {
        const visit = (condition: import('../schema').VisibleWhen, depth = 0) => {
          if (depth > 4) {
            out.push({ nodeId: n.id, field: 'visibleWhen', severity: 'error', ...findingMessage('visibleDepth') });
            return;
          }
          for (const child of condition.all ?? condition.any ?? []) visit(child, depth + 1);
          if (condition.source === 'context' && !config.value?.contextFields?.some((field) => field.path === condition.path)) {
            out.push({ nodeId: n.id, field: 'visibleWhen', severity: 'error', ...findingMessage('visibleContext', { path: String(condition.path ?? '') }) });
          }
          if (condition.source === 'item' && !config.value?.contextFields?.some((field) => field.itemFields?.some((item) => item.path === condition.path))) {
            out.push({ nodeId: n.id, field: 'visibleWhen', severity: 'error', ...findingMessage('visibleItem', { path: String(condition.path ?? '') }) });
          }
          if (condition.source === 'field' && condition.path && !boundNames.has(condition.path)) {
            out.push({ nodeId: n.id, field: 'visibleWhen', severity: 'warning', ...findingMessage('visibleField', { name: condition.path }) });
          }
        };
        visit(extended);
        continue;
      }
      const cond = vw as { field?: unknown; equals?: unknown } | null;
      if (!cond || typeof cond !== 'object' || typeof cond.field !== 'string' || !cond.field) {
        out.push({
          nodeId: n.id,
          field: 'visibleWhen',
          severity: 'warning',
          ...findingMessage('visibleMalformed'),
        });
        continue;
      }
      if (!boundNames.has(cond.field)) {
        out.push({
          nodeId: n.id,
          field: 'visibleWhen',
          severity: 'warning',
          ...findingMessage('visibleField', { name: cond.field }),
        });
        continue;
      }
      const controllerNode = namedFields.find((f) => f.name === cond.field)?.node;
      const controllerDef = controllerNode ? registry[controllerNode.type] : undefined;
      if (
        'equals' in cond && !Array.isArray(cond.equals) &&
        controllerDef?.value?.types?.includes('string[]')
      ) {
        out.push({
          nodeId: n.id,
          field: 'visibleWhen',
          severity: 'warning',
          ...findingMessage('visibleNever', { name: cond.field }),
        });
      }
    }

    // ── visibleWhen: circular chains can lock fields permanently hidden — a
    //    hidden controller cannot be edited to unhide its dependents. A field
    //    is controlled by its OWN condition and by every ANCESTOR container's
    //    condition (hiding gates whole subtrees), self-references included ──
    const controllersByName = new Map<string, { node: PageNode; fields: Set<string> }>();
    const collectControllers = (n: PageNode, inherited: string[]) => {
      const vw = (n as ElementNode).visibleWhen as { field?: unknown } | undefined;
      const ownField =
        vw && typeof vw === 'object' && typeof vw.field === 'string' && vw.field
          ? vw.field
          : undefined;
      const chain = ownField ? [...inherited, ownField] : inherited;
      const def = n.type === 'page' ? undefined : registry[n.type];
      const name = (n as ElementNode).name;
      if (def?.value && typeof name === 'string' && name && chain.length > 0
        && !controllersByName.has(name)) {
        controllersByName.set(name, { node: n, fields: new Set(chain) });
      }
      if ('children' in n && Array.isArray(n.children)) {
        for (const c of n.children) collectControllers(c, chain);
      }
    };
    collectControllers(schema.value, []);

    const dfsState = new Map<string, 'active' | 'done'>();
    const inCycle = new Set<string>();
    const dfs = (name: string, stack: string[]) => {
      dfsState.set(name, 'active');
      stack.push(name);
      for (const field of controllersByName.get(name)!.fields) {
        if (!controllersByName.has(field)) continue; // stable root — no loop through it
        const state = dfsState.get(field);
        if (state === 'active') {
          for (const member of stack.slice(stack.indexOf(field))) inCycle.add(member);
        } else if (state === undefined) {
          dfs(field, stack);
        }
      }
      stack.pop();
      dfsState.set(name, 'done');
    };
    for (const name of controllersByName.keys()) {
      if (!dfsState.has(name)) dfs(name, []);
    }
    for (const name of inCycle) {
      out.push({
        nodeId: controllersByName.get(name)!.node.id,
        field: 'visibleWhen',
        severity: 'warning',
        ...findingMessage('visibleCircular', { name }),
      });
    }

    // ── Enter-to-submit: only ONE default button can win. A page of several
    //    steps has one in each, so buttons that show conditionally do not count ──
    const alwaysShownDefaults = (n: PageNode): PageNode[] => {
      if ((n as ElementNode).visibleWhen !== undefined) return [];
      if (n.type === 'button') return (n as ButtonNode).props.default ? [n] : [];
      return 'children' in n && Array.isArray(n.children) ? n.children.flatMap(alwaysShownDefaults) : [];
    };
    const defaultButtons = codeDriven ? [] : alwaysShownDefaults(page);
    if (defaultButtons.length > 1) {
      for (const n of defaultButtons) {
        out.push({
          nodeId: n.id,
          field: 'default',
          severity: 'warning',
          ...findingMessage('defaultButtons', { count: defaultButtons.length }),
        });
      }
    }

    // ── Field contract: required fields must be collected somewhere ───────
    const contract = config.value?.dataContract;
    if (contract) {
      const bound = new Set(namedFields.map((f) => f.name));
      for (const field of contract) {
        if (field.required && !bound.has(field.name)) {
          out.push({
            nodeId: schema.value.id,
            field: 'fields',
            severity: 'warning',
            ...findingMessage('fieldMissing', { name: field.name }),
          });
        }
      }
    }

    // Runtime activation uses the same contract. Surface any remaining hard
    // failures (required nodes, limits, locked security presentation) while authoring.
    for (const issue of validatePageDocument(schema.value, config.value).issues) {
      if (issue.field !== 'document') continue;
      const nodeId = issue.nodeId ?? schema.value.id;
      if (out.some((existing) => existing.nodeId === nodeId && existing.field === issue.field && existing.message === issue.message)) continue;
      out.push({ nodeId, field: issue.field, severity: 'error', message: issue.message });
    }

    out.push(...(additional?.value ?? []));
    return out;
  });

  const byNodeId = computed<Map<string, AuthoringFinding[]>>(() => {
    const m = new Map<string, AuthoringFinding[]>();
    for (const finding of findings.value) {
      const list = m.get(finding.nodeId) ?? [];
      list.push(finding);
      m.set(finding.nodeId, list);
    }
    return m;
  });

  return { findings, byNodeId };
}

function walk(node: PageNode, fn: (n: PageNode) => void) {
  fn(node);
  if ('children' in node && Array.isArray(node.children)) {
    for (const c of node.children) walk(c, fn);
  }
}

export type UseAuthoringFindingsReturn = ReturnType<typeof useAuthoringFindings>;
