import { randomBytes } from 'node:crypto';
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'cross-spawn';
import type { PackageManager, ProjectOptions } from './options.js';

const template = fileURLToPath(new URL('../templates/solid-fullstack/', import.meta.url));

const tailwindVersion = '^4.3.5';
const tailwindImport = "@import 'tailwindcss';";
const tailwindStyles = `${tailwindImport}

@layer base {
  button,
  input,
  select {
    border: 1px solid #94a3b8;
    border-radius: 0.25rem;
  }

  button,
  select {
    padding: 0.25rem 0.5rem;
  }
}

`;

const uiSdkVersion = '0.1.0-beta.25';
const uiSdkReadme = `## UI SDK

UI SDK's default styles are loaded by \`src/App.css\`.
Import components from their individual entries, such as \`@ui-sdk/solid/button\`.
Start with the [Solid component guide](https://ui-sdk.dev/docs/solid/first-component)
or the docs installed at \`node_modules/@ui-sdk/solid/docs/llms.txt\`.

`;

async function updateTextFile(path: string, update: (content: string) => string): Promise<void> {
  await writeFile(path, update(await readFile(path, 'utf8')));
}

async function addTailwindStyles(destination: string): Promise<void> {
  await updateTextFile(join(destination, 'vite.config.ts'), (config) =>
    `import tailwindcss from '@tailwindcss/vite';\n` +
    config.replace('    fileRoutes({ httpMethods: true, types: true }),', '$&\n    tailwindcss(),'),
  );
  await updateTextFile(join(destination, 'src', 'App.css'), (css) => tailwindStyles + css);
  await updateTextFile(join(destination, 'src', 'routes', 'index.tsx'), (route) =>
    route.replace('<h1>Hello Solid!</h1>', '<h1 class="mt-4 text-4xl font-bold tracking-tight">Hello Solid!</h1>'),
  );
}

async function configureUiSdk(destination: string, tailwind: boolean): Promise<void> {
  await updateTextFile(join(destination, 'vite.config.ts'), (config) =>
    config.replace(
      'export default defineConfig({',
      "$&\n  optimizeDeps: { exclude: ['@ui-sdk/core'] },",
    ),
  );
  await updateTextFile(join(destination, 'src', 'App.css'), (css) => {
    const coreStyles = "@import '@ui-sdk/core/web.css'";
    const styles = tailwind
      ? css.replace(tailwindImport, `${tailwindImport}\n${coreStyles} layer(components);`)
      : `${coreStyles};\n\n${css}`;
    return `@layer ui-sdk;\n\n${styles}`;
  });
}

export function checkPackageManager(packageManager: PackageManager): void {
  const result = spawnSync(packageManager, ['--version'], { stdio: 'ignore' });
  if (result.error || result.status !== 0) {
    throw new Error(`Could not run ${packageManager}. Install it first or pass --no-install.`);
  }
}

export async function writeProject({ name, packageManager, tailwind, uiSdk, git }: ProjectOptions): Promise<string> {
  const destination = resolve(name);
  try {
    await mkdir(destination);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
      throw new Error(`${name} already exists. Choose a new project name.`);
    }
    throw error;
  }

  try {
    await cp(template, destination, { recursive: true });
    // npm's packer treats .gitignore specially. Restore the output filename here.
    await rename(join(destination, 'gitignore'), join(destination, '.gitignore'));
    if (packageManager !== 'pnpm') {
      await rm(join(destination, 'pnpm-workspace.yaml'));
    }

    const manifestPath = join(destination, 'package.json');
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    manifest.name = name;
    if (tailwind) {
      manifest.devDependencies['@tailwindcss/vite'] = tailwindVersion;
      manifest.devDependencies.tailwindcss = tailwindVersion;
      await addTailwindStyles(destination);
    }
    if (uiSdk) {
      manifest.dependencies['@ui-sdk/core'] = uiSdkVersion;
      manifest.dependencies['@ui-sdk/solid'] = uiSdkVersion;
      await configureUiSdk(destination, tailwind);
    }
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

    await updateTextFile(join(destination, 'README.md'), (readme) => {
      const commands = readme.replaceAll('__PACKAGE_MANAGER__', packageManager);
      return uiSdk ? commands.replace('## Available Scripts', `${uiSdkReadme}## Available Scripts`) : commands;
    });

    const secret = randomBytes(32).toString('base64');
    await writeFile(join(destination, '.env'), `SESSION_SECRET=${secret}\n`, {
      flag: 'wx',
      mode: 0o600,
    });

    if (git) {
      const result = spawnSync('git', ['init', '--quiet'], { cwd: destination, stdio: 'ignore' });
      if (result.error || result.status !== 0) {
        console.warn('Could not initialise a git repository. Run `git init` in the project when ready.');
      }
    }
  } catch (error) {
    await rm(destination, { recursive: true, force: true });
    throw error;
  }
  return destination;
}

export async function installDependencies(packageManager: PackageManager, cwd: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(packageManager, ['install'], { cwd, stdio: 'inherit' });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${packageManager} install exited with ${signal ?? `status ${code}`}.`));
    });
  });
}
