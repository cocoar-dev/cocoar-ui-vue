import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error The command is plain JavaScript without declarations.
import { createMockup, themeName } from '../bin/cli.mjs';

let dir: string;
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'cocoar-mockup-init-')); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('cocoar-mockup init', () => {
  it('creates a project of its own from the template', () => {
    const target = path.join(dir, 'acme');
    createMockup(target, { name: 'acme', kit: { version: '4.1.0' } });
    const manifest = JSON.parse(readFileSync(path.join(target, 'package.json'), 'utf8'));
    expect(manifest).toMatchObject({
      name: 'acme-mockup', private: true,
      dependencies: { '@cocoar/vue-mockup-kit': '^4.1.0', '@cocoar/vue-ui': '^4.1.0' },
    });
    expect(JSON.stringify(manifest)).not.toContain('workspace:');
    expect(readFileSync(path.join(target, 'vite.config.ts'), 'utf8')).toContain("cocoarMockup({ name: 'acme' })");
    expect(readFileSync(path.join(target, 'README.md'), 'utf8')).toContain('coar-theme--acme.css');
    expect(readFileSync(path.join(target, '.gitignore'), 'utf8')).toContain('.cocoar-mockup');
    expect(existsSync(path.join(target, 'gitignore'))).toBe(false);
    expect(existsSync(path.join(target, 'src/screens/Overview.vue'))).toBe(true);
    expect(existsSync(path.join(target, 'node_modules'))).toBe(false);
  });

  it('links to a checkout of the repository, whose packages are not on npm', () => {
    const target = path.join(dir, 'acme');
    const manifest = createMockup(target, { name: 'acme', kit: { repository: '/repo' } });
    expect(manifest.dependencies).toMatchObject({
      '@cocoar/vue-mockup-kit': `link:${path.join('/repo', 'packages', 'mockup-kit')}`,
      '@cocoar/vue-ui': `link:${path.join('/repo', 'packages', 'ui')}`,
    });
  });

  it('leaves a folder with files alone, and refuses a name that is no theme name', () => {
    writeFileSync(path.join(dir, 'notes.txt'), 'mine');
    expect(() => createMockup(dir, { name: 'acme', kit: { version: '4.1.0' } })).toThrow(/not empty/);
    expect(() => createMockup(path.join(dir, 'x'), { name: 'My App', kit: { version: '4.1.0' } })).toThrow(/theme name/);
    expect(readFileSync(path.join(dir, 'notes.txt'), 'utf8')).toBe('mine');
  });

  it('does not name a folder that says mockup already twice', () => {
    expect(createMockup(path.join(dir, 'a'), { name: 'acme-mockup', kit: { version: '4.1.0' } }).name).toBe('acme-mockup');
  });

  it('makes a theme name of a folder name', () => {
    expect(themeName('My App')).toBe('my-app');
    expect(themeName('acme_2')).toBe('acme-2');
    expect(themeName('---')).toBe('mockup');
  });
});
