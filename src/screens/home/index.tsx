import Add from '@mui/icons-material/Add';
import ArrowBack from '@mui/icons-material/ArrowBack';
import MenuIcon from '@mui/icons-material/Menu';
import GridView from '@mui/icons-material/GridView';
import Search from '@mui/icons-material/Search';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import ViewList from '@mui/icons-material/ViewList';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import visuallyHidden from '@mui/utils/visuallyHidden';
import { invoke } from '@tauri-apps/api/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ErrorInfo, Label, MapInfo } from '@webapp/classes/client';
import { ClientContext } from '@webapp/classes/provider/client-context';
import type { ActionType } from '@webapp/components/maps-page/action-chooser';
import ActionDispatcher from '@webapp/components/maps-page/action-dispatcher';
import { use, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useSearchParams } from 'react-router';
import { track, trackPageView } from '../../analytics/analytics';
import { useGuest } from '../../auth/guest';
import { messageOf } from '../../messageOf';
import { LocalClient } from '../../persistence/LocalClient';
import { DEFAULT_FOLDER_ID, localMapStore } from '../../persistence/localMapStore';
import { isLocalId, parseLocalId } from '../../persistence/mapRef';
import { platformKind } from '../../platform/env';
import { tell } from '../../toast';
import { ChooseFolderDialog, DeleteFolderDialog, FolderNameDialog } from './dialogs';
import Empty from './Empty';
import MapList, { type ViewMode } from './MapList';
import NewMapDialog from './NewMapDialog';
import MapMenu, { actionsOf, type MapAction } from './MapMenu';
import {
    fetchFolders,
    isThere,
    latestFirst,
    LOCAL_MAPS_KEY,
    mapsOf,
    moveToCloud,
    moveToFolder,
    saveOnDevice,
    search,
    type FolderWithMaps,
    type Selection,
} from './model';
import Sections, { nameOfFolder, nameOfSelection } from './Sections';
import { Bar, Content, Heading, Logo, Page, SidePanel } from './styled';
import Tools, { GuestNotice } from './Tools';
import { useOnline } from './useOnline';
import { useStored } from './useStored';

/** What is open over the list. */
type Open =
    | { kind: 'map-menu'; map: MapInfo; anchor: HTMLElement }
    | { kind: 'folder-menu'; folder: FolderWithMaps; anchor: HTMLElement }
    | { kind: 'new-map'; from: 'create' | 'import' }
    | { kind: 'web-dialog'; action: ActionType; mapId: string }
    | { kind: 'new-folder' }
    | { kind: 'rename-folder' | 'delete-folder'; folder: FolderWithMaps }
    | { kind: 'move-to-folder' | 'save-on-device'; map: MapInfo };

const NO_MAPS: MapInfo[] = [];
const NO_LABELS: Label[] = [];
const NO_FOLDERS: FolderWithMaps[] = [];
const MAPS_KEY = ['maps'];
const localClient = new LocalClient();

const HomeScreen = () => {
    const intl = useIntl();
    const theme = useTheme();
    const isGuest = useGuest();
    const client = use(ClientContext);
    const queryClient = useQueryClient();
    const isWide = useMediaQuery(theme.breakpoints.up('md'));
    const [searchParams, setSearchParams] = useSearchParams();
    const [stored, setStored] = useStored<Selection>('wisemapping.selection');
    const [view, setView] = useStored<ViewMode>('wisemapping.view');
    const [hidesSections, setHidesSections] = useStored<boolean>('wisemapping.hides-sections');
    const [text, setText] = useState('');
    const [open, setOpen] = useState<Open>();
    const close = (): void => setOpen(undefined);

    const cloud = useQuery<MapInfo[], ErrorInfo>({
        queryKey: MAPS_KEY,
        queryFn: () => client.fetchAllMaps(),
        enabled: !isGuest,
    });
    const labelsQuery = useQuery<Label[], ErrorInfo>({
        queryKey: ['labels'],
        queryFn: () => client.fetchLabels(),
        enabled: !isGuest,
    });
    // The files can change outside of the app.
    const local = useQuery({ queryKey: LOCAL_MAPS_KEY, queryFn: fetchFolders, staleTime: 0 });
    const isCloudReachable = useOnline() && !cloud.isError;
    const cloudMaps = cloud.data ?? NO_MAPS;
    const labels = labelsQuery.data ?? NO_LABELS;
    const folders = local.data ?? NO_FOLDERS;

    // A phone begins with the sections: there is no room for them next to the maps.
    const isReading = stored?.kind === 'folder' ? local.isPending : !isGuest && labelsQuery.isPending;
    const known = stored && (isReading || isThere(stored, { isGuest, folders, labels })) ? stored : undefined;
    const first: Selection = isGuest
        ? { kind: 'folder', folderId: folders[0]?.id ?? DEFAULT_FOLDER_ID }
        : { kind: 'cloud', section: 'all' };
    const selection = known ?? (isWide ? first : undefined);

    const isLoading = selection?.kind === 'folder' ? local.isPending : cloud.isPending;
    const error = selection?.kind === 'folder' ? local.error : cloud.error;
    const maps = useMemo(
        () => (selection ? latestFirst(search(mapsOf(selection, cloudMaps, folders), text)) : NO_MAPS),
        [selection, cloudMaps, folders, text],
    );

    const change = useMutation<void, unknown, { run: () => Promise<unknown>; done?: string }>({
        mutationFn: async ({ run }) => {
            await run();
        },
        onSuccess: (_result, { done }) => done && tell('success', done),
        onError: (failure) => {
            console.error('The change could not be made', failure);
            tell('error', intl.formatMessage({ id: 'app.action-failed' }, { error: messageOf(failure) }));
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: MAPS_KEY }),
    }).mutate;

    const move = (map: MapInfo, folderId?: string): void => {
        const moved = intl.formatMessage({ id: 'app.moved' }, { title: map.title });
        const copied = intl.formatMessage({ id: 'app.saved-on-device' }, { title: map.title });
        const isLocal = isLocalId(map.id);
        if (isLocal && folderId) {
            if (parseLocalId(map.id)?.folderId !== folderId) {
                change({ run: () => moveToFolder(map, folderId), done: moved });
            }
        } else if (isLocal) {
            track('mindmap_move_to_cloud');
            change({ run: () => moveToCloud(client, map), done: moved });
        } else if (folderId) {
            track('mindmap_save_as_local');
            change({ run: () => saveOnDevice(client, map, folderId), done: copied });
        }
    };

    const onDropMap = (mapId: string, folderId?: string): void => {
        const map = [...cloudMaps, ...folders.flatMap((folder) => folder.maps)].find(({ id }) => id === mapId);
        if (map) move(map, folderId);
    };

    const onMapAction = (map: MapInfo, action: MapAction): void => {
        if (action === 'move-to-cloud') {
            close();
            move(map);
        } else if (action === 'move-to-folder' || action === 'save-on-device') {
            setOpen({ kind: action, map });
        } else {
            setOpen({ kind: 'web-dialog', action, mapId: map.id });
        }
    };

    const onStar = (map: MapInfo): void => {
        const of = isLocalId(map.id) ? localClient : client;
        change({ run: () => of.updateStarred(map.id, !map.starred) });
    };

    useEffect(() => trackPageView(isGuest ? 'guest_home' : 'home'), [isGuest]);

    useEffect(() => {
        document.title = 'WiseMapping';
    }, []);

    // From the menu of the desktop, that may have been in another page.
    const asked = searchParams.get('action');
    useEffect(() => {
        if (asked === 'create' || asked === 'import') {
            setOpen({ kind: 'new-map', from: asked });
            setSearchParams({}, { replace: true });
        }
    }, [asked, setSearchParams]);

    const onPreviousMaps = useEffectEvent((count: number) => {
        if (count === 0) return;
        void queryClient.invalidateQueries({ queryKey: LOCAL_MAPS_KEY });
        tell('info', intl.formatMessage({ id: 'app.previous-maps' }, { count }));
    });
    useEffect(() => {
        if (platformKind() !== 'desktop') return;
        invoke<number>('import_electron_maps').then(onPreviousMaps, (failure: unknown) =>
            console.error('The maps of the previous desktop app could not be copied', failure),
        );
    }, []);

    const sections = (
        <Sections
            selection={selection}
            isGuest={isGuest}
            cloudMaps={cloudMaps}
            labels={labels}
            folders={folders}
            onSelect={setStored}
            onAddFolder={() => setOpen({ kind: 'new-folder' })}
            onFolderMenu={(folder, anchor) => setOpen({ kind: 'folder-menu', folder, anchor })}
            onDropMap={onDropMap}
        />
    );
    const showsSidebar = isWide && !hidesSections;
    const sidebarName = intl.formatMessage({ id: showsSidebar ? 'app.hide-sidebar' : 'app.show-sidebar' });
    const importName = intl.formatMessage({ id: 'action.import' });
    const newMapButton = (
        <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => setOpen({ kind: 'new-map', from: 'create' })}
            sx={{ flexShrink: 0 }}
        >
            <FormattedMessage id="action.new" />
        </Button>
    );

    return (
        <Page>
            {showsSidebar && (
                <SidePanel>
                    <Logo src={theme.logo} alt="WiseMapping" />
                    <Box sx={{ flex: 1, overflowY: 'auto' }}>{sections}</Box>
                    {isGuest && <GuestNotice />}
                </SidePanel>
            )}

            <Box component="main" sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <Bar>
                    {isWide ? (
                        <Tooltip title={sidebarName}>
                            <IconButton onClick={() => setHidesSections(showsSidebar)} aria-label={sidebarName}>
                                <MenuIcon />
                            </IconButton>
                        </Tooltip>
                    ) : selection ? (
                        <IconButton
                            onClick={() => setStored(undefined)}
                            aria-label={intl.formatMessage({ id: 'app.back-to-maps' })}
                        >
                            <ArrowBack />
                        </IconButton>
                    ) : (
                        <Box component="img" src={theme.logo} alt="WiseMapping" sx={{ height: 32 }} />
                    )}
                    {!isWide && <Box sx={{ flex: 1 }} />}
                    {newMapButton}
                    {isWide ? (
                        <Button
                            variant="outlined"
                            startIcon={<UploadFileOutlined />}
                            onClick={() => setOpen({ kind: 'new-map', from: 'import' })}
                        >
                            {importName}
                        </Button>
                    ) : (
                        <IconButton
                            onClick={() => setOpen({ kind: 'new-map', from: 'import' })}
                            aria-label={importName}
                        >
                            <UploadFileOutlined />
                        </IconButton>
                    )}
                    {isWide && (
                        <>
                            <Box sx={{ flex: 1 }} />
                            <Tools isGuest={isGuest} />
                        </>
                    )}
                </Bar>

                <Content>
                    <Heading>
                        <Typography
                            variant="h5"
                            component="h1"
                            noWrap
                            // On a phone the logo already says it.
                            sx={selection ? { flex: 1, fontWeight: 600 } : visuallyHidden}
                        >
                            {selection ? nameOfSelection(intl, selection, folders, labels) : 'WiseMapping'}
                        </Typography>
                        {selection && (
                            <TextField
                                type="search"
                                size="small"
                                value={text}
                                onChange={(event) => setText(event.target.value)}
                                placeholder={intl.formatMessage({ id: 'maps.search-action' })}
                                sx={{ width: { xs: 170, sm: 240 } }}
                                slotProps={{
                                    htmlInput: { 'aria-label': intl.formatMessage({ id: 'maps.search-label' }) },
                                    input: {
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <Search fontSize="small" />
                                            </InputAdornment>
                                        ),
                                    },
                                }}
                            />
                        )}
                        {selection && isWide && (
                            <ToggleButtonGroup
                                size="small"
                                exclusive
                                value={view ?? 'grid'}
                                onChange={(_event, next: ViewMode | null) => next && setView(next)}
                            >
                                <ToggleButton value="grid" aria-label={intl.formatMessage({ id: 'app.grid' })}>
                                    <GridView fontSize="small" />
                                </ToggleButton>
                                <ToggleButton value="list" aria-label={intl.formatMessage({ id: 'app.list' })}>
                                    <ViewList fontSize="small" />
                                </ToggleButton>
                            </ToggleButtonGroup>
                        )}
                    </Heading>
                    {!isGuest && !isCloudReachable && (
                        <Alert severity="warning" sx={{ mb: 2 }}>
                            <FormattedMessage id="app.cloud-unreachable" />
                        </Alert>
                    )}
                    {!selection ? (
                        <>
                            {sections}
                            {isGuest && <GuestNotice />}
                            <Box sx={{ p: 2 }}>
                                <Tools isGuest={isGuest} />
                            </Box>
                        </>
                    ) : isLoading ? (
                        <CircularProgress sx={{ display: 'block', mx: 'auto', my: 8 }} />
                    ) : error && maps.length === 0 ? (
                        <Alert severity="error">
                            <FormattedMessage id="maps.load-error" />
                        </Alert>
                    ) : maps.length === 0 ? (
                        <Empty
                            isSearch={!!text.trim()}
                            onCreate={() => setOpen({ kind: 'new-map', from: 'create' })}
                            onImport={() => setOpen({ kind: 'new-map', from: 'import' })}
                        />
                    ) : (
                        <MapList
                            maps={maps}
                            view={isWide ? (view ?? 'grid') : 'list'}
                            onStar={onStar}
                            onMenu={(map, anchor) => setOpen({ kind: 'map-menu', map, anchor })}
                        />
                    )}
                </Content>
            </Box>

            {open?.kind === 'map-menu' && (
                <MapMenu
                    anchor={open.anchor}
                    actions={actionsOf(open.map, { isGuest, folders: folders.length })}
                    onClose={close}
                    onAction={(action) => onMapAction(open.map, action)}
                />
            )}
            {open?.kind === 'new-map' && (
                <NewMapDialog
                    kind={open.from}
                    cloud={client}
                    isGuest={isGuest}
                    isCloudReachable={isCloudReachable}
                    folders={folders}
                    folderId={selection?.kind === 'folder' ? selection.folderId : undefined}
                    onClose={close}
                />
            )}
            {open?.kind === 'folder-menu' && (
                <Menu open anchorEl={open.anchor} onClose={close}>
                    <MenuItem onClick={() => setOpen({ kind: 'rename-folder', folder: open.folder })}>
                        <FormattedMessage id="app.rename-folder" />
                    </MenuItem>
                    <MenuItem onClick={() => setOpen({ kind: 'delete-folder', folder: open.folder })}>
                        <FormattedMessage id="app.delete-folder" />
                    </MenuItem>
                </Menu>
            )}
            {open?.kind === 'web-dialog' && (
                <ClientContext value={isLocalId(open.mapId) ? localClient : client}>
                    <ActionDispatcher
                        action={open.action}
                        mapsId={[open.mapId]}
                        onClose={() => {
                            close();
                            void queryClient.invalidateQueries({ queryKey: MAPS_KEY });
                        }}
                    />
                </ClientContext>
            )}
            {open?.kind === 'new-folder' && (
                <FolderNameDialog
                    onClose={close}
                    onName={(name) =>
                        change({
                            run: async () => {
                                const { id } = await localMapStore.addFolder(name);
                                await queryClient.invalidateQueries({ queryKey: LOCAL_MAPS_KEY });
                                setStored({ kind: 'folder', folderId: id });
                            },
                        })
                    }
                />
            )}
            {open?.kind === 'rename-folder' && (
                <FolderNameDialog
                    name={nameOfFolder(intl, open.folder)}
                    onClose={close}
                    onName={(name) => change({ run: () => localMapStore.renameFolder(open.folder.id, name) })}
                />
            )}
            {open?.kind === 'delete-folder' && (
                <DeleteFolderDialog
                    name={nameOfFolder(intl, open.folder)}
                    count={open.folder.maps.length}
                    onClose={close}
                    onDelete={() => change({ run: () => localMapStore.deleteFolder(open.folder.id) })}
                />
            )}
            {(open?.kind === 'move-to-folder' || open?.kind === 'save-on-device') && (
                <ChooseFolderDialog
                    title={`app.${open.kind}`}
                    submit={open.kind === 'move-to-folder' ? 'app.move' : 'common.save'}
                    folders={folders.filter(({ id }) => id !== parseLocalId(open.map.id)?.folderId)}
                    onClose={close}
                    onFolder={(folderId) => move(open.map, folderId)}
                />
            )}
        </Page>
    );
};

export default HomeScreen;
