#!/usr/bin/env node
/**
 * Checks that the published type declarations of every package resolve under
 * `moduleResolution: "node16" / "nodenext"`, as apps with `"type": "module"` read them (#65).
 *
 * Imports every subpath of every package's `exports` that has `types`, from the built `dist/`, into a
 * probe compiled with `module` / `moduleResolution: "nodenext"` and `skipLibCheck: false`, and fails on any
 * error reported inside a package's `dist/`. Without that, re-exports there silently resolve to `any` (or
 * vanish) for those apps, and `skipLibCheck: true` hides why.
 *
 * Run after `pnpm build`: `pnpm check:dts`. `scripts/release/pack.mjs` runs it before packing, so CI fails a
 * pull request that breaks it. Works in `tmp/dts-check/` (ignored).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const work = join(root, 'tmp', 'dts-check');

const packages = readdirSync(join(root, 'packages'))
  .map((dir) => join(root, 'packages', dir))
  .filter((dir) => existsSync(join(dir, 'package.json')))
  .map((dir) => ({ dir, pkg: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) }))
  .filter(({ pkg }) => !pkg.private && pkg.exports);

const specifiers = [];
/** `types` of an export that the build does not write: that entry point has no types at all. */
const missing = [];
for (const { dir, pkg } of packages) {
  for (const [subpath, target] of Object.entries(pkg.exports)) {
    if (typeof target !== 'object' || !target.types) continue;
    if (!existsSync(join(dir, 'dist'))) {
      console.error(`check-dts: ${pkg.name} has no dist/; run pnpm build first`);
      process.exit(2);
    }
    if (!existsSync(join(dir, target.types))) {
      missing.push(`${pkg.name} ${subpath}: ${target.types} does not exist`);
      continue;
    }
    specifiers.push(subpath === '.' ? pkg.name : `${pkg.name}/${subpath.slice(2)}`);
  }
}

rmSync(work, { recursive: true, force: true });
mkdirSync(join(work, 'node_modules', '@cocoar'), { recursive: true });
for (const { dir, pkg } of packages) {
  symlinkSync(dir, join(work, 'node_modules', ...pkg.name.split('/')), 'dir');
}
writeFileSync(join(work, 'package.json'), JSON.stringify({ name: 'dts-check', private: true, type: 'module' }));
writeFileSync(
  join(work, 'probe.mts'),
  specifiers.map((s, i) => `import * as m${i} from '${s}';\nexport { m${i} };`).join('\n') + '\n',
);
writeFileSync(
  join(work, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      module: 'nodenext',
      moduleResolution: 'nodenext',
      target: 'es2022',
      strict: true,
      noEmit: true,
      skipLibCheck: false,
      types: [],
    },
    files: ['probe.mts'],
  }),
);

let output = '';
try {
  execFileSync(join(root, 'node_modules', '.bin', 'tsc'), ['-p', work], { cwd: work, encoding: 'utf8' });
} catch (error) {
  output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
}

// Only what a package of this repository ships counts; errors inside other libraries are theirs.
const ours = output
  .split('\n')
  .filter((line) => /error TS\d+/.test(line))
  .filter((line) => /(^|\/)packages\/[^/]+\/dist\//.test(line) || /node_modules\/@cocoar\//.test(line))
  .map((line) => line.replace(`${root}/`, ''));

if (missing.length > 0) {
  console.error(missing.join('\n'));
  console.error(`\ncheck-dts: ${missing.length} entry point(s) point at declarations the build does not write\n`);
}
if (ours.length > 0) {
  const byPackage = new Map();
  for (const line of ours) {
    const name = /packages\/([^/]+)\//.exec(line)?.[1] ?? /@cocoar\/([^/]+)\//.exec(line)?.[1] ?? '?';
    byPackage.set(name, (byPackage.get(name) ?? 0) + 1);
  }
  console.error(ours.slice(0, 40).join('\n'));
  if (ours.length > 40) console.error(`… ${ours.length - 40} more`);
  console.error(
    `\ncheck-dts: ${ours.length} error(s) in published declarations under nodenext: ` +
      [...byPackage].map(([name, n]) => `${name} ${n}`).join(', '),
  );
  process.exit(1);
}
if (missing.length > 0) process.exit(1);
console.log(`check-dts: ${specifiers.length} entry points of ${packages.length} packages resolve under nodenext`);
console.log(`  (probe in ${relative(root, work)})`);
