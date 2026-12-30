import CircularProgress from '@mui/material/CircularProgress';
import CssBaseline from '@mui/material/CssBaseline';
import { StyledEngineProvider, ThemeProvider } from '@mui/material/styles';
import { QueryClientProvider } from '@tanstack/react-query';
import AppConfig from '@webapp/classes/app-config';
import AppI18n from '@webapp/classes/app-i18n';
import { preloadMessages } from '@webapp/classes/app-i18n/messages';
import { KeyboardContext, useKeyboardContextValue } from '@webapp/classes/provider/keyboard-context';
import { AppThemeProvider, useTheme } from '@webapp/contexts/ThemeContext';
import queryClient from '@webapp/queryClient';
import { useEffect, useMemo, useState } from 'react';
import { RouterProvider, type createBrowserRouter } from 'react-router';
import { prepareConfig } from './config';
import { preloadOwnMessages } from './i18n';
import { createRouter } from './router';
import { createAppTheme } from './theme';

// The maps of this device do not need the network. By default nothing is even asked for when the
// system says that there is none.
const { queries } = queryClient.getDefaultOptions();
queryClient.setDefaultOptions({
    queries: { ...queries, networkMode: 'always' },
    mutations: { networkMode: 'always' },
});

/** The first versions kept the choice of the user under another name. Without one, it is that of the system. */
const previousMode = localStorage.getItem('theme-variant');
if (previousMode && localStorage.getItem('themeMode') === null) localStorage.setItem('themeMode', previousMode);

const start = async (): Promise<ReturnType<typeof createBrowserRouter>> => {
    await prepareConfig();
    await Promise.all([
        AppConfig.initialize(),
        preloadMessages(AppI18n.getUserLocale().code),
        preloadOwnMessages().catch((error: unknown) => console.error('The texts could not be loaded', error)),
    ]);
    return createRouter();
};

const ThemedApp = () => {
    const keyboard = useKeyboardContextValue();
    const { mode } = useTheme();
    const theme = useMemo(() => createAppTheme(mode), [mode]);
    const [router, setRouter] = useState<ReturnType<typeof createBrowserRouter>>();

    useEffect(() => {
        document.documentElement.style.colorScheme = mode;
        document.documentElement.style.backgroundColor = theme.palette.background.default;
    }, [mode, theme]);

    useEffect(() => {
        start().then(setRouter, (error: unknown) => console.error('The app could not start', error));
    }, []);

    return (
        <StyledEngineProvider injectFirst>
            <ThemeProvider theme={theme}>
                <CssBaseline />
                <QueryClientProvider client={queryClient}>
                    <KeyboardContext value={keyboard}>
                        {router ? <RouterProvider router={router} /> : <CircularProgress sx={{ display: 'block', mx: 'auto', mt: '40dvh' }} />}
                    </KeyboardContext>
                </QueryClientProvider>
            </ThemeProvider>
        </StyledEngineProvider>
    );
};

const App = () => (
    <AppThemeProvider>
        <ThemedApp />
    </AppThemeProvider>
);

export default App;
