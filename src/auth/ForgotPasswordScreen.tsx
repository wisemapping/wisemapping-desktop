import { useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    CircularProgress,
    Link,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { apiClient } from '../api/client';
import type { ErrorInfo, ForgotPasswordResult } from '../api/types';

interface Props {
    onSwitchToLogin: () => void;
}

export default function ForgotPasswordScreen({ onSwitchToLogin }: Props) {
    const [email, setEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<ForgotPasswordResult | null>(null);

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
            const r = await apiClient.resetPassword(email);
            setResult(r);
        } catch (err) {
            setError((err as ErrorInfo).msg ?? 'Could not request a password reset.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Box sx={pageSx}>
            <Card sx={{ width: '100%', maxWidth: 420 }}>
                <CardContent>
                    <Typography variant="h4" sx={{ mb: 2, textAlign: 'center' }}>
                        Reset password
                    </Typography>
                    {result ? (
                        <>
                            <Alert severity="success" sx={{ mb: 2 }}>
                                {result.action === 'EMAIL_SENT'
                                    ? 'Check your inbox — we just sent you a reset link.'
                                    : 'This account uses social login. Sign in with your provider instead.'}
                            </Alert>
                            <Button onClick={onSwitchToLogin} variant="contained" fullWidth>
                                Back to sign in
                            </Button>
                        </>
                    ) : (
                        <form onSubmit={onSubmit}>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                                Enter your email and we&rsquo;ll send a link to reset your password.
                            </Typography>
                            <Stack spacing={2}>
                                <TextField
                                    label="Email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                    autoFocus
                                    autoComplete="email"
                                    fullWidth
                                />
                                {error && <Alert severity="error">{error}</Alert>}
                                <Button
                                    type="submit"
                                    variant="contained"
                                    disabled={submitting || !email}
                                    fullWidth
                                    size="large"
                                >
                                    {submitting ? <CircularProgress size={24} /> : 'Send reset link'}
                                </Button>
                                <Box sx={{ textAlign: 'center' }}>
                                    <Link component="button" type="button" onClick={onSwitchToLogin} variant="body2">
                                        Back to sign in
                                    </Link>
                                </Box>
                            </Stack>
                        </form>
                    )}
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
};
