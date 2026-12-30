import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { OVERRIDES } from '../../vite/frontend';

const ROOT = resolve(import.meta.dirname, '../..');
const exportsOf = (path: string): string[] => {
    const code = readFileSync(path, 'utf8');
    return [
        ...[...code.matchAll(/^export (?:const|function|class|async function) (\w+)/gm)].map(([, name]) => name!),
        ...(/^export default/m.test(code) ? ['default'] : []),
    ].sort();
};

// The type check sees the modules of the web app, not those that take their place.
test.each(Object.entries(OVERRIDES))('what takes the place of %s exports the same', (web, own) => {
    const theirs = exportsOf(resolve(ROOT, '../wisemapping-frontend/packages', web));
    expect(theirs.length).toBeGreaterThan(0);
    expect(exportsOf(resolve(ROOT, own))).toEqual(theirs);
});

// Without it, or after a module that keeps `fetch`, nothing gets to the API, and only in the app itself.
test('the bridge to the system is the first thing that the app loads', () => {
    const [first] = readFileSync(resolve(ROOT, 'src/main.tsx'), 'utf8').match(/^import .*$/m) ?? [];
    expect(first).toBe("import './platform/install';");
});
