import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { leaveTo, reloadPage } from '@webapp/utils/redirect';
import { useEffect } from 'react';
import { FormattedMessage } from 'react-intl';
import { useRouteError } from 'react-router';
import { messageOf } from '../messageOf';

const ErrorScreen = ({ error: given }: { error?: unknown }) => {
    const routeError = useRouteError();
    const error = given ?? routeError;

    useEffect(() => console.error('The page could not be shown', error), [error]);

    return (
        <Stack role="alert" spacing={2} sx={{ m: 'auto', p: 3, maxWidth: 480, pt: '20dvh' }}>
            <Alert severity="error">
                <FormattedMessage id="app.map-unavailable" /> {messageOf(error)}
            </Alert>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                <Button onClick={reloadPage}>
                    <FormattedMessage id="common.retry" />
                </Button>
                <Button variant="contained" onClick={() => leaveTo('/c/maps/')}>
                    <FormattedMessage id="app.back-to-maps" />
                </Button>
            </Stack>
        </Stack>
    );
};

export default ErrorScreen;
