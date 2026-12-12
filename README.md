# Build Web App

Generate a full-stack Solid 2 app with TypeScript, Solid Router, server functions, optional Tailwind CSS v4, and optional UI SDK. The CLI runs on Node.js 24.15+ or Node.js 26. Choose pnpm, Bun, or npm for dependency installation. The generated app runs on Node.js.

## Test locally

Build the CLI from this checkout, then run it in a fresh test directory.

```sh
cd ~/Developer/clis/build-web-app
pnpm install --frozen-lockfile
pnpm build

cd "$(mktemp -d)"
node ~/Developer/clis/build-web-app/dist/cli.js
```

Enter `my-app` for the project name, then press Enter to accept **pnpm**, **Yes** for Tailwind, and **No** for UI SDK. Choose **Yes** at the UI SDK prompt to add its Solid components, default styles, and Vite configuration. UI SDK works with either styling choice. Wait for the dependency install to finish, then start the generated app.

```sh
cd my-app
pnpm run dev
```

Open the local URL printed by Vite. To try the plain CSS starter, run the CLI again with a different app name and choose **No** at the Tailwind prompt.

### Test with flags

```sh
cd "$(mktemp -d)"
node ~/Developer/clis/build-web-app/dist/cli.js plain-app --package-manager pnpm --no-tailwind --ui-sdk --no-install
```

`--no-install` generates the files and prints the install command. Use `--tailwind` to enable Tailwind or `--no-ui-sdk` to skip UI SDK explicitly. In a non-interactive terminal, pass a project name. The defaults are pnpm, Tailwind enabled, and UI SDK disabled.

## Test the packed CLI with npx or pnpx

From the checkout, pack the CLI into a temporary directory and launch the package from there.

```sh
cd ~/Developer/clis/build-web-app
package_dir="$(mktemp -d)"
package_file="$package_dir/$(npm pack --silent --pack-destination "$package_dir")"
cd "$package_dir"
npx --yes --package="$package_file" build-web-app
```

To test the same package with pnpm, run this in the same shell and pick a fresh app name.

```sh
pnpx "$package_file"
```

## Run by package name

Once `build-web-app` is published to npm, `npx build-web-app` and `pnpx build-web-app` will launch the same prompts. Use `npx --yes build-web-app` to skip npm’s initial package installation confirmation.

## Development

Run the automated CLI tests from the checkout.

```sh
cd ~/Developer/clis/build-web-app
pnpm test
```

The bundled app comes from the official [Solid 2 full-stack template](https://github.com/solidjs/templates/tree/331a9bd96a7b1103e3fe1e037c41551445793844/solid-v2/fullstack). The upstream package declares an MIT license. The CLI adds Tailwind CSS when selected and generates a local session secret.
