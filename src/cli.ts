#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { resolveOptions } from './options.js';
import { checkPackageManager, installDependencies, writeProject } from './project.js';

const help = `Usage: build-web-app [project-name] [options]

Create a full-stack Solid 2 app with optional Tailwind CSS and UI SDK.

Options:
  -m, --package-manager <pnpm|bun|npm>  Package manager (default: pnpm)
      --tailwind, --no-tailwind        Enable or skip Tailwind CSS (default: enabled)
      --ui-sdk, --no-ui-sdk            Enable or skip UI SDK (default: enabled)
      --git, --no-git                  Initialise a git repository (default: enabled)
      --no-install                     Create files without installing dependencies
  -h, --help                           Show this help
  -v, --version                        Show the CLI version`;

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    allowNegative: true,
    options: {
      'package-manager': { type: 'string', short: 'm' },
      tailwind: { type: 'boolean' },
      'ui-sdk': { type: 'boolean' },
      git: { type: 'boolean' },
      install: { type: 'boolean', default: true },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.help) {
    console.log(help);
    return;
  }
  if (values.version) {
    const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    console.log(manifest.version);
    return;
  }
  if (positionals.length > 1) throw new Error('Pass one project name. See --help.');

  const options = await resolveOptions({
    name: positionals[0],
    packageManager: values['package-manager'],
    tailwind: values.tailwind,
    uiSdk: values['ui-sdk'],
    git: values.git,
    install: values.install,
    interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
  });
  if (!options) return;

  const { name, packageManager, install } = options;
  if (install) checkPackageManager(packageManager);
  const destination = await writeProject(options);
  console.log(`Created ${name}.`);

  if (install) {
    console.log(`Installing dependencies with ${packageManager}…`);
    try {
      await installDependencies(packageManager, destination);
    } catch (error) {
      console.error(`\nThe project is ready to retry:\n  cd ${name}\n  ${packageManager} install`);
      throw error;
    }
  }

  console.log(`\n  cd ${name}`);
  if (!install) console.log(`  ${packageManager} install`);
  console.log(`  ${packageManager} run dev`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
