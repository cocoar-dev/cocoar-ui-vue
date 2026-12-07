#!/usr/bin/env node
// `cocoar-mockup init <folder>`: a new mockup from the template of this package.

import { cpSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const USAGE = `Usage: cocoar-mockup init <folder> [--name <theme>]

Creates a mockup in <folder> (it must be empty or not exist): a small Vite app with
@cocoar/vue-ui, the mockup shell and the live Theme Editor.

  --name <theme>   the name of the theme (lower-case letters, digits, hyphens).
                   Default: the name of the folder.`;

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
    filter: (source) => !/(^|[\\/])(node_modules|dist|\.cocoar-mockup|theme\.json|coar-theme--[a-z0-9-]+\.css)$/.test(source),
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

function main(argv) {
  const [command, ...rest] = argv;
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
  console.log(`\n  cd ${relative && !relative.startsWith('..') ? relative : target}\n  pnpm install\n  pnpm dev\n`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
