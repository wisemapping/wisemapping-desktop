import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useSyncExternalStore } from 'react';
import { FormattedMessage } from 'react-intl';
import { isAnalyticsAvailable } from './analytics';
import { consent, type ConsentValue } from './consent';

export const useConsent = (): ConsentValue => useSyncExternalStore(consent.subscribe, consent.get);

/** Asks once. Until there is an answer nothing is measured, nor is anything of Google loaded. */
const ConsentBanner = () => {
    const value = useConsent();
    if (!isAnalyticsAvailable() || value !== 'unknown') return null;

    return (
        <Box
            sx={{
                position: 'fixed',
                bottom: 'calc(16px + env(safe-area-inset-bottom))',
                insetInline: 16,
                display: 'flex',
                justifyContent: 'center',
                pointerEvents: 'none',
                zIndex: 'snackbar',
            }}
        >
            <Paper elevation={6} sx={{ pointerEvents: 'auto', maxWidth: 720, p: 2, borderRadius: 2 }}>
                <Typography variant="subtitle2">
                    <FormattedMessage id="app.analytics-title" />
                </Typography>
                <Typography variant="body2" sx={{ mb: 1.5 }}>
                    <FormattedMessage id="app.analytics-description" />
                </Typography>
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
                    <Link
                        href="https://policies.google.com/technologies/partner-sites"
                        target="_blank"
                        rel="noopener noreferrer"
                        variant="body2"
                        sx={{ mr: 'auto' }}
                    >
                        <FormattedMessage id="app.analytics-more" />
                    </Link>
                    <Button onClick={() => consent.deny()} variant="outlined" size="small">
                        <FormattedMessage id="app.analytics-refuse" />
                    </Button>
                    <Button onClick={() => consent.grant()} variant="outlined" size="small">
                        <FormattedMessage id="app.analytics-allow" />
                    </Button>
                </Stack>
            </Paper>
        </Box>
    );
};

export default ConsentBanner;
