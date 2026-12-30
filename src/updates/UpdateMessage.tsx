import SystemUpdateAltOutlined from '@mui/icons-material/SystemUpdateAltOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';
import { useLocation } from 'react-router';
import { version as current } from '../../package.json';
import { isAnalyticsAvailable } from '../analytics/analytics';
import { useConsent } from '../analytics/ConsentBanner';
import { DOWNLOAD_URL, findNewVersion, leaveForLater } from './newVersion';

/** The editor has its bars there, and the user is at work. */
const EDITOR = /^\/c\/maps\/./;

/** Says that there is a new version, and where to get it. */
const UpdateMessage = () => {
    const [version, setVersion] = useState<string | null>(null);
    const { pathname } = useLocation();
    // One question at a time.
    const isAsking = useConsent() === 'unknown' && isAnalyticsAvailable();

    useEffect(() => {
        void findNewVersion().then(setVersion);
    }, []);
    if (!version || isAsking || EDITOR.test(pathname)) return null;

    const close = (): void => {
        leaveForLater();
        setVersion(null);
    };
    return (
        <Box
            sx={{
                position: 'fixed',
                bottom: 16,
                insetInline: 16,
                display: 'flex',
                justifyContent: 'center',
                pointerEvents: 'none',
                zIndex: 'snackbar',
            }}
        >
            <Paper
                role="status"
                elevation={6}
                sx={{
                    pointerEvents: 'auto',
                    p: 2,
                    borderRadius: 2,
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 2,
                }}
            >
                <SystemUpdateAltOutlined color="primary" />
                <Box>
                    <Typography variant="subtitle2">
                        <FormattedMessage id="app.new-version" values={{ version }} />
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        <FormattedMessage id="app.new-version-help" values={{ version: current }} />
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, ml: 'auto' }}>
                    <Button onClick={close} size="small">
                        <FormattedMessage id="app.later" />
                    </Button>
                    <Button
                        href={DOWNLOAD_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={close}
                        variant="contained"
                        size="small"
                    >
                        <FormattedMessage id="app.download" />
                    </Button>
                </Box>
            </Paper>
        </Box>
    );
};

export default UpdateMessage;
