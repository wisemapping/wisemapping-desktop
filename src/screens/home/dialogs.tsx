import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import type { LocalFolder } from '../../persistence/localMapStore';
import { nameOfFolder } from './Sections';

type FormDialogProps = {
    title: string;
    submit: string;
    disabled?: boolean;
    danger?: boolean;
    onClose: () => void;
    onSubmit: () => void;
    children: ReactNode;
};

/** The texts are ids. */
const FormDialog = ({ title, submit, disabled, danger, onClose, onSubmit, children }: FormDialogProps) => {
    const handleSubmit = (event: SyntheticEvent): void => {
        event.preventDefault();
        onClose();
        onSubmit();
    };
    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="xs">
            <form onSubmit={handleSubmit}>
                <DialogTitle>
                    <FormattedMessage id={title} />
                </DialogTitle>
                <DialogContent>{children}</DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>
                        <FormattedMessage id="common.cancel" />
                    </Button>
                    <Button
                        type="submit"
                        variant="contained"
                        color={danger ? 'error' : 'primary'}
                        disabled={disabled ?? false}
                    >
                        <FormattedMessage id={submit} />
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
};

type FolderNameDialogProps = { name?: string; onClose: () => void; onName: (name: string) => void };

/** A new folder, or another name for one. */
export const FolderNameDialog = ({ name: current = '', onClose, onName }: FolderNameDialogProps) => {
    const intl = useIntl();
    const [name, setName] = useState(current);
    return (
        <FormDialog
            title={current ? 'app.rename-folder' : 'app.new-folder'}
            submit="common.save"
            disabled={!name.trim()}
            onClose={onClose}
            onSubmit={() => onName(name.trim())}
        >
            <TextField
                autoFocus
                fullWidth
                margin="dense"
                label={intl.formatMessage({ id: 'app.folder-name' })}
                value={name}
                onChange={(event) => setName(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 80 } }}
            />
        </FormDialog>
    );
};

type DeleteFolderDialogProps = { name: string; count: number; onClose: () => void; onDelete: () => void };

export const DeleteFolderDialog = ({ name, count, onClose, onDelete }: DeleteFolderDialogProps) => (
    <FormDialog title="app.delete-folder" submit="common.delete" danger onClose={onClose} onSubmit={onDelete}>
        <DialogContentText>
            <FormattedMessage id="app.delete-folder-description" values={{ name, count }} />
        </DialogContentText>
    </FormDialog>
);

type ChooseFolderDialogProps = {
    title: string;
    submit: string;
    folders: LocalFolder[];
    onClose: () => void;
    onFolder: (id: string) => void;
};

export const ChooseFolderDialog = ({ title, submit, folders, onClose, onFolder }: ChooseFolderDialogProps) => {
    const intl = useIntl();
    const [folderId, setFolderId] = useState(folders[0]?.id ?? '');
    return (
        <FormDialog
            title={title}
            submit={submit}
            disabled={!folderId}
            onClose={onClose}
            onSubmit={() => onFolder(folderId)}
        >
            <TextField
                select
                fullWidth
                margin="dense"
                label={intl.formatMessage({ id: 'app.choose-folder' })}
                value={folderId}
                onChange={(event) => setFolderId(event.target.value)}
            >
                {folders.map((folder) => (
                    <MenuItem key={folder.id} value={folder.id}>
                        {nameOfFolder(intl, folder)}
                    </MenuItem>
                ))}
            </TextField>
        </FormDialog>
    );
};
