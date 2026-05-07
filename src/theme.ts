import { createTheme } from '@mui/material/styles';

export const accent = {
    blue: '#0a84ff',
    orange: '#ff9f0a',
    red: '#ff453a',
    green: '#30d158',
    purple: '#bf5af2',
    pink: '#ff375f',
};

const FONT_STACK = [
    '-apple-system',
    'BlinkMacSystemFont',
    '"SF Pro Display"',
    '"SF Pro Text"',
    'Inter',
    'Helvetica',
    'Arial',
    'sans-serif',
].join(',');

export const createAppTheme = (mode: 'light' | 'dark') => {
    const isDark = mode === 'dark';

    return createTheme({
        palette: {
            mode,
            primary: { main: accent.blue, contrastText: '#ffffff' },
            secondary: { main: '#8e8e93' },
            background: {
                default: isDark ? '#1c1c1e' : '#f5f5f7',
                paper: isDark ? '#2c2c2e' : '#ffffff',
            },
            divider: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
            text: {
                primary: isDark ? '#ffffff' : '#1d1d1f',
                secondary: isDark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)',
            },
        },
        shape: { borderRadius: 10 },
        components: {
            MuiCssBaseline: {
                styleOverrides: {
                    body: {
                        WebkitFontSmoothing: 'antialiased',
                        MozOsxFontSmoothing: 'grayscale',
                    },
                },
            },
            MuiButton: {
                styleOverrides: {
                    root: {
                        fontSize: '14px',
                        fontWeight: 600,
                        textTransform: 'none',
                        borderRadius: '8px',
                        padding: '6px 16px',
                    },
                },
            },
            MuiOutlinedInput: {
                styleOverrides: { root: { borderRadius: '8px' } },
            },
            MuiCard: {
                styleOverrides: {
                    root: {
                        backgroundColor: isDark ? '#2c2c2e' : '#ffffff',
                        borderRadius: 16,
                        boxShadow: isDark
                            ? '0 1px 2px rgba(0,0,0,0.4)'
                            : '0 1px 3px rgba(0,0,0,0.08)',
                    },
                },
            },
            MuiListItemButton: {
                styleOverrides: {
                    root: {
                        borderRadius: 8,
                        marginInline: 8,
                        '&.Mui-selected': {
                            backgroundColor: isDark
                                ? 'rgba(255,255,255,0.08)'
                                : 'rgba(0,0,0,0.06)',
                            '&:hover': {
                                backgroundColor: isDark
                                    ? 'rgba(255,255,255,0.12)'
                                    : 'rgba(0,0,0,0.08)',
                            },
                        },
                    },
                },
            },
        },
        typography: {
            fontFamily: FONT_STACK,
            h4: {
                color: accent.blue,
                fontWeight: 700,
                fontSize: '32px',
                letterSpacing: '-0.02em',
            },
            subtitle1: { fontWeight: 600 },
        },
    });
};
