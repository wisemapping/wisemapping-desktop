import { useState } from 'react';
import { Alert, Snackbar } from '@mui/material';
import LoginScreen from './LoginScreen';
import SignupScreen from './SignupScreen';
import ForgotPasswordScreen from './ForgotPasswordScreen';
import { useAuth } from './AuthContext';

type Screen = 'login' | 'signup' | 'forgot';

export default function AuthGate() {
    const [screen, setScreen] = useState<Screen>('login');
    const { sessionExpired, acknowledgeSessionExpired } = useAuth();

    return (
        <>
            {screen === 'login' && (
                <LoginScreen
                    onSwitchToSignup={() => setScreen('signup')}
                    onSwitchToForgot={() => setScreen('forgot')}
                />
            )}
            {screen === 'signup' && <SignupScreen onSwitchToLogin={() => setScreen('login')} />}
            {screen === 'forgot' && <ForgotPasswordScreen onSwitchToLogin={() => setScreen('login')} />}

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
