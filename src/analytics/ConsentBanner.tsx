import { useEffect, useState } from 'react';
import { Alert, Box, Button, Link, Paper, Slide, Stack, Typography } from '@mui/material';
import { consent, type ConsentValue } from './consent';
import { isAnalyticsAvailable } from './analytics';

/**
 * Bottom-of-screen consent banner. Shown only when:
 *   1. analytics is available (production build, non-empty
 *      measurement ID, not mock, DNT off), AND
 *   2. no decision has been made yet.
 *
 * Default is "deny" — until the user picks something, no gtag.js loads,
 * no events go out. The banner stays put (no auto-dismiss) because
 * pre-decision tracking would defeat the point.
 *
 * Users can revert their choice from the sidebar's Privacy menu.
 */

export default function ConsentBanner() {
    const [value, setValue] = useState<ConsentValue>(() => consent.get());

    useEffect(() => consent.subscribe(setValue), []);

    if (!isAnalyticsAvailable()) return null;
    if (value !== 'unknown') return null;

    return (
        <Slide direction="up" in mountOnEnter unmountOnExit>
            <Box
                sx={{
                    position: 'fixed',
                    bottom: 16,
                    left: 16,
                    right: 16,
                    display: 'flex',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                    zIndex: (t) => t.zIndex.modal,
                }}
            >
                <Paper
                    elevation={6}
                    sx={{
                        pointerEvents: 'auto',
                        maxWidth: 720,
                        width: '100%',
                        p: 2,
                        borderRadius: 2,
                    }}
                >
                    <Alert severity="info" icon={false} sx={{ mb: 1.5 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>
                            Help improve WiseMapping?
                        </Typography>
                        <Typography variant="body2">
                            We&rsquo;d like to record anonymous usage analytics (Google
                            Analytics) to understand which features matter. We <strong>never</strong>{' '}
                            send your map content, titles, IDs, or email — only aggregate
                            events tagged with a platform label. Your IP is anonymized,
                            and you can change your mind any time from the sidebar.
                        </Typography>
                    </Alert>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="flex-end">
                        <Link
                            href="https://policies.google.com/technologies/cookies"
                            target="_blank"
                            rel="noopener noreferrer"
                            variant="body2"
                            sx={{ alignSelf: 'center', mr: { sm: 'auto' }, mb: { xs: 1, sm: 0 } }}
                        >
                            Learn more about analytics cookies
                        </Link>
                        <Button onClick={() => consent.deny()} variant="outlined" size="small">
                            Decline
                        </Button>
                        <Button onClick={() => consent.grant()} variant="contained" size="small">
                            Accept analytics
                        </Button>
                    </Stack>
                </Paper>
            </Box>
        </Slide>
    );
}
