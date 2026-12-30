import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createIntl } from 'react-intl';
import { Locales } from '@webapp/classes/app-i18n';
import webEnglish from '@webapp/compiled-lang/en.json';
import { describe, expect, test } from 'vitest';

const SOURCES = resolve(import.meta.dirname, '../../src');
const read = (code: string): Record<string, string> =>
    JSON.parse(readFileSync(`${SOURCES}/i18n/${code}.json`, 'utf8')) as Record<string, string>;
const english = read('en');
const VALUES = { count: 3, name: 'N@1', title: 'T@1', error: 'E@1', version: 'V@1' };
const valuesIn = (text: string): string[] =>
    Object.values(VALUES)
        .map(String)
        .filter((value) => text.includes(value));

describe.each(Object.values(Locales).map(({ code }) => code))('the texts in %s', (code) => {
    const texts = read(code);

    test('are the same ones', () => expect(Object.keys(texts).sort()).toEqual(Object.keys(english).sort()));

    test('are well formed, with the same values', () => {
        const intl = createIntl({
            locale: code,
            messages: texts,
            onError: (error) => {
                throw error;
            },
        });
        const reference = createIntl({ locale: 'en', messages: english });
        for (const id of Object.keys(texts)) {
            const values = valuesIn(intl.formatMessage({ id }, VALUES));
            expect(values, id).toEqual(valuesIn(reference.formatMessage({ id }, VALUES)));
        }
    });
});

// As the web app does.
test.each([
    ['de', /\b(Sie|Ihnen|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihres)\b/],
    ['es', /\b(usted|ustedes|Ingrese|Introduzca|Seleccione|Haga|Inicie|Cree|Importe|Guarde|Espere|Vuelva|Elija)\b/i],
])('%s addresses the user informally', (code, formal) =>
    expect(Object.values(read(code)).filter((text) => formal.test(text))).toEqual([]),
);

test('every text that the app shows exists, here or in the web app', () => {
    const sources = readdirSync(SOURCES, { recursive: true, encoding: 'utf8' })
        .filter((name) => /\.tsx?$/.test(name))
        .map((name) => readFileSync(`${SOURCES}/${name}`, 'utf8'))
        .join('\n');
    const used = new Set(
        [
            ...sources.matchAll(
                /'((?:app|action|common|maps|map|login|language|theme|create|import)\.[a-z][\w.-]*)'|id="([\w.-]+\.[\w.-]+)"/g,
            ),
        ].map(([, quoted, attribute]) => quoted ?? attribute!),
    );
    expect(used.size).toBeGreaterThan(60);
    expect([...used].filter((id) => !(id in english) && !(id in webEnglish))).toEqual([]);
    // Two are put together from the name of the dialog.
    const composed = ['app.move-to-folder', 'app.save-on-device'];
    expect(Object.keys(english).filter((id) => !used.has(id) && !composed.includes(id))).toEqual([]);
});
