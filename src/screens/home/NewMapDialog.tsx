import CloudOutlined from '@mui/icons-material/CloudOutlined';
import DevicesOutlined from '@mui/icons-material/DevicesOutlined';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useMutation } from '@tanstack/react-query';
import {
    MAP_DESCRIPTION_MAX_LENGTH,
    MAP_TITLE_MAX_LENGTH,
    type default as Client,
    type ErrorInfo,
} from '@webapp/classes/client';
import { leaveTo } from '@webapp/utils/redirect';
import { useState, type SyntheticEvent } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { track } from '../../analytics/analytics';
import { messageOf } from '../../messageOf';
import { LocalClient } from '../../persistence/LocalClient';
import { DEFAULT_FOLDER_ID, type LocalFolder } from '../../persistence/localMapStore';
import { IMPORTED_TYPES, readMapFile } from './importFile';
import { nameOfFolder } from './Sections';

type Where = 'cloud' | 'device';

type NewMapDialogProps = {
    kind: 'create' | 'import';
    cloud: Client;
    /** Without an account, a map is only kept on this device. */
    isGuest: boolean;
    isCloudReachable: boolean;
    folders: LocalFolder[];
    /** The folder the user is in, if any: the map is kept there unless they say otherwise. */
    folderId: string | undefined;
    onClose: () => void;
};

/** An answer of the API has a status or a message of its own; without one, it was not reached. */
const isUnreachable = (error: ErrorInfo): boolean =>
    !error.isAuth && !error.fields && (error.status === undefined || error.status === 0 || error.status >= 500);

/** A new map, empty or from a file, in the cloud or on this device. */
const NewMapDialog = (props: NewMapDialogProps) => {
    const { kind, cloud, isGuest, isCloudReachable, folders, folderId, onClose } = props;
    const intl = useIntl();
    const canUseCloud = !isGuest && isCloudReachable;
    const [chosen, setChosen] = useState<Where>(folderId ? 'device' : 'cloud');
    // Also when the connection is lost with the dialog open.
    const where: Where = canUseCloud ? chosen : 'device';
    const [folder, setFolder] = useState(folderId ?? folders[0]?.id ?? DEFAULT_FOLDER_ID);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [file, setFile] = useState<File>();

    const save = useMutation<string, ErrorInfo, Where>({
        mutationFn: async (target) => {
            const client = target === 'cloud' ? cloud : new LocalClient(folder);
            const info = { title: title.trim(), description: description.trim() };
            if (kind === 'create') return client.createMap(info);
            if (!file) throw new Error('There is no file to import');
            const content = await readMapFile(file, info.title, info.description);
            return client.importMap({ ...info, contentType: 'application/xml', content });
        },
        onSuccess: (id, target) => {
            track('mindmap_create', { storage: target === 'cloud' ? 'cloud' : 'local', imported: kind === 'import' });
            leaveTo(`/c/maps/${id}/edit`);
        },
    });
    const { error } = save;
    const isBusy = save.isPending || save.isSuccess;

    const chooseFile = (next: File | undefined): void => {
        if (!next) return;
        save.reset();
        // The name of the file, unless the user wrote another.
        const nameOf = ({ name }: File): string => name.replace(/\.[^.]*$/, '');
        if (!title || (file && title === nameOf(file))) setTitle(nameOf(next).slice(0, MAP_TITLE_MAX_LENGTH));
        setFile(next);
    };

    const submit = (event: SyntheticEvent): void => {
        event.preventDefault();
        save.mutate(where);
    };

    const explanation = isGuest
        ? 'app.cloud-account'
        : !isCloudReachable
          ? 'app.cloud-offline'
          : where === 'cloud'
            ? 'app.where-cloud-help'
            : 'app.where-device-help';

    return (
        <Dialog open onClose={isBusy ? () => undefined : onClose} fullWidth maxWidth="xs">
            <form onSubmit={submit}>
                <DialogTitle>
                    <FormattedMessage id={kind === 'create' ? 'create.title' : 'import.title'} />
                </DialogTitle>
                <DialogContent>
                    <Stack spacing={2} sx={{ pt: 1 }}>
                        {kind === 'import' && (
                            <Button component="label" variant="outlined" startIcon={<UploadFileOutlined />}>
                                {file?.name ?? <FormattedMessage id="maps.choose-file" />}
                                <input
                                    type="file"
                                    hidden
                                    accept={IMPORTED_TYPES}
                                    aria-label={intl.formatMessage({ id: 'maps.choose-file' })}
                                    onChange={(event) => chooseFile(event.target.files?.[0])}
                                />
                            </Button>
                        )}
                        <TextField
                            autoFocus={kind === 'create'}
                            required
                            label={intl.formatMessage({ id: 'action.rename-name-placeholder' })}
                            value={title}
                            onChange={(event) => setTitle(event.target.value)}
                            slotProps={{ htmlInput: { maxLength: MAP_TITLE_MAX_LENGTH } }}
                        />
                        <TextField
                            multiline
                            maxRows={4}
                            label={intl.formatMessage({ id: 'action.rename-description-placeholder' })}
                            value={description}
                            onChange={(event) => setDescription(event.target.value)}
                            slotProps={{ htmlInput: { maxLength: MAP_DESCRIPTION_MAX_LENGTH } }}
                        />
                        <div>
                            <Typography id="where" variant="subtitle2" sx={{ mb: 0.5 }}>
                                <FormattedMessage id="app.where" />
                            </Typography>
                            <ToggleButtonGroup
                                exclusive
                                fullWidth
                                size="small"
                                color="primary"
                                aria-labelledby="where"
                                value={where}
                                onChange={(_event, next: Where | null) => {
                                    if (!next) return;
                                    save.reset();
                                    setChosen(next);
                                }}
                            >
                                <ToggleButton value="cloud" disabled={!canUseCloud} sx={{ gap: 1 }}>
                                    <CloudOutlined fontSize="small" />
                                    <FormattedMessage id="app.cloud" />
                                </ToggleButton>
                                <ToggleButton value="device" sx={{ gap: 1 }}>
                                    <DevicesOutlined fontSize="small" />
                                    <FormattedMessage id="app.on-this-device" />
                                </ToggleButton>
                            </ToggleButtonGroup>
                            <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 0.75 }}>
                                <FormattedMessage id={explanation} />
                            </Typography>
                        </div>
                        {where === 'device' && folders.length > 1 && (
                            <TextField
                                select
                                label={intl.formatMessage({ id: 'app.choose-folder' })}
                                value={folder}
                                onChange={(event) => setFolder(event.target.value)}
                            >
                                {folders.map((option) => (
                                    <MenuItem key={option.id} value={option.id}>
                                        {nameOfFolder(intl, option)}
                                    </MenuItem>
                                ))}
                            </TextField>
                        )}
                        {error &&
                            (where === 'cloud' && isUnreachable(error) ? (
                                <Alert
                                    severity="warning"
                                    action={
                                        <Button color="inherit" size="small" onClick={() => save.mutate('device')}>
                                            <FormattedMessage id="app.keep-on-device" />
                                        </Button>
                                    }
                                >
                                    <FormattedMessage id="app.cloud-offline" />
                                </Alert>
                            ) : (
                                <Alert severity="error">
                                    {Object.values(error.fields ?? {}).join(' ') ||
                                        intl.formatMessage({ id: 'app.action-failed' }, { error: messageOf(error) })}
                                </Alert>
                            ))}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose} disabled={isBusy}>
                        <FormattedMessage id="common.cancel" />
                    </Button>
                    <Button
                        type="submit"
                        variant="contained"
                        loading={isBusy}
                        disabled={!title.trim() || (kind === 'import' && !file)}
                    >
                        <FormattedMessage id={kind === 'create' ? 'create.button' : 'import.button'} />
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
};

export default NewMapDialog;
