import { cancel, confirm, isCancel, select, text, type CANCEL_SYMBOL } from '@clack/prompts';

const packageManagers = ['pnpm', 'bun', 'npm'] as const;
export type PackageManager = (typeof packageManagers)[number];

type Input = Readonly<{
  name?: string;
  packageManager?: string;
  tailwind?: boolean;
  uiSdk?: boolean;
  git?: boolean;
  install: boolean;
  interactive: boolean;
}>;

export type ProjectOptions = Readonly<{
  name: string;
  packageManager: PackageManager;
  tailwind: boolean;
  uiSdk: boolean;
  git: boolean;
  install: boolean;
}>;

function validateName(name: string): string | undefined {
  if (name.length > 214 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
    return 'Use a project name with lowercase letters, numbers, and single hyphens, such as my-app.';
  }
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(name)) {
    return 'Choose a project name that is valid on Windows.';
  }
}

function cancelled(promptResult: unknown): promptResult is typeof CANCEL_SYMBOL {
  if (!isCancel(promptResult)) return false;
  cancel('Project creation cancelled.');
  process.exitCode = 130;
  return true;
}

export async function resolveOptions(input: Input): Promise<ProjectOptions | undefined> {
  let packageManager = packageManagers.find((manager) => manager === input.packageManager);
  if (input.packageManager !== undefined && packageManager === undefined) {
    throw new Error('Choose pnpm, bun, or npm for --package-manager.');
  }

  let name = input.name;
  if (name === undefined) {
    if (!input.interactive) {
      throw new Error('Pass a project name, for example: build-web-app my-app.');
    }
    const answer = await text({
      message: 'Project name',
      placeholder: 'my-app',
      validate: (value) => validateName(value ?? ''),
    });
    if (cancelled(answer)) return;
    name = answer;
  }
  const nameError = validateName(name);
  if (nameError) throw new Error(nameError);

  if (packageManager === undefined && input.interactive) {
    const answer = await select<PackageManager>({
      message: 'Package manager',
      options: packageManagers.map((manager) => ({ value: manager, label: manager })),
      initialValue: 'pnpm',
    });
    if (cancelled(answer)) return;
    packageManager = answer;
  }

  let tailwind = input.tailwind;
  if (tailwind === undefined && input.interactive) {
    const answer = await confirm({
      message: 'Use Tailwind CSS for styling?',
      initialValue: true,
    });
    if (cancelled(answer)) return;
    tailwind = answer;
  }

  let uiSdk = input.uiSdk;
  if (uiSdk === undefined && input.interactive) {
    const answer = await confirm({
      message: 'Install and set up UI SDK for Solid?',
      initialValue: true,
    });
    if (cancelled(answer)) return;
    uiSdk = answer;
  }

  let git = input.git;
  if (git === undefined && input.interactive) {
    const answer = await confirm({
      message: 'Initialise a git repository?',
      initialValue: true,
    });
    if (cancelled(answer)) return;
    git = answer;
  }

  return {
    name,
    packageManager: packageManager ?? 'pnpm',
    tailwind: tailwind ?? true,
    uiSdk: uiSdk ?? true,
    git: git ?? true,
    install: input.install,
  };
}
