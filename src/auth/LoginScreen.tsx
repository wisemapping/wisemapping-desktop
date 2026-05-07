import { useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    CircularProgress,
    Divider,
    Link,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { openUrl } from '@tauri-apps/plugin-opener';
import { useAuth } from './AuthContext';
import type { LoginErrorInfo } from '../api';

const WEB_URL = (import.meta.env.VITE_WISEMAPPING_WEB_URL ?? 'https://app.wisemapping.com').replace(/\/$/, '');
const REGISTRATION_URL = `${WEB_URL}/c/registration`;
const FORGOT_PASSWORD_URL = `${WEB_URL}/c/forgot-password`;

const openExternal = async (url: string) => {
    try {
        await openUrl(url);
    } catch {
        // Fallback for non-Tauri (browser dev) contexts.
        window.open(url, '_blank', 'noopener,noreferrer');
    }
};

export default function LoginScreen() {
    const { login, enterGuestMode } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
            await login({ email, password });
        } catch (err) {
            const info = err as LoginErrorInfo;
            setError(info.msg ?? 'Invalid email or password.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Box sx={pageSx}>
            <Card sx={{ width: '100%', maxWidth: 460 }}>
                <CardContent>
                    <Typography variant="h4" sx={{ mb: 2, textAlign: 'center' }}>
                        WiseMapping
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 3, textAlign: 'center' }}>
                        Sign in to sync your mind maps across devices.
                    </Typography>
                    <form onSubmit={onSubmit}>
                        <Stack spacing={2}>
                            <TextField
                                label="Email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoFocus
                                autoComplete="username"
                                fullWidth
                            />
                            <TextField
                                label="Password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoComplete="current-password"
                                fullWidth
                            />
                            {error && <Alert severity="error">{error}</Alert>}
                            <Button
                                type="submit"
                                variant="contained"
                                disabled={submitting || !email || !password}
                                fullWidth
                                size="large"
                            >
                                {submitting ? <CircularProgress size={24} /> : 'Sign in'}
                            </Button>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                                <Link
                                    component="button"
                                    type="button"
                                    onClick={() => openExternal(FORGOT_PASSWORD_URL)}
                                    variant="body2"
                                >
                                    Forgot password?
                                </Link>
                                <Link
                                    component="button"
                                    type="button"
                                    onClick={() => openExternal(REGISTRATION_URL)}
                                    variant="body2"
                                >
                                    Create account
                                </Link>
                            </Box>
                        </Stack>
                    </form>

                    <Divider sx={{ my: 3 }}>or</Divider>

                    <Alert severity="info" icon={false} sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>
                            Try without an account
                        </Typography>
                        <Typography variant="body2" sx={{ mb: 1 }}>
                            You can use WiseMapping offline — your maps live in
                            <strong> ~/Documents/WiseMapping</strong>. Cloud features
                            (sync across devices, sharing, recents on every device,
                            stars) stay disabled.
                        </Typography>
                        <Typography variant="body2">
                            We recommend creating a free account so your work is
                            backed up and ready on every device. You can sign up
                            any time later.
                        </Typography>
                    </Alert>

                    <Button
                        onClick={() => enterGuestMode()}
                        variant="outlined"
                        fullWidth
                        size="large"
                    >
                        Continue without account
                    </Button>
                </CardContent>
            </Card>
        </Box>
    );
}

const pageSx = {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: '100vh',
    bgcolor: 'background.default',
    p: 2,
    overflowY: 'auto',
};
