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
import { useAuth } from './AuthContext';
import type { ErrorInfo } from '../api/types';

interface Props {
    onSwitchToLogin: () => void;
}

export default function SignupScreen({ onSwitchToLogin }: Props) {
    const { register, login } = useAuth();
    const [firstname, setFirstname] = useState('');
    const [lastname, setLastname] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setFieldErrors({});
        setSubmitting(true);
        try {
            await register({ firstname, lastname, email, password });
            // Auto-login after successful signup
            await login({ email, password });
        } catch (err) {
            const info = err as ErrorInfo;
            setError(info.msg ?? 'Registration failed.');
            setFieldErrors(info.fields ?? {});
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Box sx={pageSx}>
            <Card sx={{ width: '100%', maxWidth: 480 }}>
                <CardContent>
                    <Typography variant="h4" sx={{ mb: 2, textAlign: 'center' }}>
                        WiseMapping
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 3, textAlign: 'center' }}>
                        Create an account to start mapping.
                    </Typography>
                    <form onSubmit={onSubmit}>
                        <Stack spacing={2}>
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                                <TextField
                                    label="First name"
                                    value={firstname}
                                    onChange={(e) => setFirstname(e.target.value)}
                                    required
                                    autoFocus
                                    fullWidth
                                    error={Boolean(fieldErrors.firstname)}
                                    helperText={fieldErrors.firstname}
                                />
                                <TextField
                                    label="Last name"
                                    value={lastname}
                                    onChange={(e) => setLastname(e.target.value)}
                                    required
                                    fullWidth
                                    error={Boolean(fieldErrors.lastname)}
                                    helperText={fieldErrors.lastname}
                                />
                            </Stack>
                            <TextField
                                label="Email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoComplete="email"
                                fullWidth
                                error={Boolean(fieldErrors.email)}
                                helperText={fieldErrors.email}
                            />
                            <TextField
                                label="Password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoComplete="new-password"
                                fullWidth
                                error={Boolean(fieldErrors.password)}
                                helperText={fieldErrors.password ?? 'Minimum 8 characters'}
                            />
                            {error && <Alert severity="error">{error}</Alert>}
                            <Button
                                type="submit"
                                variant="contained"
                                disabled={submitting || !email || !password || !firstname || !lastname}
                                fullWidth
                                size="large"
                            >
                                {submitting ? <CircularProgress size={24} /> : 'Create account'}
                            </Button>
                            <Box sx={{ textAlign: 'center' }}>
                                <Link component="button" type="button" onClick={onSwitchToLogin} variant="body2">
                                    Already have an account? Sign in
                                </Link>
                            </Box>
                        </Stack>
                    </form>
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
