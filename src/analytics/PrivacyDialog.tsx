import { useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    Typography,
} from '@mui/material';
import { consent, type ConsentValue } from './consent';
import { isAnalyticsAvailable } from './analytics';

interface Props {
    open: boolean;
    onClose: () => void;
}

/**
 * Lets the user inspect and change their analytics consent at any time.
 * Used from the sidebar's Privacy menu item. Hidden if analytics isn't
 * even available in this build.
 */
export default function PrivacyDialog({ open, onClose }: Props) {
    const [value, setValue] = useState<ConsentValue>(() => consent.get());
    useEffect(() => consent.subscribe(setValue), []);

    if (!isAnalyticsAvailable()) {
        return (
            <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
                <DialogTitle>Privacy</DialogTitle>
                <DialogContent>
                    <Typography variant="body2">
                        Analytics is not configured in this build. No usage data is
                        collected.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>Close</Button>
                </DialogActions>
            </Dialog>
        );
    }

    const stateLabel: Record<ConsentValue, string> = {
        unknown: 'Not decided yet',
        granted: 'Enabled',
        denied: 'Disabled',
    };
    const stateColor: Record<ConsentValue, 'info' | 'success' | 'warning'> = {
        unknown: 'info',
        granted: 'success',
        denied: 'warning',
    };

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle>Privacy &amp; analytics</DialogTitle>
            <DialogContent>
                <Alert severity={stateColor[value]} sx={{ mb: 2 }}>
                    Analytics: <strong>{stateLabel[value]}</strong>
                </Alert>
                <Typography variant="body2" sx={{ mb: 1 }}>
                    When enabled, WiseMapping sends anonymous usage events to Google
                    Analytics 4 to help us understand which features are used. We{' '}
                    <strong>never</strong> send your map content, titles, IDs, or
                    email — only aggregate events tagged with a platform label
                    (desktop / mobile / web). Your IP is anonymized.
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    You can change your mind any time. Revoking takes effect
                    immediately for new events; events already sent are deleted on
                    Google&rsquo;s standard schedule. Honoring{' '}
                    <code>navigator.doNotTrack</code> is unconditional.
                </Typography>
            </DialogContent>
            <DialogActions>
                <Stack direction="row" spacing={1} sx={{ width: '100%' }}>
                    <Button onClick={onClose}>Close</Button>
                    <div style={{ flex: 1 }} />
                    {value === 'granted' ? (
                        <Button onClick={() => consent.deny()} color="warning" variant="outlined">
                            Disable analytics
                        </Button>
                    ) : value === 'denied' ? (
                        <Button onClick={() => consent.grant()} variant="contained">
                            Enable analytics
                        </Button>
                    ) : (
                        <>
                            <Button onClick={() => consent.deny()} variant="outlined">
                                Decline
                            </Button>
                            <Button onClick={() => consent.grant()} variant="contained">
                                Accept
                            </Button>
                        </>
                    )}
                </Stack>
            </DialogActions>
        </Dialog>
    );
}
