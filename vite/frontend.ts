import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { normalizePath, type Plugin } from 'vite';

/**
 * This app is built from the sources of wisemapping-frontend, checked out next to this repository:
 * the editor, and the parts of the web app that work with the maps of the cloud.
 */
// With the `/` of the ids of Vite, on Windows too: they are compared with them.
const path = (...parts: string[]): string => normalizePath(resolve(...parts));
const ROOT = path(import.meta.dirname, '..');
const FRONTEND = path(ROOT, '../wisemapping-frontend/packages');

/**
 * What of the web app is not the same here: each of its modules, and the one that takes its place.
 * The last ones have to export the same (`test/unit/overrides.test.ts` and the type check see to it).
 */
export const OVERRIDES: Record<string, string> = {
    // A WebView has no cookies for the address of the app.
    'webapp/src/classes/jwt-token-config/index.ts': 'src/overrides/jwt-token-config.ts',
    // Only what the user agreed to, and never the address of a map.
    'webapp/src/utils/analytics.ts': 'src/overrides/web-analytics.ts',
    'editor/src/utils/analytics.ts': 'src/overrides/editor-analytics.ts',
    // The maps of this device are not in the API.
    'webapp/src/components/editor-page/PersistenceManagerUtils.ts': 'src/overrides/fetch-mindmap.ts',
    // The address of the app is not one that other people can open.
    'mindplot/src/components/model/mapLink.ts': 'src/overrides/map-link.ts',
};

/** One copy of each, although both repositories have them: they keep state, or a React context. */
const SHARED = [
    'react',
    'react-dom',
    'react-intl',
    'react-router',
    '@tanstack/react-query',
    '@mui/material',
    '@mui/icons-material',
    '@mui/system',
    '@emotion/react',
    '@emotion/styled',
    'axios',
];

const overrides = (): Plugin => {
    const byPath = new Map(
        Object.entries(OVERRIDES).map(([web, own]) => [path(FRONTEND, web), path(ROOT, own)]),
    );
    const used = new Set<string>();
    return {
        name: 'wisemapping-overrides',
        enforce: 'pre',
        buildStart() {
            used.clear();
            // The web app moved it: this app would go on with the one it can not use.
            const missing = [...byPath.keys()].filter((module) => !existsSync(module));
            if (missing.length > 0) {
                this.error(`Not in wisemapping-frontend any more, review vite/frontend.ts: ${missing.join(', ')}`);
            }
        },
        async resolveId(source, importer, options) {
            // An alias (`@webapp/...`) gets here as the whole path that it stands for.
            const mayBeOfTheWeb = /^(\.|@wisemapping\/|@webapp\/)/.test(source) || path(source).startsWith(`${FRONTEND}/`);
            if (!importer || !mayBeOfTheWeb) return null;
            const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
            const own = resolved && byPath.get(normalizePath(resolved.id.replace(/\?.*$/, '')));
            if (own) used.add(own);
            // The one that takes its place may build on it.
            return own && own !== normalizePath(importer.replace(/\?.*$/, '')) ? own : null;
        },
        // The app would build all the same, with the module that it can not use.
        generateBundle() {
            const unused = [...byPath.values()].filter((own) => !used.has(own));
            if (unused.length > 0) this.error(`They take the place of nothing: ${unused.join(', ')}`);
        },
    };
};

const wxml = (): Plugin => ({
    name: 'wisemapping-wxml',
    transform: (code, id) =>
        id.endsWith('.wxml') ? { code: `export default ${JSON.stringify(code)};`, map: null } : null,
});

const resolution = (): Plugin => ({
    name: 'wisemapping-resolution',
    config: () => ({
        resolve: {
            alias: [
                { find: /^@webapp\/(.+)/, replacement: `${FRONTEND}/webapp/src/$1` },
                ...['editor', 'mindplot', 'web2d'].flatMap((name) => [
                    { find: new RegExp(`^@wisemapping/${name}/src/(.+)`), replacement: `${FRONTEND}/${name}/src/$1` },
                    { find: new RegExp(`^@wisemapping/${name}/(.+)`), replacement: `${FRONTEND}/${name}/src/$1` },
                    { find: new RegExp(`^@wisemapping/${name}$`), replacement: `${FRONTEND}/${name}/src/index.ts` },
                ]),
            ],
            dedupe: SHARED,
        },
    }),
});

export const fromFrontend = (): Plugin[] => [resolution(), overrides(), wxml()];
