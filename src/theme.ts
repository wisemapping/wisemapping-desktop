import { createTheme, type PaletteMode, type Theme } from '@mui/material/styles';
import { createAppTheme as createWebTheme } from '@webapp/theme';

/** The one of the web app: its colours, its font and its controls. Only what an app needs is added. */
export const createAppTheme = (mode: PaletteMode): Theme =>
    createTheme(createWebTheme(mode), {
        components: {
            MuiCssBaseline: {
                styleOverrides: {
                    body: { WebkitFontSmoothing: 'antialiased', overscrollBehavior: 'none' },
                },
            },
            MuiToggleButton: { styleOverrides: { root: { textTransform: 'none' } } },
        },
    }) as Theme;
