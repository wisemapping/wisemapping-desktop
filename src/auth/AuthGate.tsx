import { Alert, Snackbar } from '@mui/material';
import LoginScreen from './LoginScreen';
import { useAuth } from './AuthContext';

export default function AuthGate() {
    const { sessionExpired, acknowledgeSessionExpired } = useAuth();

    return (
        <>
            <LoginScreen />
            <Snackbar
                open={sessionExpired}
                autoHideDuration={6000}
                onClose={acknowledgeSessionExpired}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            >
                <Alert onClose={acknowledgeSessionExpired} severity="warning" variant="filled">
                    Your session expired. Please sign in again.
                </Alert>
            </Snackbar>
        </>
    );
}
