import CloudDownloadOutlined from '@mui/icons-material/CloudDownloadOutlined';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import DriveFileMoveOutlined from '@mui/icons-material/DriveFileMoveOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import FileCopyOutlined from '@mui/icons-material/FileCopyOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import LabelOutlined from '@mui/icons-material/LabelOutlined';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import SaveAltOutlined from '@mui/icons-material/SaveAltOutlined';
import ShareOutlined from '@mui/icons-material/ShareOutlined';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import type { MapInfo } from '@webapp/classes/client';
import type { ActionType } from '@webapp/components/maps-page/action-chooser';
import type { ReactElement } from 'react';
import { FormattedMessage } from 'react-intl';
import { isLocalId } from '../../persistence/mapRef';

/** The actions of the web app on a map: a new one there does not compile here until it is decided. */
export type WebAction = Exclude<NonNullable<ActionType>, 'create' | 'import' | 'theme' | 'back'>;
export type OwnAction = 'move-to-cloud' | 'move-to-folder' | 'save-on-device';
export type MapAction = WebAction | OwnAction;

type Option = {
    text: string;
    icon: ReactElement;
    /** Whether a map of this device has it. */
    local: boolean;
    /** Whether a map of the cloud has it. */
    cloud: (map: MapInfo) => boolean;
};

const always = (): boolean => true;
const never = (): boolean => false;
const isOwner = ({ role }: MapInfo): boolean => role === 'owner';

const OPTIONS: Record<MapAction, Option> = {
    open: { text: 'action.open', icon: <DescriptionOutlined />, local: true, cloud: always },
    rename: { text: 'action.rename', icon: <EditOutlined />, local: true, cloud: isOwner },
    duplicate: { text: 'action.duplicate', icon: <FileCopyOutlined />, local: true, cloud: always },
    label: { text: 'action.label', icon: <LabelOutlined />, local: false, cloud: always },
    share: { text: 'action.share', icon: <ShareOutlined />, local: false, cloud: isOwner },
    export: { text: 'action.export', icon: <CloudDownloadOutlined />, local: true, cloud: always },
    print: { text: 'action.print', icon: <PrintOutlined />, local: false, cloud: always },
    'save-on-device': { text: 'app.save-on-device', icon: <SaveAltOutlined />, local: false, cloud: always },
    'move-to-folder': { text: 'app.move-to-folder', icon: <DriveFileMoveOutlined />, local: true, cloud: never },
    'move-to-cloud': { text: 'app.move-to-cloud', icon: <CloudUploadOutlined />, local: true, cloud: never },
    info: { text: 'action.info', icon: <InfoOutlined />, local: false, cloud: always },
    history: {
        text: 'action.history',
        icon: <HistoryOutlined />,
        local: false,
        cloud: ({ role }) => role !== 'viewer',
    },
    delete: { text: 'action.delete', icon: <DeleteOutlined />, local: true, cloud: always },
};

export const actionsOf = (map: MapInfo, { isGuest, folders }: { isGuest: boolean; folders: number }): MapAction[] =>
    (Object.keys(OPTIONS) as MapAction[]).filter((action) => {
        if (!isLocalId(map.id)) return OPTIONS[action].cloud(map);
        if (action === 'move-to-cloud') return !isGuest;
        if (action === 'move-to-folder') return folders > 1;
        return OPTIONS[action].local;
    });

type MapMenuProps = {
    anchor: HTMLElement;
    actions: MapAction[];
    onClose: () => void;
    onAction: (action: MapAction) => void;
};

const MapMenu = ({ anchor, actions, onClose, onAction }: MapMenuProps) => (
    <Menu open anchorEl={anchor} onClose={onClose}>
        {actions.map((action) => (
            <MenuItem key={action} onClick={() => onAction(action)}>
                <ListItemIcon>{OPTIONS[action].icon}</ListItemIcon>
                <FormattedMessage id={OPTIONS[action].text} />
            </MenuItem>
        ))}
    </Menu>
);

export default MapMenu;
