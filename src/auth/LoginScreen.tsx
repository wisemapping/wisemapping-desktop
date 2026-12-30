import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import { styled, useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import { useMutation } from '@tanstack/react-query';
import AppConfig from '@webapp/classes/app-config';
import type { ErrorInfo } from '@webapp/classes/client';
import FacebookButton from '@webapp/components/common/facebook-button';
import GoogleButton from '@webapp/components/common/google-button';
import OidcButton from '@webapp/components/common/oidc-button';
import Separator from '@webapp/components/common/separator';
import GlobalError from '@webapp/components/form/global-error';
import Input from '@webapp/components/form/input';
import SubmitButton from '@webapp/components/form/submit-button';
import FormContainer from '@webapp/components/layout/form-container';
import { TermsNotice } from '@webapp/components/layout/styled';
import { leaveTo, safeRedirectPath } from '@webapp/utils/redirect';
import { useCallback, useEffect, useState, type ChangeEvent, type ReactNode, type SyntheticEvent } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useSearchParams } from 'react-router';
import { track, trackPageView } from '../analytics/analytics';
import { USE_MOCK, WEB_URL } from '../platform/env';
import { openExternal } from '../platform/links';
import { tell } from '../toast';
import { startBrowserSignIn } from './browserSignIn';
import { guest } from './guest';
import { endSession, isSignedIn, signIn } from './session';
import { tokenStore } from './tokenStore';

const Header = styled('header')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing(2),
    padding: theme.spacing(1.25, 3.75),
    [theme.breakpoints.down('sm')]: { paddingInline: theme.spacing(2) },
}));

/** As wide as the button that sends it, which the web app fixes. */
const Column = styled('div')({ maxWidth: 304, marginInline: 'auto' });

const SiteLink = ({ page, children }: { page: string; children: ReactNode }) => (
    <Link href={`https://www.wisemapping.com/${page}`} target="_blank">
        {children}
    </Link>
);

/** The login of the web app, with what is different in an app: the browser, and no account. */
const LoginScreen = () => {
    const intl = useIntl();
    const theme = useTheme();
    const [searchParams] = useSearchParams();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isInBrowser, setIsInBrowser] = useState(false);
    // Stable, for each field to be rendered only when it changes (see Input).
    const onEmail = useCallback((event: ChangeEvent<HTMLInputElement>) => setEmail(event.target.value), []);
    const onPassword = useCallback((event: ChangeEvent<HTMLInputElement>) => setPassword(event.target.value), []);
    const target = safeRedirectPath(searchParams.get('redirect') ?? undefined);

    useEffect(() => {
        trackPageView('login');
        if (USE_MOCK) {
            endSession();
            return undefined;
        }
        if (isSignedIn()) {
            // Whoever comes with a session that the API does not take any more has to sign in again.
            AppConfig.getClient()
                .fetchAccountInfo()
                .then(
                    () => leaveTo(target),
                    (error: ErrorInfo) => (error.isAuth ? endSession() : leaveTo(target)),
                );
        }
        // Signed in from the browser, or in another window.
        return tokenStore.subscribe((token) => token && leaveTo(target));
    }, [target]);

    const login = useMutation<void, ErrorInfo>({
        mutationFn: () => signIn(email, password),
        onSuccess: () => leaveTo(target),
    });

    const submit = (event: SyntheticEvent): void => {
        event.preventDefault();
        login.mutate();
    };

    const goToBrowser = (from: 'signIn' | 'signUp'): void => {
        startBrowserSignIn(from).then(
            (url) => {
                setIsInBrowser(true);
                openExternal(url);
            },
            (error: unknown) => {
                console.error('The sign-in with the browser could not start', error);
                tell('error', intl.formatMessage({ id: 'app.browser-failed' }));
            },
        );
    };

    const continueAsGuest = (): void => {
        endSession();
        guest.set(true);
        track('guest_mode_entered');
        leaveTo('/c/maps/');
    };

    return (
        <Box sx={{ height: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            <Header>
                <img src={theme.logo} alt={intl.formatMessage({ id: 'common.logo' })} />
                {AppConfig.isRegistrationEnabled() && (
                    <>
                        <Typography variant="body2" sx={{ ml: 'auto', display: { xs: 'none', sm: 'block' } }}>
                            <FormattedMessage id="header.donthaveaccount" />
                        </Typography>
                        <Button variant="outlined" onClick={() => goToBrowser('signUp')}>
                            <FormattedMessage id="login.signup" />
                        </Button>
                    </>
                )}
            </Header>
            <Box component="main" sx={{ m: 'auto', width: '100%', pb: 4 }}>
                <FormContainer>
                    <Column>
                        <Typography variant="h4" component="h1">
                            <FormattedMessage id="login.title" />
                        </Typography>
                        <Typography sx={{ mb: 2 }}>
                            <FormattedMessage id="login.desc" />
                        </Typography>

                        {login.isError && (
                            <GlobalError
                                error={{ msg: login.error.msg ?? intl.formatMessage({ id: 'login.error' }) }}
                            />
                        )}
                        {AppConfig.isLocalLoginEnabled() && (
                            <>
                                <form onSubmit={submit}>
                                    <Input
                                        name="email"
                                        type="email"
                                        label={intl.formatMessage({ id: 'login.email' })}
                                        value={email}
                                        onChange={onEmail}
                                        autoComplete="username"
                                    />
                                    <Input
                                        name="password"
                                        type="password"
                                        label={intl.formatMessage({ id: 'login.password' })}
                                        value={password}
                                        onChange={onPassword}
                                        autoComplete="current-password"
                                    />
                                    <SubmitButton
                                        value={intl.formatMessage({ id: 'login.signin' })}
                                        isLoading={login.isPending}
                                    />
                                </form>
                                <Link
                                    href={`${WEB_URL}/c/forgot-password`}
                                    target="_blank"
                                    sx={{ display: 'block', my: 2 }}
                                >
                                    <FormattedMessage id="login.forgotpwd" />
                                </Link>
                            </>
                        )}

                        <Separator responsive={false} text={intl.formatMessage({ id: 'login.division' })} />
                        <Stack spacing={2}>
                            {AppConfig.isOidcOauth2Enabled() && (
                                <OidcButton
                                    text={intl.formatMessage(
                                        { id: 'login.oidc.button' },
                                        { provider: AppConfig.getOidcOauth2Label() },
                                    )}
                                    onClick={() => goToBrowser('signIn')}
                                />
                            )}
                            {AppConfig.isGoogleOauth2Enabled() && (
                                <GoogleButton
                                    text={intl.formatMessage({ id: 'login.google.button' })}
                                    onClick={() => goToBrowser('signIn')}
                                />
                            )}
                            {AppConfig.isFacebookOauth2Enabled() && (
                                <FacebookButton
                                    text={intl.formatMessage({ id: 'login.facebook.button' })}
                                    onClick={() => goToBrowser('signIn')}
                                />
                            )}
                            {isInBrowser && (
                                <Alert severity="info">
                                    <FormattedMessage id="app.browser-waiting" />
                                </Alert>
                            )}
                            <Button onClick={continueAsGuest} variant="outlined" size="large" fullWidth>
                                <FormattedMessage id="app.guest-continue" />
                            </Button>
                            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                <FormattedMessage id="app.guest-description" />
                            </Typography>
                        </Stack>

                        <TermsNotice gutter={3} variant="body2">
                            <FormattedMessage
                                id="common.terms-notice"
                                values={{
                                    termsLink: (text) => <SiteLink page="termsofuse.html">{text}</SiteLink>,
                                    privacyLink: (text) => <SiteLink page="privacy">{text}</SiteLink>,
                                }}
                            />
                        </TermsNotice>
                    </Column>
                </FormContainer>
            </Box>
        </Box>
    );
};

export default LoginScreen;
