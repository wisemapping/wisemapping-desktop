import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import SearchOff from '@mui/icons-material/SearchOff';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { FormattedMessage } from 'react-intl';

type EmptyProps = { isSearch: boolean; onCreate: () => void; onImport: () => void };

/** A list without maps: what to do about it. */
const Empty = ({ isSearch, onCreate, onImport }: EmptyProps) => {
    const Icon = isSearch ? SearchOff : AccountTreeOutlined;
    return (
        <Stack spacing={1} sx={{ alignItems: 'center', textAlign: 'center', color: 'text.secondary', py: 8 }}>
            <Icon sx={{ fontSize: 48, opacity: 0.6 }} />
            <Typography sx={{ fontWeight: 600, color: 'text.primary' }}>
                <FormattedMessage id={isSearch ? 'maps.empty-result' : 'app.no-maps'} />
            </Typography>
            {!isSearch && (
                <>
                    <Typography variant="body2">
                        <FormattedMessage id="app.no-maps-help" />
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ pt: 1 }}>
                        <Button variant="outlined" onClick={onCreate}>
                            <FormattedMessage id="create.button" />
                        </Button>
                        <Button variant="outlined" onClick={onImport}>
                            <FormattedMessage id="import.button" />
                        </Button>
                    </Stack>
                </>
            )}
        </Stack>
    );
};

export default Empty;
