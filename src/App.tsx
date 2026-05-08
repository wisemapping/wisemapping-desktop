import React, { useEffect, useState } from 'react';
import { IntlProvider } from 'react-intl';
import { Box, CircularProgress, CssBaseline, ThemeProvider } from '@mui/material';
import { createAppTheme } from './theme';
import { useAuth } from './auth/AuthContext';
import AuthGate from './auth/AuthGate';
import HomeScreen from './screens/HomeScreen';
import EditorScreen from './screens/EditorScreen';
import type { MapRef } from './persistence/MapRef';
import ConsentBanner from './analytics/ConsentBanner';
import { trackPageView } from './analytics/analytics';

type Screen = 'home' | 'editor';

interface AppState {
    screen: Screen;
    currentMap?: MapRef;
}

const getInitialThemeMode = (): 'light' | 'dark' => {
    const saved = localStorage.getItem('theme-variant');
    if (saved === 'light' || saved === 'dark') return saved;
    // Default to dark to match the Freeform-style design language.
    return 'dark';
};

function App() {
    const auth = useAuth();
    const [state, setState] = useState<AppState>({ screen: 'home' });
    const [mode, setMode] = useState<'light' | 'dark'>(getInitialThemeMode);
    const [isExiting, setIsExiting] = useState(false);

    const theme = React.useMemo(() => createAppTheme(mode), [mode]);

    const handleToggleTheme = () => {
        const newMode = mode === 'light' ? 'dark' : 'light';
        setMode(newMode);
        localStorage.setItem('theme-variant', newMode);
    };

    const handleOpenMindmap = (ref: MapRef) => {
        setState({ screen: 'editor', currentMap: ref });
    };

    // Page-view analytics. Only fires after consent is granted; the
    // analytics module no-ops otherwise.
    useEffect(() => {
        if (auth.status === 'loading' || isExiting) return;
        if (auth.status === 'unauthenticated' && !auth.isGuest) {
            trackPageView('login');
            return;
        }
        if (state.screen === 'editor') {
            trackPageView('editor');
            return;
        }
        trackPageView(auth.isGuest ? 'guest_home' : 'home');
    }, [auth.status, auth.isGuest, isExiting, state.screen]);

    const handleBackToHome = () => {
        setIsExiting(true);
        // Force a reload to clear the Designer singleton from memory
        setTimeout(() => window.location.reload(), 0);
    };

    const renderContent = () => {
        if (auth.status === 'loading' || isExiting) {
            return (
                <Box sx={centeredBoxSx}>
                    <CircularProgress />
                </Box>
            );
        }
        if (auth.status === 'unauthenticated' && !auth.isGuest) {
            return <AuthGate />;
        }
        if (state.screen === 'editor' && state.currentMap) {
            return (
                <EditorScreen
                    mapRef={state.currentMap}
                    onBack={handleBackToHome}
                    isDarkMode={mode === 'dark'}
                />
            );
        }
        return (
            <HomeScreen
                onOpenMindmap={handleOpenMindmap}
                isDarkMode={mode === 'dark'}
                onToggleTheme={handleToggleTheme}
            />
        );
    };

    return (
        <IntlProvider locale="en" defaultLocale="en">
            <ThemeProvider theme={theme}>
                <CssBaseline />
                <div className="app">{renderContent()}</div>
                <ConsentBanner />
            </ThemeProvider>
        </IntlProvider>
    );
}

const centeredBoxSx = {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    height: '100vh',
    bgcolor: 'background.default',
};

export default App;
