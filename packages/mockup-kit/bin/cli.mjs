#!/usr/bin/env node
// `cocoar-mockup init <folder>`: a new mockup from the template of this package.
// `cocoar-mockup mcp [--project <folder>]`: the Model Context Protocol server of a mockup.
// `cocoar-mockup tool [<name> [<json>]] [--project <folder>]`: one tool of that server, once.

import { cpSync, existsSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const USAGE = `Usage: cocoar-mockup init <folder> [--name <theme>]
       cocoar-mockup mcp [--project <folder>]
       cocoar-mockup tool [<name> [<arguments as JSON>]] [--project <folder>]

init   Creates a mockup in <folder> (it must be empty or not exist): a small Vite app with
       @cocoar/vue-ui, the mockup shell and the live Theme Editor.

         --name <theme>     the name of the theme (lower-case letters, digits, hyphens).
                            Default: the name of the folder.

mcp    Runs a Model Context Protocol server on standard input and output, for an AI agent
       to drive the Theme Editor of the mockup while its dev server runs.

         --project <folder> the folder of the mockup (where theme.json is kept).
                            Default: the current folder.

tool   Runs one tool of that server and prints its answer as JSON, for an agent that has a
       shell but no MCP client for this mockup. Without a name it lists the tools.

         cocoar-mockup tool set_theme '{ "patch": { "preset": "saas" } }' --project <folder>`;

/** The name of a folder as a theme name: `My App` becomes `my-app`. */
export function themeName(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'mockup';
}

/**
 * Copies the template into `target` and makes it a project of its own. `kit` says where the
 * packages come from: `{ version }` from npm, `{ repository }` from a checkout of the repository.
 */
export function createMockup(target, { name, kit }) {
  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new Error(`${target} is not empty.`);
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
    throw new Error(`The theme name "${name}" must be lower-case letters, digits and single hyphens.`);
  }
  cpSync(path.join(packageDir, 'template'), target, {
    recursive: true,
    // Not what running the template in the repository left behind.
    filter: (source) => !/(^|[\\/])(node_modules|dist|\.cocoar-mockup|theme\.json|checkpoints\.json|coar-theme--[a-z0-9-]+\.css)$/.test(source),
  });
  renameSync(path.join(target, 'gitignore'), path.join(target, '.gitignore'));

  const manifestPath = path.join(target, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.name = name.endsWith('-mockup') ? name : `${name}-mockup`;
  for (const [dependency, folder] of [['@cocoar/vue-mockup-kit', 'mockup-kit'], ['@cocoar/vue-ui', 'ui']]) {
    manifest.dependencies[dependency] = kit.repository
      ? `link:${path.join(kit.repository, 'packages', folder)}`
      : `^${kit.version}`;
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  for (const file of ['vite.config.ts', 'README.md']) {
    const filePath = path.join(target, file);
    writeFileSync(filePath, readFileSync(filePath, 'utf8')
      .replaceAll("name: 'mockup'", `name: '${name}'`)
      .replaceAll('coar-theme--mockup', `coar-theme--${name}`));
  }
  return manifest;
}

/** The folder `mcp` was given, or undefined; throws for anything it does not understand. */
export function mcpProject(rest) {
  let project;
  for (let at = 0; at < rest.length; at++) {
    const [flag, inline] = rest[at].split(/=(.*)/s);
    if (flag !== '--project') throw new Error(`Unknown option "${rest[at]}".`);
    const value = inline ?? rest[++at];
    if (!value || value.startsWith('-')) throw new Error('--project needs a folder.');
    project = value;
  }
  return project;
}

/** Whether a folder lies inside a pnpm workspace: its install would then be the workspace's. */
export function workspaceAbove(target) {
  for (let folder = path.dirname(path.resolve(target)); ; folder = path.dirname(folder)) {
    if (existsSync(path.join(folder, 'pnpm-workspace.yaml'))) return folder;
    if (folder === path.dirname(folder)) return null;
  }
}

/** What `tool` was given: the folder, the name of the tool and its arguments. Throws for what it does not understand. */
export function toolCall(rest) {
  const words = [...rest];
  let project;
  const at = words.findIndex((word) => word === '--project' || word.startsWith('--project='));
  if (at >= 0) {
    const inline = words[at].split(/=(.*)/s)[1];
    project = inline ?? words[at + 1];
    if (!project || project.startsWith('-')) throw new Error('--project needs a folder.');
    words.splice(at, inline === undefined ? 2 : 1);
  }
  const [tool, json, ...more] = words;
  if (more.length || tool?.startsWith('-')) throw new Error(`Unknown option "${more[0] ?? tool}".`);
  let args = {};
  if (json !== undefined) {
    try {
      args = JSON.parse(json);
    } catch {
      throw new Error('The arguments must be JSON, for example \'{ "patch": { "preset": "saas" } }\'.');
    }
    if (typeof args !== 'object' || args === null || Array.isArray(args)) throw new Error('The arguments must be a JSON object.');
  }
  return { project, tool, args };
}

function built() {
  if (existsSync(path.join(packageDir, 'dist', 'mcp.js'))) return true;
  console.error(`${packageDir} is not built: run its build first (pnpm build in the repository).`);
  return false;
}

async function tool(rest) {
  let asked;
  try {
    asked = toolCall(rest);
  } catch (error) {
    console.error(`${error.message}\n\n${USAGE}`);
    return 1;
  }
  if (!built()) return 1;
  const { describeMockupTools, runMockupTool } = await import('../dist/mcp.js');
  if (!asked.tool) {
    for (const { name, description } of describeMockupTools()) console.log(`${name}\n  ${description}\n`);
    return 0;
  }
  try {
    console.log(JSON.stringify(await runMockupTool(asked), null, 2));
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

async function mcp(rest) {
  if (rest.includes('--help') || rest.includes('-h')) {
    console.log(USAGE);
    return 0;
  }
  let project;
  try {
    project = mcpProject(rest);
  } catch (error) {
    console.error(`${error.message}\n\n${USAGE}`);
    return 1;
  }
  const { version } = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
  if (!built()) return 1;
  // Standard output belongs to the protocol from here on: nothing else is printed there.
  const { runMockupMcp } = await import('../dist/mcp.js');
  await runMockupMcp({ project, version });
  // The client is gone; open connections to the dev server must not keep the process.
  process.exit(0);
}

async function main(argv) {
  const [command, ...rest] = argv;
  if (command === 'mcp') return mcp(rest);
  if (command === 'tool') return rest.includes('--help') || rest.includes('-h') ? (console.log(USAGE), 0) : tool(rest);
  const nameAt = rest.indexOf('--name');
  const named = nameAt >= 0 ? rest.splice(nameAt, 2)[1] : undefined;
  const [folder] = rest;
  if (command !== 'init' || !folder || folder.startsWith('-')) {
    console.log(USAGE);
    // Asking for the usage is fine; anything else that is not understood is a mistake.
    return command === undefined || command === '--help' || command === '-h' ? 0 : 1;
  }
  const target = path.resolve(folder);
  const { version } = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
  // A checkout of the repository keeps 0.0.1 (the version comes from the git tag): its
  // packages are not on npm under that number, so the mockup links to the checkout.
  const repository = version === '0.0.1' ? path.resolve(packageDir, '..', '..') : undefined;
  try {
    createMockup(target, { name: named ?? themeName(path.basename(target)), kit: repository ? { repository } : { version } });
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  console.log(`Created ${target}`);
  if (repository) console.log(`It links to the packages of ${repository}: build them first (pnpm build).`);
  const relative = path.relative(process.cwd(), target);
  // Inside a workspace a plain install is the workspace's, and the mockup gets no packages of its own.
  const workspace = workspaceAbove(target);
  if (workspace) console.log(`It lies inside the pnpm workspace of ${workspace}: install it on its own, with --ignore-workspace.`);
  console.log(`\n  cd ${relative && !relative.startsWith('..') ? relative : target}\n  pnpm install${workspace ? ' --ignore-workspace' : ''}\n  pnpm dev\n`);
  return 0;
}

// Run as a command, also through the link a package manager puts into node_modules/.bin.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
