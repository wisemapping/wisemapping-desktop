import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import PrivacyTipOutlined from '@mui/icons-material/PrivacyTipOutlined';
import TranslateTwoTone from '@mui/icons-material/TranslateTwoTone';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { Locales } from '@webapp/classes/app-i18n';
import AccountMenu from '@webapp/components/maps-page/account-menu';
import LanguageMenu from '@webapp/components/maps-page/language-menu';
import { useTheme } from '@webapp/contexts/ThemeContext';
import { leaveTo, reloadPage } from '@webapp/utils/redirect';
import { writeStorage } from '@webapp/utils/storage';
import { useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { isAnalyticsAvailable } from '../../analytics/analytics';
import PrivacyDialog from '../../analytics/PrivacyDialog';
import { guest } from '../../auth/guest';

/** The one of the web app keeps the language in the account. */
const GuestLanguageMenu = () => {
    const intl = useIntl();
    const [anchor, setAnchor] = useState<HTMLElement>();
    const name = intl.formatMessage({ id: 'language.change' });
    return (
        <>
            <Tooltip title={name}>
                <IconButton size="small" onClick={(event) => setAnchor(event.currentTarget)} aria-label={name}>
                    <TranslateTwoTone fontSize="small" />
                </IconButton>
            </Tooltip>
            <Menu open={anchor !== undefined} anchorEl={anchor ?? null} onClose={() => setAnchor(undefined)}>
                {Object.values(Locales).map(({ code, label }) => (
                    <MenuItem
                        key={code}
                        selected={code === intl.locale}
                        onClick={() => {
                            writeStorage('user.locale', code);
                            reloadPage();
                        }}
                    >
                        {label}
                    </MenuItem>
                ))}
            </Menu>
        </>
    );
};

/** That the maps are only here, and how to have them everywhere. */
export const GuestNotice = () => (
    <Box sx={{ p: 2 }}>
        <Typography variant="caption" sx={{ display: 'block', mb: 1 }}>
            <FormattedMessage id="app.guest-status" />
        </Typography>
        <Button
            variant="contained"
            color="secondary"
            fullWidth
            onClick={() => {
                guest.set(false);
                leaveTo('/c/login');
            }}
        >
            <FormattedMessage id="login.signin" />
        </Button>
    </Box>
);

/** The account, the language and how the app looks. */
const Tools = ({ isGuest }: { isGuest: boolean }) => {
    const intl = useIntl();
    const { mode, toggleMode } = useTheme();
    const [showsPrivacy, setShowsPrivacy] = useState(false);
    const themeName = intl.formatMessage({ id: 'theme.toggle' });
    const privacyName = intl.formatMessage({ id: 'app.privacy' });

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {isAnalyticsAvailable() && (
                <Tooltip title={privacyName}>
                    <IconButton size="small" onClick={() => setShowsPrivacy(true)} aria-label={privacyName}>
                        <PrivacyTipOutlined fontSize="small" />
                    </IconButton>
                </Tooltip>
            )}
            <Tooltip title={themeName}>
                <IconButton size="small" onClick={toggleMode} aria-label={themeName}>
                    {mode === 'dark' ? <LightModeOutlined fontSize="small" /> : <DarkModeOutlined fontSize="small" />}
                </IconButton>
            </Tooltip>
            {isGuest ? <GuestLanguageMenu /> : <LanguageMenu />}
            {!isGuest && <AccountMenu />}
            {showsPrivacy && <PrivacyDialog onClose={() => setShowsPrivacy(false)} />}
        </Box>
    );
};

export default Tools;
