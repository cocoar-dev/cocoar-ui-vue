import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error The command is plain JavaScript without declarations.
import { createMockup, mcpProject, themeName, toolCall, workspaceAbove } from '../bin/cli.mjs';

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
    expect(JSON.parse(readFileSync(path.join(target, '.mcp.json'), 'utf8')).mcpServers['cocoar-mockup'].args).toEqual(['exec', 'cocoar-mockup', 'mcp']);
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

  it('runs through the link a package manager makes of it', () => {
    const link = path.join(dir, 'cocoar-mockup');
    symlinkSync(path.resolve(import.meta.dirname, '../bin/cli.mjs'), link);
    expect(execFileSync(process.execPath, [link, '--help'], { encoding: 'utf8' })).toContain('Usage: cocoar-mockup init');
  });

  it('reads the folder of the mcp command and refuses what it does not understand', () => {
    expect(mcpProject([])).toBeUndefined();
    expect(mcpProject(['--project', 'acme'])).toBe('acme');
    expect(mcpProject(['--project=../acme'])).toBe('../acme');
    expect(() => mcpProject(['--project'])).toThrow(/needs a folder/);
    expect(() => mcpProject(['--project', '--verbose'])).toThrow(/needs a folder/);
    expect(() => mcpProject(['--port', '1'])).toThrow(/Unknown option "--port"/);
    const cli = path.resolve(import.meta.dirname, '../bin/cli.mjs');
    expect(execFileSync(process.execPath, [cli, 'mcp', '--help'], { encoding: 'utf8' })).toContain('cocoar-mockup mcp [--project <folder>]');
  });

  it('makes a theme name of a folder name', () => {
    expect(themeName('My App')).toBe('my-app');
    expect(themeName('acme_2')).toBe('acme-2');
    expect(themeName('---')).toBe('mockup');
  });
});

describe('cocoar-mockup tool', () => {
  it('reads the tool, its arguments and the folder in any order', () => {
    expect(toolCall([])).toEqual({ project: undefined, tool: undefined, args: {} });
    expect(toolCall(['get_theme', '--project', 'shop'])).toEqual({ project: 'shop', tool: 'get_theme', args: {} });
    expect(toolCall(['--project=shop', 'set_theme', '{ "patch": { "preset": "saas" } }']))
      .toEqual({ project: 'shop', tool: 'set_theme', args: { patch: { preset: 'saas' } } });
  });

  it('says what it does not understand', () => {
    expect(() => toolCall(['set_theme', '{ preset }'])).toThrow(/must be JSON/);
    expect(() => toolCall(['set_theme', '[1]'])).toThrow(/JSON object/);
    expect(() => toolCall(['set_theme', '{}', 'more'])).toThrow(/Unknown option "more"/);
    expect(() => toolCall(['get_theme', '--project'])).toThrow(/needs a folder/);
  });
});

describe('a mockup inside a pnpm workspace', () => {
  it('is told from one on its own', () => {
    expect(workspaceAbove(path.join(dir, 'acme'))).toBeNull();
    writeFileSync(path.join(dir, 'pnpm-workspace.yaml'), 'packages: []\n');
    expect(workspaceAbove(path.join(dir, 'tmp', 'acme'))).toBe(dir);
  });
});
