import React, { useState } from 'react';
import { IntlProvider } from 'react-intl';
import { Box, CircularProgress, CssBaseline, ThemeProvider } from '@mui/material';
import { createAppTheme } from './theme';
import { useAuth } from './auth/AuthContext';
import LoginScreen from './auth/LoginScreen';
import HomeScreen from './screens/HomeScreen';
import EditorScreen from './screens/EditorScreen';

type Screen = 'home' | 'editor';

interface AppState {
    screen: Screen;
    currentMindmapId?: number;
}

const getInitialThemeMode = (): 'light' | 'dark' => {
    const saved = localStorage.getItem('theme-variant');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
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

    const handleOpenMindmap = (id: number) => {
        setState({ screen: 'editor', currentMindmapId: id });
    };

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
        if (auth.status === 'unauthenticated') {
            return <LoginScreen />;
        }
        if (state.screen === 'editor' && state.currentMindmapId !== undefined) {
            return (
                <EditorScreen
                    mindmapId={state.currentMindmapId}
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
