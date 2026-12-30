import AppConfig from '@webapp/classes/app-config';
import AppI18n from '@webapp/classes/app-i18n';
import { ClientContext } from '@webapp/classes/provider/client-context';
import { useFetchAccount } from '@webapp/classes/middleware';
import { useEffect, useEffectEvent, type ReactNode } from 'react';
import { IntlProvider, useIntl } from 'react-intl';
import { Outlet } from 'react-router';
import ConsentBanner from '../analytics/ConsentBanner';
import { useGuest } from '../auth/guest';
import { listenToSignInLinks } from '../auth/links';
import { useAppMessages } from '../i18n';
import { LocalClient } from '../persistence/LocalClient';
import { installClosing } from '../platform/closing';
import { installDownloads } from '../platform/downloads';
import { platformKind } from '../platform/env';
import { listenToMenu } from '../platform/menu';
import { tell, Toasts } from '../toast';
import UpdateMessage from '../updates/UpdateMessage';

const localClient = new LocalClient();

/** What the app takes over from the WebView, that has something to tell to the user. */
let installed = false;

const SystemEvents = () => {
    const intl = useIntl();
    // In the language of the moment, not in the one the app started with.
    const text = useEffectEvent((id: string) => intl.formatMessage({ id }));

    useEffect(() => {
        const kind = platformKind();
        if (kind === 'web' || installed) return;
        installed = true;
        installDownloads((error) => {
            console.error('The file could not be saved', error);
            tell('error', text('app.download-failed'));
        });
        listenToSignInLinks(() => tell('error', text('app.browser-failed')));
        if (kind === 'desktop') {
            installClosing(() => text('app.leave-question'));
            listenToMenu(() => text('app.leave-question'));
        }
    }, []);
    return null;
};

const Texts = ({ children }: { children: ReactNode }) => {
    const account = useFetchAccount();
    const { locale, messages } = useAppMessages(AppI18n.getUserLocale(account?.locale).code);

    useEffect(() => {
        document.documentElement.lang = locale;
    }, [locale]);

    return (
        <IntlProvider locale={locale} defaultLocale="en" messages={messages}>
            {children}
        </IntlProvider>
    );
};

/** Around every page: the client of the session, the texts, and what the system asks for. */
const AppLayout = ({ children = <Outlet /> }: { children?: ReactNode }) => (
    // Without an account there is nothing to ask to the API.
    <ClientContext value={useGuest() ? localClient : AppConfig.getClient()}>
        <Texts>
            <SystemEvents />
            {children}
            <ConsentBanner />
            <UpdateMessage />
            <Toasts />
        </Texts>
    </ClientContext>
);

export default AppLayout;
