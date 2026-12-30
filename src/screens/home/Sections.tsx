import CreateNewFolderOutlined from '@mui/icons-material/CreateNewFolderOutlined';
import CloudTwoTone from '@mui/icons-material/CloudTwoTone';
import FolderTwoTone from '@mui/icons-material/FolderTwoTone';
import LabelTwoTone from '@mui/icons-material/LabelTwoTone';
import MoreHoriz from '@mui/icons-material/MoreHoriz';
import PublicTwoTone from '@mui/icons-material/PublicTwoTone';
import ScheduleTwoTone from '@mui/icons-material/ScheduleTwoTone';
import ShareTwoTone from '@mui/icons-material/ShareTwoTone';
import StarTwoTone from '@mui/icons-material/StarTwoTone';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { Label as LabelInfo, MapInfo } from '@webapp/classes/client';
import type { ReactElement, ReactNode } from 'react';
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl';
import { ELECTRON_FOLDER_ID, type LocalFolder } from '../../persistence/localMapStore';
import { useDropTarget } from './dragging';
import { isInSection, type CloudSection, type FolderWithMaps, type Selection } from './model';
import { SectionButton } from './styled';

const CLOUD: Record<CloudSection, { text: string; icon: ReactElement }> = {
    all: { text: 'maps.nav-all', icon: <CloudTwoTone /> },
    recents: { text: 'app.recents', icon: <ScheduleTwoTone /> },
    shared: { text: 'maps.nav-shared', icon: <ShareTwoTone /> },
    starred: { text: 'maps.nav-starred', icon: <StarTwoTone /> },
    public: { text: 'maps.nav-public', icon: <PublicTwoTone /> },
};

export const nameOfFolder = (intl: IntlShape, { id, name }: LocalFolder): string =>
    name ?? (id === ELECTRON_FOLDER_ID ? 'WiseMapping Desktop' : intl.formatMessage({ id: 'maps.nav-onwned' }));

export const nameOfSelection = (
    intl: IntlShape,
    selection: Selection,
    folders: LocalFolder[],
    labels: LabelInfo[],
): string => {
    switch (selection.kind) {
        case 'cloud':
            return intl.formatMessage({ id: CLOUD[selection.section].text });
        case 'label':
            return labels.find(({ id }) => id === selection.labelId)?.title ?? '';
        case 'folder': {
            const folder = folders.find(({ id }) => id === selection.folderId);
            return folder ? nameOfFolder(intl, folder) : '';
        }
    }
};

type SectionProps = {
    icon: ReactElement;
    name: string;
    count: number;
    selected: boolean;
    onClick: () => void;
    onMap: (id: string) => void;
    trailing?: ReactNode;
};

const Section = ({ icon, name, count, selected, onClick, onMap, trailing }: SectionProps) => {
    const { isOver, handlers } = useDropTarget(onMap);
    return (
        <ListItem disablePadding secondaryAction={trailing}>
            <SectionButton selected={selected} onClick={onClick} {...handlers} isOver={isOver}>
                <ListItemIcon>{icon}</ListItemIcon>
                <ListItemText primary={name} slotProps={{ primary: { noWrap: true } }} />
                <Typography variant="body2" sx={{ opacity: 0.8, ml: 1 }}>
                    {count}
                </Typography>
            </SectionButton>
        </ListItem>
    );
};

const Header = ({ text, children }: { text: string; children?: ReactNode }) => (
    <Box sx={{ display: 'flex', alignItems: 'center', px: 2, minHeight: 36 }}>
        <Typography component="h2" variant="overline" sx={{ opacity: 0.8, flex: 1 }}>
            <FormattedMessage id={text} />
        </Typography>
        {children}
    </Box>
);

export type SectionsProps = {
    selection: Selection | undefined;
    isGuest: boolean;
    cloudMaps: MapInfo[];
    labels: LabelInfo[];
    folders: FolderWithMaps[];
    onSelect: (selection: Selection) => void;
    onAddFolder: () => void;
    onFolderMenu: (folder: FolderWithMaps, anchor: HTMLElement) => void;
    /** A map was dropped on a folder or, without one, on the cloud. */
    onDropMap: (mapId: string, folderId?: string) => void;
};

/** Where the maps are: on this device, by folder, and in the cloud. */
const Sections = (props: SectionsProps) => {
    const { selection, isGuest, cloudMaps, labels, folders, onSelect, onAddFolder, onFolderMenu, onDropMap } = props;
    const intl = useIntl();
    const newFolder = intl.formatMessage({ id: 'app.new-folder' });
    return (
        <Box component="nav">
            <Header text="app.on-this-device">
                <Tooltip title={newFolder}>
                    <IconButton size="small" onClick={onAddFolder} aria-label={newFolder}>
                        <CreateNewFolderOutlined fontSize="small" />
                    </IconButton>
                </Tooltip>
            </Header>
            <List disablePadding>
                {folders.map((folder) => {
                    const name = nameOfFolder(intl, folder);
                    return (
                        <Section
                            key={folder.id}
                            icon={<FolderTwoTone />}
                            name={name}
                            count={folder.maps.length}
                            selected={selection?.kind === 'folder' && selection.folderId === folder.id}
                            onClick={() => onSelect({ kind: 'folder', folderId: folder.id })}
                            onMap={(id) => onDropMap(id, folder.id)}
                            trailing={
                                <IconButton
                                    size="small"
                                    edge="end"
                                    onClick={(event) => onFolderMenu(folder, event.currentTarget)}
                                    aria-label={intl.formatMessage({ id: 'app.folder-options' }, { name })}
                                >
                                    <MoreHoriz fontSize="small" />
                                </IconButton>
                            }
                        />
                    );
                })}
            </List>
            {!isGuest && (
                <>
                    <Header text="app.cloud" />
                    <List disablePadding>
                        {(Object.keys(CLOUD) as CloudSection[]).map((section) => (
                            <Section
                                key={section}
                                {...CLOUD[section]}
                                name={intl.formatMessage({ id: CLOUD[section].text })}
                                count={cloudMaps.filter((map) => isInSection(map, section)).length}
                                selected={selection?.kind === 'cloud' && selection.section === section}
                                onClick={() => onSelect({ kind: 'cloud', section })}
                                onMap={(id) => onDropMap(id)}
                            />
                        ))}
                        {labels.map(({ id, title, color }) => (
                            <Section
                                key={id}
                                icon={<LabelTwoTone sx={{ color }} />}
                                name={title}
                                count={cloudMaps.filter((map) => map.labels.some((label) => label.id === id)).length}
                                selected={selection?.kind === 'label' && selection.labelId === id}
                                onClick={() => onSelect({ kind: 'label', labelId: id })}
                                onMap={(mapId) => onDropMap(mapId)}
                            />
                        ))}
                    </List>
                </>
            )}
        </Box>
    );
};

export default Sections;
