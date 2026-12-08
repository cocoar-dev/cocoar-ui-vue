import path from 'node:path';
import { serveMcp } from './mcp/rpc';
import { mockupTools } from './mcp/tools';

export { serveMcp, type McpTool } from './mcp/rpc';
export { mockupTools } from './mcp/tools';
export { themeChanges, type ThemeChange } from './mcp/diff';

const INSTRUCTIONS = [
  'Drives the mockup of an app built with @cocoar/vue-ui: its screens run in a page with the live Theme Editor, and these tools turn the controls of that editor while the user watches.',
  'Start with mockup_status. It needs the dev server of the mockup running and its page open in a browser.',
  'Do not leave the default look by accident: read describe_theme_controls, choose a preset on purpose (apply_preset or set_theme with "preset"), then set brand colours, corners, spacing, density, depth, typeface and motion with set_theme. Use show to look at each screen on each device and in dark.',
  'When the theme is your proposal, call mark_proposal and tell the user they can adjust it in the editor (open_editor). It is then a checkpoint in the Checkpoints tab of the editor, where the user sets their own and returns to any of them; set one yourself (save_checkpoint) before you try another direction. On their next message call get_user_changes and take what they changed as their intent.',
  'The dev server saves the theme on every change (theme.json and a CSS file, see export_css); there is nothing to save by hand. Every change answers with "saved": when it is false, tell the user what the warning says before going on, because the change is lost with the next reload.',
].join(' ');

/**
 * Runs one tool and resolves with its answer, for an agent that has a shell but no MCP client
 * for this mockup. Throws for a tool that does not exist, and with what a tool refuses.
 */
export async function runMockupTool(options: { project?: string; tool: string; args?: Record<string, unknown> }): Promise<unknown> {
  const tools = mockupTools(path.resolve(options.project ?? '.'));
  const tool = tools.find((entry) => entry.name === options.tool);
  if (!tool) throw new Error(`There is no tool "${options.tool}"; there is ${tools.map((entry) => entry.name).join(', ')}.`);
  return tool.run(options.args ?? {});
}

/** The tools by name, with what each is for. */
export function describeMockupTools(): { name: string; description: string; inputSchema: unknown }[] {
  return mockupTools('.').map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
}

/** Runs the Model Context Protocol server of a mockup on standard input and output. */
export function runMockupMcp(options: { project?: string; version?: string } = {}): Promise<void> {
  const dir = path.resolve(options.project ?? '.');
  return serveMcp(
    { name: 'cocoar-mockup', version: options.version ?? '0.0.0', instructions: INSTRUCTIONS },
    mockupTools(dir),
    process.stdin,
    process.stdout,
  );
}
