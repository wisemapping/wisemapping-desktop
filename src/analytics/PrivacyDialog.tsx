import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import { FormattedMessage } from 'react-intl';
import { useConsent } from './ConsentBanner';
import { consent } from './consent';

/** Shows what was decided about the statistics, and changes it. */
const PrivacyDialog = ({ onClose }: { onClose: () => void }) => {
    const isOn = useConsent() === 'granted';
    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle>
                <FormattedMessage id="app.privacy" />
            </DialogTitle>
            <DialogContent>
                <Alert severity="info" sx={{ mb: 2 }}>
                    <FormattedMessage id={isOn ? 'app.analytics-on' : 'app.analytics-off'} />
                </Alert>
                <Typography variant="body2">
                    <FormattedMessage id="app.analytics-description" />
                </Typography>
            </DialogContent>
            <DialogActions>
                <Button onClick={() => (isOn ? consent.deny() : consent.grant())}>
                    <FormattedMessage id={isOn ? 'app.analytics-refuse' : 'app.analytics-allow'} />
                </Button>
                <Button onClick={onClose}>
                    <FormattedMessage id="common.close" />
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default PrivacyDialog;
