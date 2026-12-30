import { useEffect, useState } from 'react';
import AppI18n, { type LocaleCode } from '@webapp/classes/app-i18n';
import { useLocaleMessages, type LocaleMessages } from '@webapp/classes/app-i18n/messages';
import en from './en.json';

/** The texts that only this app has: the rest come from the web app, translated. */
type Own = Record<string, string>;

const LOADERS = import.meta.glob<{ default: Own }>(['./*.json', '!./en.json']);
const loaded = new Map<string, Own>([['en', en]]);

export const preloadOwnMessages = async (code: LocaleCode = AppI18n.getUserLocale().code): Promise<void> => {
    const load = LOADERS[`./${code}.json`];
    if (!loaded.has(code) && load) loaded.set(code, (await load()).default);
};

export type AppMessages = { locale: LocaleCode; messages: LocaleMessages['messages'] };

/** The locale and the messages to give to IntlProvider, those of the web app included. */
export const useAppMessages = (code: LocaleCode): AppMessages => {
    const { locale, messages } = useLocaleMessages(code);
    const [, setReady] = useState<string>();

    useEffect(() => {
        if (loaded.has(locale)) return;
        preloadOwnMessages(locale)
            .then(() => setReady(locale))
            .catch((error: unknown) => console.error(`The texts in ${locale} could not be loaded`, error));
    }, [locale]);

    // react-intl also takes a text that is not compiled.
    return { locale, messages: { ...messages, ...en, ...loaded.get(locale) } as unknown as LocaleMessages['messages'] };
};
