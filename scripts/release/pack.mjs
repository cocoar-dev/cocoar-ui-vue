// Packs every publishable package into one folder and writes manifest.json next to the tarballs.
//
//   node scripts/release/pack.mjs [--out artifacts]
//
// Runs after stamp.mjs. `pnpm pack` runs the prepack scripts (packages/ui copies the Agent Skill) and
// resolves workspace: ranges; publish.mjs then publishes exactly these tarballs, with no lifecycle
// scripts, so what was packed and checked is what reaches the registry.
//
// First it checks that the built type declarations resolve under moduleResolution node16 / nodenext
// (scripts/check-dts.mjs, #65): nothing is packed whose types an app with "type": "module" cannot read.

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, fail, parseArgs, publishablePackages, run, tryRun } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const out = path.resolve(ROOT, args.out || 'artifacts');
fs.mkdirSync(out, { recursive: true });

if (tryRun('node', [path.join(ROOT, 'scripts', 'check-dts.mjs')], { stdio: 'inherit' }).status !== 0) {
  fail('the type declarations do not resolve under moduleResolution nodenext (scripts/check-dts.mjs)');
}

const manifest = [];
for (const pkg of publishablePackages()) {
  const { name, version, gitHead } = pkg.json;
  const file = `${name.replace(/^@/, '').replace('/', '-')}-${version}.tgz`;
  run('pnpm', ['pack', '--pack-destination', out], { cwd: pkg.dir });
  if (!fs.existsSync(path.join(out, file))) fail(`pnpm pack did not write ${file} for ${name}`);
  manifest.push({ name, version, gitHead, file });
  console.log(`packed ${name}@${version} → ${file}`);
}
fs.writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${manifest.length} packages in ${path.relative(ROOT, out) || out}`);
