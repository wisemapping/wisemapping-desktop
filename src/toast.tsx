import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import { useEffect, useState } from 'react';

type Toast = { message: string; severity: 'success' | 'info' | 'error' };

let show: ((toast: Toast) => void) | undefined;

/** Tells something to the user, also from what is not a component. */
export const tell = (severity: Toast['severity'], message: string): void => show?.({ severity, message });

export const Toasts = () => {
    const [toast, setToast] = useState<Toast>();
    const [open, setOpen] = useState(false);

    useEffect(() => {
        show = (next) => {
            setToast(next);
            setOpen(true);
        };
        return () => {
            show = undefined;
        };
    }, []);

    return (
        <Snackbar
            open={open}
            autoHideDuration={6000}
            onClose={(_event, reason) => reason !== 'clickaway' && setOpen(false)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
            {toast && (
                <Alert onClose={() => setOpen(false)} severity={toast.severity} variant="filled">
                    {toast.message}
                </Alert>
            )}
        </Snackbar>
    );
};
