const { getPostHogExpoConfig } = require('posthog-react-native/metro');
const { withNativewind } = require('nativewind/metro');

const projectRoot = __dirname;

const config = getPostHogExpoConfig(projectRoot);

// 1. i18next and react-i18next keep their instance in module scope, so the app
// and @tracearr/translations must land on the same copy. That package lists
// both as its own dependencies and metro resolves it from source (react-native
// export condition), so pnpm can hand it a second copy — initReactI18next then
// registers on one instance while useTranslation reads the other and every
// string renders as its raw key (NO_I18NEXT_INSTANCE). Neither package ships a
// react-native export condition, so pinning each specifier straight to the file
// node resolves from this app is safe. react is pinned for the same reason:
// two reacts in one bundle is an invalid-hook-call crash.
const SINGLETON_MODULES = ['i18next', 'react-i18next', 'react'];
const singletonFiles = new Map();
const pinSingleton = (specifier) => {
  try {
    singletonFiles.set(specifier, require.resolve(specifier, { paths: [projectRoot] }));
  } catch {
    // Subpath not published by this version — leave it to normal resolution.
  }
};
for (const name of SINGLETON_MODULES) {
  const { exports: pkgExports } = require(`${name}/package.json`);
  pinSingleton(name);
  for (const key of Object.keys(pkgExports ?? {})) {
    if (key.startsWith('./') && key !== './package.json') {
      pinSingleton(`${name}/${key.slice(2)}`);
    }
  }
}

// 2. Handle .js imports that should resolve to .ts files (NodeNext compatibility)
// TypeScript with moduleResolution: NodeNext requires .js extensions in imports
// even for .ts source files. Metro needs help resolving these correctly.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const pinned = singletonFiles.get(moduleName);
  if (pinned) {
    return { type: 'sourceFile', filePath: pinned };
  }

  // react-native-css must load as one build: its import and require conditions
  // point at separate copies, and var() colors read the copy with no variables.
  if (moduleName === 'react-native-css' || moduleName.startsWith('react-native-css/')) {
    return context.resolveRequest({ ...context, isESMImport: false }, moduleName, platform);
  }

  if (moduleName.startsWith('.') && moduleName.endsWith('.js')) {
    const tsModuleName = moduleName.replace(/\.js$/, '.ts');
    try {
      return context.resolveRequest(context, tsModuleName, platform);
    } catch {
      // Fall through to default resolution if .ts doesn't exist
    }
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativewind(config, { input: './global.css' });
