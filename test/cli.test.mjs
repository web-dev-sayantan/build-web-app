import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));

async function testDirectory(context) {
  const directory = await mkdtemp(join(tmpdir(), 'build-web-app-test-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

function runCli(cwd, args, env = process.env) {
  return spawnSync(process.execPath, [cli, ...args], { cwd, env, encoding: 'utf8' });
}

test('scaffolds with the chosen manager and gives each project a fresh secret', async (context) => {
  const cwd = await testDirectory(context);
  const secrets = new Set();

  for (const manager of ['pnpm', 'bun', 'npm']) {
    const name = `app-${manager}`;
    const args = manager === 'pnpm' ? [] : ['--package-manager', manager];
    const result = runCli(cwd, [name, '--no-install', ...args]);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.includes(`${manager} install\n  ${manager} run dev`));

    const app = join(cwd, name);
    const files = await readdir(app);
    assert.ok(files.includes('.env.example'));
    assert.equal(files.includes('pnpm-workspace.yaml'), manager === 'pnpm');
    assert.ok(!files.some((file) => ['node_modules', 'pnpm-lock.yaml', 'package-lock.json', 'bun.lock'].includes(file)));

    const manifest = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'));
    assert.equal(manifest.name, name);
    assert.equal(manifest.private, true);
    assert.match(await readFile(join(app, '.gitignore'), 'utf8'), /^\.env$/m);
    assert.ok((await readFile(join(app, 'README.md'), 'utf8')).includes(`${manager} run dev`));

    const env = await readFile(join(app, '.env'), 'utf8');
    assert.match(env, /^SESSION_SECRET=[A-Za-z0-9+/]{43}=\n$/);
    secrets.add(env);
  }

  assert.equal(secrets.size, 3);
});

test('generates a matching stylesheet and Vite config for each Tailwind option', async (context) => {
  const cwd = await testDirectory(context);
  const cases = [
    ['default-styling', [], true],
    ['with-tailwind', ['--tailwind'], true],
    ['plain-css', ['--no-tailwind'], false],
  ];

  for (const [name, flags, enabled] of cases) {
    const result = runCli(cwd, [name, '--no-install', ...flags]);
    assert.equal(result.status, 0, result.stderr);

    const app = join(cwd, name);
    const manifest = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'));
    assert.equal('tailwindcss' in manifest.devDependencies, enabled);
    assert.equal('@tailwindcss/vite' in manifest.devDependencies, enabled);

    const config = await readFile(join(app, 'vite.config.ts'), 'utf8');
    assert.equal(config.includes('@tailwindcss/vite'), enabled);
    assert.equal(config.includes('tailwindcss()'), enabled);
    assert.ok(config.includes('ssr: true'));

    const css = await readFile(join(app, 'src', 'App.css'), 'utf8');
    const home = await readFile(join(app, 'src', 'routes', 'index.tsx'), 'utf8');
    assert.equal(css.includes("@import 'tailwindcss'"), enabled);
    assert.equal(home.includes('text-4xl'), enabled);
    assert.ok(css.includes('.site-nav'));
  }
});

test('adds UI SDK by default and handles both stylesheet choices', async (context) => {
  const cwd = await testDirectory(context);
  const cases = [
    ['sdk-default', [], true, true],
    ['sdk-disabled', ['--no-ui-sdk'], false, false],
    ['sdk-tailwind', ['--ui-sdk'], true, true],
    ['sdk-plain-css', ['--ui-sdk', '--no-tailwind'], true, false],
  ];

  for (const [name, flags, enabled, withTailwind] of cases) {
    const result = runCli(cwd, [name, '--no-install', ...flags]);
    assert.equal(result.status, 0, result.stderr);

    const app = join(cwd, name);
    const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'));
    assert.equal('@ui-sdk/core' in dependencies, enabled);
    assert.equal('@ui-sdk/solid' in dependencies, enabled);
    assert.equal(dependencies['@ui-sdk/core'], dependencies['@ui-sdk/solid']);

    const config = await readFile(join(app, 'vite.config.ts'), 'utf8');
    const css = await readFile(join(app, 'src', 'App.css'), 'utf8');
    const readme = await readFile(join(app, 'README.md'), 'utf8');
    assert.equal(config.includes("optimizeDeps: { exclude: ['@ui-sdk/core'] }"), enabled);
    assert.equal(css.includes('@ui-sdk/core/web.css'), enabled);
    assert.equal(readme.includes('## UI SDK'), enabled);

    if (withTailwind) {
      assert.match(css, /^@layer ui-sdk;\s+@import 'tailwindcss';\n@import '@ui-sdk\/core\/web.css' layer\(components\);/);
    } else if (enabled) {
      assert.match(css, /^@layer ui-sdk;\s+@import '@ui-sdk\/core\/web.css';/);
      assert.ok(!css.includes('tailwindcss'));
    }
  }
});

test('initialises a git repository unless opted out', async (context) => {
  const cwd = await testDirectory(context);

  const withGit = runCli(cwd, ['git-default', '--no-install']);
  assert.equal(withGit.status, 0, withGit.stderr);
  assert.ok((await readdir(join(cwd, 'git-default'))).includes('.git'));

  const withoutGit = runCli(cwd, ['git-off', '--no-install', '--no-git']);
  assert.equal(withoutGit.status, 0, withoutGit.stderr);
  assert.ok(!(await readdir(join(cwd, 'git-off'))).includes('.git'));
});

test('rejects invalid inputs and preserves an existing destination', async (context) => {
  const cwd = await testDirectory(context);
  const existing = join(cwd, 'my-app');
  await mkdir(existing);
  await writeFile(join(existing, 'keep.txt'), 'keep');

  const cases = [
    [[], /pass a project name/i],
    [['../outside'], /use a project name/i],
    [['new-app', '--package-manager', 'yarn'], /choose pnpm, bun, or npm/i],
    [['my-app'], /already exists/i],
  ];
  for (const [args, message] of cases) {
    const result = runCli(cwd, ['--no-install', ...args]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
  }

  assert.deepEqual(await readdir(cwd), ['my-app']);
  assert.equal(await readFile(join(existing, 'keep.txt'), 'utf8'), 'keep');
});

test('checks for the manager before writing and preserves the scaffold if install fails', async (context) => {
  const cwd = await testDirectory(context);
  const bin = join(cwd, 'bin');
  await mkdir(bin);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'path'));
  env.PATH = bin;

  const missing = runCli(cwd, ['missing-manager', '-m', 'npm'], env);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /could not run npm/i);
  assert.deepEqual(await readdir(cwd), ['bin']);

  const windows = process.platform === 'win32';
  const stub = windows
    ? '@echo off\r\nif "%1"=="--version" exit /b 0\r\nexit /b 42\r\n'
    : '#!/bin/sh\nif [ "$1" = "--version" ]; then exit 0; fi\nexit 42\n';
  await writeFile(join(bin, windows ? 'npm.cmd' : 'npm'), stub, { mode: 0o755 });

  const failed = runCli(cwd, ['failed-install', '-m', 'npm'], env);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /npm install exited with status 42/);
  assert.match(failed.stderr, /cd failed-install\n  npm install/);
  assert.ok((await readdir(join(cwd, 'failed-install'))).includes('package.json'));
});
