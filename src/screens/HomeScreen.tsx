import { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    FormControlLabel,
    Grid,
    IconButton,
    InputAdornment,
    InputBase,
    InputLabel,
    Link,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Menu,
    MenuItem,
    Paper,
    Select,
    Snackbar,
    TextField,
    Tooltip,
    Typography,
    useMediaQuery,
    useTheme,
} from '@mui/material';
import {
    AccountTreeRounded,
    Add as AddIcon,
    ArrowBackRounded as BackIcon,
    Brightness4,
    Brightness7,
    ChevronRightRounded as ChevronRightIcon,
    CloudRounded as CloudIcon,
    CreateNewFolderRounded as CreateFolderIcon,
    DeleteOutlineRounded as DeleteIcon,
    FavoriteRounded as FavoriteIcon,
    FolderRounded as FolderIcon,
    GridViewRounded as GridIcon,
    CloudUploadRounded as CloudUploadIcon,
    Logout as LogoutIcon,
    MoreVertRounded as MoreVertIcon,
    PeopleRounded as PeopleIcon,
    PrivacyTipRounded as PrivacyIcon,
    Schedule as ScheduleIcon,
    Search as SearchIcon,
    ViewListRounded as ListIcon,
    ViewSidebarRounded as ViewSidebarIcon,
} from '@mui/icons-material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api';
import type { MapInfo } from '../api';
import { useAuth } from '../auth/AuthContext';
import { localFolders, type LocalFolder } from '../persistence/localFolders';
import { localMapStore, type LocalMapMetadata } from '../persistence/localMapStore';
import type { MapRef } from '../persistence/MapRef';
import { isAnalyticsAvailable, track } from '../analytics/analytics';
import PrivacyDialog from '../analytics/PrivacyDialog';
import { accent } from '../theme';

interface HomeScreenProps {
    onOpenMindmap: (ref: MapRef) => void;
    isDarkMode: boolean;
    onToggleTheme: () => void;
}

type CloudSectionId = 'all' | 'recents' | 'shared' | 'favorites';
type Selection =
    | { kind: 'cloud'; id: CloudSectionId }
    | { kind: 'folder'; id: string };
type ViewMode = 'grid' | 'list';

const CLOUD_SECTIONS: { id: CloudSectionId; label: string; icon: React.ReactNode; color: string }[] = [
    { id: 'all', label: 'All Maps', icon: <FolderIcon />, color: accent.blue },
    { id: 'recents', label: 'Recents', icon: <ScheduleIcon />, color: accent.orange },
    { id: 'shared', label: 'Shared', icon: <PeopleIcon />, color: accent.blue },
    { id: 'favorites', label: 'Favorites', icon: <FavoriteIcon />, color: accent.red },
];

const CLOUD_TITLES: Record<CloudSectionId, string> = {
    all: 'All Maps',
    recents: 'Recents',
    shared: 'Shared',
    favorites: 'Favorites',
};

const selectionKey = (s: Selection) => `${s.kind}:${s.id}`;
const sameSelection = (a: Selection | null, b: Selection): boolean =>
    a !== null && selectionKey(a) === selectionKey(b);

const RECENTS_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const MAPS_KEY = ['maps'];

export default function HomeScreen({ onOpenMindmap, isDarkMode, onToggleTheme }: HomeScreenProps) {
    const theme = useTheme();
    const isWide = useMediaQuery(theme.breakpoints.up('md'));
    const { account, logout, isGuest, exitGuestMode } = useAuth();
    const queryClient = useQueryClient();

    const mapsQuery = useQuery<MapInfo[], Error>({
        queryKey: MAPS_KEY,
        queryFn: () => apiClient.fetchAllMaps(),
        enabled: !isGuest,
    });

    const createMutation = useMutation({
        mutationFn: ({ title, description }: { title: string; description?: string }) =>
            apiClient.createMap({ title, description }),
        onSuccess: (id) => {
            queryClient.invalidateQueries({ queryKey: MAPS_KEY });
            track('mindmap_create', { storage: 'cloud' });
            onOpenMindmap({ kind: 'cloud', id });
        },
        onError: (err) => {
            setToast({ message: `Create failed: ${(err as Error).message ?? err}`, severity: 'error' });
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => apiClient.deleteMap(id),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: MAPS_KEY });
            await queryClient.refetchQueries({ queryKey: MAPS_KEY });
            track('mindmap_delete', { storage: 'cloud' });
            setToast({ message: 'Mindmap deleted.', severity: 'success' });
        },
        onError: (err) => {
            console.error('Delete failed:', err);
            setToast({ message: `Delete failed: ${(err as Error).message ?? err}`, severity: 'error' });
        },
    });

    const deleteLocalMutation = useMutation({
        mutationFn: ({ folderId, mapId }: { folderId: string; mapId: string }) =>
            localMapStore.deleteMap(folderId, mapId),
        onSuccess: async (_data, vars) => {
            invalidateLocalCountsAndFolder(vars.folderId);
            await queryClient.refetchQueries({ queryKey: ['localMaps', vars.folderId] });
            await queryClient.refetchQueries({ queryKey: ['localFolderCounts'] });
            track('mindmap_delete', { storage: 'local' });
            setToast({ message: 'Local mindmap deleted.', severity: 'success' });
        },
        onError: (err) => {
            console.error('Local delete failed:', err);
            setToast({ message: `Local delete failed: ${(err as Error).message ?? err}`, severity: 'error' });
        },
    });

    const createLocalMutation = useMutation({
        mutationFn: ({ folderId, title }: { folderId: string; title: string }) =>
            localMapStore.createMap(folderId, title),
        onSuccess: (created) => {
            invalidateLocalCountsAndFolder(created.folderId);
            track('mindmap_create', { storage: 'local' });
            onOpenMindmap({ kind: 'local', folderId: created.folderId, mapId: created.id });
        },
    });

    const moveToCloudMutation = useMutation({
        mutationFn: async ({ folderId, mapId, title }: { folderId: string; mapId: string; title: string }) => {
            const xml = await localMapStore.loadMapXml(folderId, mapId);
            const newId = await apiClient.importMap({ title, content: xml });
            await localMapStore.deleteMap(folderId, mapId);
            return { newCloudId: newId, folderId };
        },
        onSuccess: (r) => {
            queryClient.invalidateQueries({ queryKey: MAPS_KEY });
            invalidateLocalCountsAndFolder(r.folderId);
            track('mindmap_move_to_cloud');
            setToast({ message: 'Moved to cloud.', severity: 'success' });
        },
        onError: (err) => {
            setToast({ message: `Move to cloud failed: ${(err as Error).message ?? err}`, severity: 'error' });
        },
    });

    const saveAsLocalMutation = useMutation({
        mutationFn: async ({ cloudId, folderId }: { cloudId: number; folderId: string }) => {
            const meta = (mapsQuery.data ?? []).find((m) => m.id === cloudId);
            const xml = await apiClient.loadMapXml(cloudId);
            const created = await localMapStore.createMap(folderId, meta?.title ?? 'Imported');
            // Overwrite the placeholder XML created by createMap with the real XML.
            await localMapStore.saveMapXml(folderId, created.id, xml);
            return created;
        },
        onSuccess: (created) => {
            invalidateLocalCountsAndFolder(created.folderId);
            track('mindmap_save_as_local');
            setToast({ message: 'Saved a copy locally.', severity: 'success' });
        },
        onError: (err) => {
            setToast({ message: `Save locally failed: ${(err as Error).message ?? err}`, severity: 'error' });
        },
    });

    const [toast, setToast] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);

    // Drag-and-drop: cards set a payload via dataTransfer; sidebar
    // rows are drop targets that route to the right mutation.
    const dragPayload = (kind: 'cloud' | 'local', data: object): string =>
        JSON.stringify({ kind, ...data });
    const readDragPayload = (e: React.DragEvent): { kind: 'cloud'; id: number } | { kind: 'local'; folderId: string; mapId: string; title: string } | null => {
        const raw =
            e.dataTransfer.getData('application/x-wisemapping-map') ||
            e.dataTransfer.getData('text/plain');
        if (!raw) return null;
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    };
    const [dropTarget, setDropTarget] = useState<string | null>(null);

    const handleDropOnFolder = (folderId: string, e: React.DragEvent) => {
        e.preventDefault();
        setDropTarget(null);
        const payload = readDragPayload(e);
        if (!payload || payload.kind !== 'cloud') return;
        saveAsLocalMutation.mutate({ cloudId: payload.id, folderId });
    };
    const handleDropOnCloud = (e: React.DragEvent) => {
        e.preventDefault();
        setDropTarget(null);
        const payload = readDragPayload(e);
        if (!payload || payload.kind !== 'local') return;
        moveToCloudMutation.mutate({
            folderId: payload.folderId,
            mapId: payload.mapId,
            title: payload.title,
        });
    };

    // On narrow screens (phone) the home shows the section list first; the
    // user drills down into a section, then can come back. On wide screens
    // (tablet / desktop) the sidebar is always visible.
    const [selection, setSelection] = useState<Selection | null>(
        isWide ? { kind: 'cloud', id: 'all' } : null,
    );
    const [view, setView] = useState<ViewMode>('grid');
    const [search, setSearch] = useState('');
    const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
        return localStorage.getItem('sidebar-open') !== 'false';
    });
    const toggleSidebar = () => {
        setSidebarOpen((prev) => {
            const next = !prev;
            localStorage.setItem('sidebar-open', String(next));
            return next;
        });
    };
    const [createOpen, setCreateOpen] = useState(false);
    const [newTitle, setNewTitle] = useState('New Mindmap');
    const [newDescription, setNewDescription] = useState('');
    const [newIsLocal, setNewIsLocal] = useState(false);
    const [newFolderId, setNewFolderId] = useState<string | null>(null);
    const [toDelete, setToDelete] = useState<MapInfo | null>(null);
    const [menuAnchor, setMenuAnchor] = useState<{ el: HTMLElement; map: MapInfo } | null>(null);

    // Local folders (POC: localStorage; maps inside aren't yet stored).
    const [folders, setFolders] = useState<LocalFolder[]>(() => localFolders.list());
    const [folderDialogOpen, setFolderDialogOpen] = useState(false);
    const [newFolderName, setNewFolderName] = useState('');
    const [folderToDelete, setFolderToDelete] = useState<LocalFolder | null>(null);
    const [privacyOpen, setPrivacyOpen] = useState(false);
    const [localMenuAnchor, setLocalMenuAnchor] = useState<{ el: HTMLElement; map: LocalMapMetadata } | null>(null);
    const [localToDelete, setLocalToDelete] = useState<LocalMapMetadata | null>(null);
    useEffect(() => localFolders.subscribe(setFolders), []);

    const activeFolderId = selection?.kind === 'folder' ? selection.id : null;
    const localMapsQuery = useQuery<LocalMapMetadata[], Error>({
        queryKey: ['localMaps', activeFolderId],
        queryFn: () => (activeFolderId ? localMapStore.listMaps(activeFolderId) : Promise.resolve([])),
        enabled: activeFolderId !== null,
    });

    // Per-folder map counts for the sidebar badges. Filesystem is the
    // source of truth (folders.mapIds is metadata-only, not maintained
    // through every CRUD path), so we list every folder's contents and
    // reduce to a count map. Invalidated by every mutation that mutates
    // any local file.
    const folderIds = folders.map((f) => f.id).join(',');
    const folderCountsQuery = useQuery<Record<string, number>, Error>({
        queryKey: ['localFolderCounts', folderIds],
        queryFn: async () => {
            const entries = await Promise.all(
                folders.map(async (f) => {
                    try {
                        const list = await localMapStore.listMaps(f.id);
                        return [f.id, list.length] as const;
                    } catch {
                        return [f.id, 0] as const;
                    }
                }),
            );
            return Object.fromEntries(entries);
        },
        enabled: folders.length > 0,
    });
    const folderCounts = folderCountsQuery.data ?? {};

    const invalidateLocalCountsAndFolder = (folderId: string) => {
        queryClient.invalidateQueries({ queryKey: ['localMaps', folderId] });
        queryClient.invalidateQueries({ queryKey: ['localFolderCounts'] });
    };

    const filteredLocalMaps = useMemo(() => {
        const list = localMapsQuery.data ?? [];
        if (!search.trim()) return list;
        const q = search.toLowerCase();
        return list.filter((m) => m.title.toLowerCase().includes(q));
    }, [localMapsQuery.data, search]);

    const cloudCounts = useMemo<Record<CloudSectionId, number>>(() => {
        if (isGuest) return { all: 0, recents: 0, shared: 0, favorites: 0 };
        const list = mapsQuery.data ?? [];
        const recentsCutoff = Date.now() - RECENTS_WINDOW_MS;
        return {
            all: list.length,
            recents: list.filter((m) => Date.parse(m.lastModificationTime) >= recentsCutoff).length,
            shared: list.filter((m) => m.role !== 'owner').length,
            favorites: list.filter((m) => m.starred).length,
        };
    }, [mapsQuery.data, isGuest]);

    const visibleMaps = useMemo<MapInfo[]>(() => {
        if (!selection) return [];
        // Local folders don't yet store maps — POC stub.
        if (selection.kind === 'folder') return [];

        let list = mapsQuery.data ?? [];
        const recentsCutoff = Date.now() - RECENTS_WINDOW_MS;
        if (selection.id === 'recents') list = list.filter((m) => Date.parse(m.lastModificationTime) >= recentsCutoff);
        if (selection.id === 'shared') list = list.filter((m) => m.role !== 'owner');
        if (selection.id === 'favorites') list = list.filter((m) => m.starred);
        if (search.trim()) {
            const q = search.toLowerCase();
            list = list.filter((m) => m.title.toLowerCase().includes(q));
        }
        return list;
    }, [mapsQuery.data, selection, search]);

    const selectionTitle = (() => {
        if (!selection) return '';
        if (selection.kind === 'cloud') return CLOUD_TITLES[selection.id];
        return folders.find((f) => f.id === selection.id)?.name ?? 'Folder';
    })();

    const handleAddFolder = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newFolderName.trim();
        if (!trimmed) return;
        try {
            const created = await localFolders.add(trimmed);
            setNewFolderName('');
            setFolderDialogOpen(false);
            if (isWide) setSelection({ kind: 'folder', id: created.id });
        } catch (err) {
            console.error('Failed to create local folder:', err);
        }
    };

    const confirmDeleteFolder = async () => {
        if (!folderToDelete) return;
        const id = folderToDelete.id;
        await localFolders.remove(id);
        // If the deleted folder was active, jump back to All Maps.
        if (selection?.kind === 'folder' && selection.id === id) {
            setSelection({ kind: 'cloud', id: 'all' });
        }
        setFolderToDelete(null);
    };

    const openCreateDialog = () => {
        setNewTitle('New Mindmap');
        setNewDescription('');
        // Defaults: if user is in a folder, "Local" is preselected pointing at
        // that folder. If they're on a cloud section, "Local" is off. Guests
        // get "Local" forced on (no cloud option available).
        const defaultLocal = isGuest || selection?.kind === 'folder';
        setNewIsLocal(defaultLocal);
        setNewFolderId(
            selection?.kind === 'folder' ? selection.id : (folders[0]?.id ?? null),
        );
        setCreateOpen(true);
    };

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        const title = newTitle.trim();
        const description = newDescription.trim();
        if (!title) return;

        if (newIsLocal) {
            if (!newFolderId) {
                setToast({
                    message: 'Create a local folder first, then try again.',
                    severity: 'error',
                });
                return;
            }
            setCreateOpen(false);
            createLocalMutation.mutate({ folderId: newFolderId, title });
            return;
        }

        setCreateOpen(false);
        createMutation.mutate({ title, description: description || undefined });
    };

    const confirmDelete = () => {
        if (!toDelete) return;
        deleteMutation.mutate(toDelete.id);
        setToDelete(null);
    };

    const confirmDeleteLocal = () => {
        if (!localToDelete) return;
        deleteLocalMutation.mutate({ folderId: localToDelete.folderId, mapId: localToDelete.id });
        setLocalToDelete(null);
    };

    if (mapsQuery.isLoading) {
        return (
            <Box sx={fullScreenCenterSx}>
                <CircularProgress />
            </Box>
        );
    }

    // Phone, no section selected: show the section list as a standalone screen.
    const showingSectionList = !isWide && selection === null;

    return (
        <Box sx={{ height: '100vh', display: 'flex', bgcolor: 'background.default', color: 'text.primary' }}>
            {/* Sidebar — wide screens only, collapsible */}
            {isWide && (
                <Sidebar
                    selection={selection}
                    onSelect={setSelection}
                    cloudCounts={cloudCounts}
                    folders={folders}
                    onAddFolder={() => {
                        setNewFolderName('');
                        setFolderDialogOpen(true);
                    }}
                    onDeleteFolder={(f) => setFolderToDelete(f)}
                    isDarkMode={isDarkMode}
                    onToggleTheme={onToggleTheme}
                    onLogout={() => logout()}
                    accountEmail={account?.email}
                    open={sidebarOpen}
                    onToggle={toggleSidebar}
                    dropTarget={dropTarget}
                    setDropTarget={setDropTarget}
                    onDropOnFolder={handleDropOnFolder}
                    onDropOnCloud={handleDropOnCloud}
                    isGuest={isGuest}
                    onSignIn={exitGuestMode}
                    onCloudClickWhileGuest={() =>
                        setToast({
                            message: 'Sign in to access cloud features.',
                            severity: 'error',
                        })
                    }
                    folderCounts={folderCounts}
                    showPrivacyButton={isAnalyticsAvailable()}
                    onOpenPrivacy={() => setPrivacyOpen(true)}
                />
            )}

            <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {/* Toolbar */}
                <Box
                    sx={{
                        height: 52,
                        px: 2,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                    }}
                >
                    {!isWide && selection !== null && (
                        <IconButton size="small" onClick={() => setSelection(null)} aria-label="Back">
                            <BackIcon />
                        </IconButton>
                    )}
                    {isWide && !sidebarOpen && (
                        <Tooltip title="Show sidebar">
                            <IconButton size="small" onClick={toggleSidebar} aria-label="Show sidebar">
                                <ViewSidebarIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    )}
                    <Box sx={{ flex: 1 }} />
                    {!showingSectionList && (
                        <>
                            <Tooltip title="New mindmap">
                                <IconButton size="small" onClick={openCreateDialog}>
                                    <AddIcon />
                                </IconButton>
                            </Tooltip>
                            {isWide && (
                                <Box sx={{ display: 'flex', borderRadius: 1.5, bgcolor: 'action.hover', p: 0.25, ml: 1 }}>
                                    <IconButton size="small" onClick={() => setView('grid')} sx={viewToggleSx(view === 'grid')}>
                                        <GridIcon fontSize="small" />
                                    </IconButton>
                                    <IconButton size="small" onClick={() => setView('list')} sx={viewToggleSx(view === 'list')}>
                                        <ListIcon fontSize="small" />
                                    </IconButton>
                                </Box>
                            )}
                            <Paper
                                elevation={0}
                                sx={{
                                    ml: 1,
                                    display: 'flex',
                                    alignItems: 'center',
                                    bgcolor: 'action.hover',
                                    borderRadius: 2,
                                    px: 1,
                                    width: { xs: 140, sm: 240 },
                                }}
                            >
                                <SearchIcon fontSize="small" sx={{ color: 'text.secondary', mr: 0.5 }} />
                                <InputBase
                                    placeholder="Search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    sx={{ flex: 1, fontSize: 14 }}
                                />
                            </Paper>
                        </>
                    )}
                    {showingSectionList && (
                        <>
                            <Tooltip title={isDarkMode ? 'Switch to light' : 'Switch to dark'}>
                                <IconButton size="small" onClick={onToggleTheme}>
                                    {isDarkMode ? <Brightness7 fontSize="small" /> : <Brightness4 fontSize="small" />}
                                </IconButton>
                            </Tooltip>
                            <Tooltip title="Sign out">
                                <IconButton size="small" onClick={() => logout()}>
                                    <LogoutIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        </>
                    )}
                </Box>

                {/* Content */}
                <Box sx={{ flex: 1, overflowY: 'auto', px: { xs: 2, sm: 3, md: 4 }, pb: 4 }}>
                    {showingSectionList ? (
                        <>
                            <Typography variant="h4" sx={{ mb: 1 }}>
                                Boards
                            </Typography>
                            {account && (
                                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                                    Signed in as {account.email}
                                </Typography>
                            )}
                            <SectionHeader
                                label="Local"
                                trailing={
                                    <Tooltip title="Add folder">
                                        <IconButton
                                            size="small"
                                            onClick={() => {
                                                setNewFolderName('');
                                                setFolderDialogOpen(true);
                                            }}
                                            aria-label="Add folder"
                                        >
                                            <CreateFolderIcon fontSize="small" />
                                        </IconButton>
                                    </Tooltip>
                                }
                            />
                            <List sx={{ bgcolor: 'background.paper', borderRadius: 2, p: 1, mb: 2 }}>
                                {folders.length === 0 ? (
                                    <Box sx={{ p: 2, color: 'text.secondary', textAlign: 'center' }}>
                                        <Typography variant="body2">No local folders yet.</Typography>
                                    </Box>
                                ) : (
                                    folders.map((f, i) => (
                                        <ListItemButton
                                            key={f.id}
                                            onClick={() => setSelection({ kind: 'folder', id: f.id })}
                                            sx={{
                                                mx: 0,
                                                borderRadius: 0,
                                                borderBottom: i < folders.length - 1 ? 1 : 0,
                                                borderColor: 'divider',
                                                py: 1.5,
                                            }}
                                        >
                                            <ListItemIcon sx={{ minWidth: 40 }}>
                                                <Box sx={iconChipSx(accent.purple)}>
                                                    <FolderIcon />
                                                </Box>
                                            </ListItemIcon>
                                            <ListItemText
                                                primary={f.name}
                                                primaryTypographyProps={{ fontSize: 16, fontWeight: 500 }}
                                            />
                                            <Typography variant="body2" color="text.secondary" sx={{ mr: 1 }}>
                                                {folderCounts[f.id] ?? 0}
                                            </Typography>
                                            <ChevronRightIcon sx={{ color: 'text.secondary' }} />
                                        </ListItemButton>
                                    ))
                                )}
                            </List>

                            <SectionHeader label="Cloud" />
                            {isGuest && (
                                <Alert severity="info" icon={false} sx={{ mb: 1 }}>
                                    Cloud sync is off — you&rsquo;re using WiseMapping offline.{' '}
                                    <Link
                                        component="button"
                                        type="button"
                                        onClick={() => exitGuestMode()}
                                        variant="body2"
                                    >
                                        Sign in
                                    </Link>
                                </Alert>
                            )}
                            <List sx={{ bgcolor: 'background.paper', borderRadius: 2, p: 1 }}>
                                {CLOUD_SECTIONS.map((s, i) => (
                                    <ListItemButton
                                        key={s.id}
                                        onClick={() =>
                                            isGuest
                                                ? setToast({ message: 'Sign in to access cloud features.', severity: 'error' })
                                                : setSelection({ kind: 'cloud', id: s.id })
                                        }
                                        disabled={isGuest}
                                        sx={{
                                            mx: 0,
                                            borderRadius: 0,
                                            borderBottom: i < CLOUD_SECTIONS.length - 1 ? 1 : 0,
                                            borderColor: 'divider',
                                            py: 1.5,
                                        }}
                                    >
                                        <ListItemIcon sx={{ minWidth: 40 }}>
                                            <Box sx={iconChipSx(s.color)}>{s.icon}</Box>
                                        </ListItemIcon>
                                        <ListItemText
                                            primary={s.label}
                                            primaryTypographyProps={{ fontSize: 16, fontWeight: 500 }}
                                        />
                                        <Typography variant="body2" color="text.secondary" sx={{ mr: 1 }}>
                                            {cloudCounts[s.id]}
                                        </Typography>
                                        <ChevronRightIcon sx={{ color: 'text.secondary' }} />
                                    </ListItemButton>
                                ))}
                            </List>
                        </>
                    ) : selection?.kind === 'folder' ? (
                        <>
                            <Typography variant="h4" sx={{ mb: 3 }}>
                                {selectionTitle}
                            </Typography>
                            {localMapsQuery.isError ? (
                                <Typography color="error">
                                    Failed to load local maps: {localMapsQuery.error.message}
                                </Typography>
                            ) : filteredLocalMaps.length === 0 ? (
                                <Box sx={{ textAlign: 'center', py: 8, color: 'text.secondary' }}>
                                    <Typography variant="h6" sx={{ fontWeight: 500 }}>
                                        {search
                                            ? 'No local maps match your search.'
                                            : 'No local maps yet — create one with the + button.'}
                                    </Typography>
                                </Box>
                            ) : (
                                <Grid container spacing={{ xs: 2, md: 3 }}>
                                    {filteredLocalMaps.map((map) => (
                                        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} key={map.id}>
                                            <LocalMapCard
                                                map={map}
                                                onOpen={() => onOpenMindmap({ kind: 'local', folderId: map.folderId, mapId: map.id })}
                                                onMenuClick={(el) => setLocalMenuAnchor({ el, map })}
                                                onDragStart={(e) => {
                                                    const data = dragPayload('local', {
                                                        folderId: map.folderId,
                                                        mapId: map.id,
                                                        title: map.title,
                                                    });
                                                    e.dataTransfer.setData('application/x-wisemapping-map', data);
                                                    e.dataTransfer.setData('text/plain', data);
                                                    e.dataTransfer.effectAllowed = 'copyMove';
                                                }}
                                            />
                                        </Grid>
                                    ))}
                                </Grid>
                            )}
                        </>
                    ) : (
                        <>
                            <Typography variant="h4" sx={{ mb: 3 }}>
                                {selectionTitle}
                            </Typography>
                            {mapsQuery.isError ? (
                                <Typography color="error">
                                    Failed to load mindmaps: {mapsQuery.error.message}
                                </Typography>
                            ) : visibleMaps.length === 0 ? (
                                <Box sx={{ textAlign: 'center', py: 8, color: 'text.secondary' }}>
                                    <Typography variant="h6" sx={{ fontWeight: 500 }}>
                                        {search
                                            ? 'No mindmaps match your search.'
                                            : selection?.kind === 'cloud' && (selection.id === 'shared' || selection.id === 'favorites')
                                                ? `Nothing in ${selectionTitle} yet.`
                                                : 'No mindmaps yet — create your first one.'}
                                    </Typography>
                                </Box>
                            ) : !isWide || view === 'grid' ? (
                                <Grid container spacing={{ xs: 2, md: 3 }}>
                                    {visibleMaps.map((map) => (
                                        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} key={map.id}>
                                            <MapCard
                                                map={map}
                                                onOpen={() => onOpenMindmap({ kind: 'cloud', id: map.id })}
                                                onMenuClick={(el) => setMenuAnchor({ el, map })}
                                                onDragStart={(e) => {
                                                    const data = dragPayload('cloud', { id: map.id });
                                                    e.dataTransfer.setData('application/x-wisemapping-map', data);
                                                    e.dataTransfer.setData('text/plain', data);
                                                    e.dataTransfer.effectAllowed = 'copy';
                                                }}
                                            />
                                        </Grid>
                                    ))}
                                </Grid>
                            ) : (
                                <List>
                                    {visibleMaps.map((map) => (
                                        <ListItemButton
                                            key={map.id}
                                            onClick={() => onOpenMindmap({ kind: 'cloud', id: map.id })}
                                            sx={{ borderRadius: 1, mb: 0.5 }}
                                        >
                                            <ListItemIcon sx={{ minWidth: 36 }}>
                                                <Box sx={iconChipSx(accent.blue)}>
                                                    <FolderIcon fontSize="small" />
                                                </Box>
                                            </ListItemIcon>
                                            <ListItemText
                                                primary={map.title}
                                                secondary={new Date(map.lastModificationTime).toLocaleString()}
                                                primaryTypographyProps={{ fontWeight: 500 }}
                                            />
                                            <IconButton
                                                size="small"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setMenuAnchor({ el: e.currentTarget, map });
                                                }}
                                            >
                                                <MoreVertIcon fontSize="small" />
                                            </IconButton>
                                        </ListItemButton>
                                    ))}
                                </List>
                            )}
                        </>
                    )}
                </Box>
            </Box>

            <Menu
                anchorEl={menuAnchor?.el ?? null}
                open={Boolean(menuAnchor)}
                onClose={() => setMenuAnchor(null)}
            >
                <MenuItem
                    onClick={() => {
                        if (menuAnchor) setToDelete(menuAnchor.map);
                        setMenuAnchor(null);
                    }}
                    sx={{ color: 'error.main' }}
                >
                    Delete
                </MenuItem>
            </Menu>

            <Menu
                anchorEl={localMenuAnchor?.el ?? null}
                open={Boolean(localMenuAnchor)}
                onClose={() => setLocalMenuAnchor(null)}
            >
                <MenuItem
                    onClick={() => {
                        if (localMenuAnchor) {
                            const m = localMenuAnchor.map;
                            moveToCloudMutation.mutate({ folderId: m.folderId, mapId: m.id, title: m.title });
                        }
                        setLocalMenuAnchor(null);
                    }}
                >
                    <ListItemIcon><CloudUploadIcon fontSize="small" /></ListItemIcon>
                    Move to Cloud
                </MenuItem>
                <MenuItem
                    onClick={() => {
                        if (localMenuAnchor) setLocalToDelete(localMenuAnchor.map);
                        setLocalMenuAnchor(null);
                    }}
                    sx={{ color: 'error.main' }}
                >
                    Delete
                </MenuItem>
            </Menu>

            <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth="xs">
                <form onSubmit={handleCreate}>
                    <DialogTitle>Create new mindmap</DialogTitle>
                    <DialogContent>
                        <TextField
                            autoFocus
                            fullWidth
                            label="Name"
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                            sx={{ mt: 1, mb: 2 }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <AccountTreeRounded sx={{ color: 'text.secondary' }} />
                                    </InputAdornment>
                                ),
                            }}
                        />
                        <TextField
                            fullWidth
                            multiline
                            rows={2}
                            label="Description (optional)"
                            value={newDescription}
                            onChange={(e) => setNewDescription(e.target.value)}
                            disabled={newIsLocal}
                            helperText={newIsLocal ? 'Description is only saved on cloud maps.' : ' '}
                            sx={{ mb: 2 }}
                        />
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={newIsLocal}
                                    onChange={(e) => setNewIsLocal(e.target.checked)}
                                    disabled={isGuest}
                                />
                            }
                            label="Save locally (this device only)"
                        />
                        {newIsLocal && (
                            <FormControl fullWidth sx={{ mt: 2 }} disabled={folders.length === 0}>
                                <InputLabel id="folder-select-label">Folder</InputLabel>
                                <Select
                                    labelId="folder-select-label"
                                    label="Folder"
                                    value={newFolderId ?? ''}
                                    onChange={(e) => setNewFolderId(e.target.value || null)}
                                >
                                    {folders.map((f) => (
                                        <MenuItem key={f.id} value={f.id}>
                                            {f.name}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        )}
                        {isGuest && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                                Guest mode — only local maps are available. Sign in to use the cloud.
                            </Typography>
                        )}
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={!newTitle.trim() || (newIsLocal && !newFolderId)}
                        >
                            Create
                        </Button>
                    </DialogActions>
                </form>
            </Dialog>

            <Dialog open={Boolean(toDelete)} onClose={() => setToDelete(null)} fullWidth maxWidth="xs">
                <DialogTitle>Delete mindmap?</DialogTitle>
                <DialogContent>
                    <Typography>
                        &ldquo;{toDelete?.title}&rdquo; will be permanently deleted.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setToDelete(null)}>Cancel</Button>
                    <Button onClick={confirmDelete} color="error" variant="contained">
                        Delete
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={Boolean(localToDelete)} onClose={() => setLocalToDelete(null)} fullWidth maxWidth="xs">
                <DialogTitle>Delete local mindmap?</DialogTitle>
                <DialogContent>
                    <Typography>
                        &ldquo;{localToDelete?.title}&rdquo; will be removed from this device.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setLocalToDelete(null)}>Cancel</Button>
                    <Button onClick={confirmDeleteLocal} color="error" variant="contained">
                        Delete
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={folderDialogOpen} onClose={() => setFolderDialogOpen(false)} fullWidth maxWidth="xs">
                <form onSubmit={handleAddFolder}>
                    <DialogTitle>New local folder</DialogTitle>
                    <DialogContent>
                        <TextField
                            autoFocus
                            fullWidth
                            label="Folder name"
                            value={newFolderName}
                            onChange={(e) => setNewFolderName(e.target.value)}
                            sx={{ mt: 1 }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <FolderIcon sx={{ color: 'text.secondary' }} />
                                    </InputAdornment>
                                ),
                            }}
                        />
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setFolderDialogOpen(false)}>Cancel</Button>
                        <Button type="submit" variant="contained" disabled={!newFolderName.trim()}>
                            Create folder
                        </Button>
                    </DialogActions>
                </form>
            </Dialog>

            <PrivacyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />

            <Snackbar
                open={Boolean(toast)}
                autoHideDuration={4000}
                onClose={() => setToast(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            >
                {toast ? (
                    <Alert onClose={() => setToast(null)} severity={toast.severity} variant="filled">
                        {toast.message}
                    </Alert>
                ) : undefined}
            </Snackbar>

            <Dialog open={Boolean(folderToDelete)} onClose={() => setFolderToDelete(null)} fullWidth maxWidth="xs">
                <DialogTitle>Delete folder?</DialogTitle>
                <DialogContent>
                    <Typography>
                        &ldquo;{folderToDelete?.name}&rdquo; and any local maps inside it will be removed.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setFolderToDelete(null)}>Cancel</Button>
                    <Button onClick={confirmDeleteFolder} color="error" variant="contained">
                        Delete
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}

function SectionHeader({ label, trailing }: { label: string; trailing?: React.ReactNode }) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 1, mb: 0.5 }}>
            <Typography
                variant="overline"
                sx={{ color: 'text.secondary', letterSpacing: '0.08em', fontWeight: 600 }}
            >
                {label}
            </Typography>
            {trailing}
        </Box>
    );
}

interface SidebarProps {
    selection: Selection | null;
    onSelect: (s: Selection) => void;
    cloudCounts: Record<CloudSectionId, number>;
    folders: LocalFolder[];
    onAddFolder: () => void;
    onDeleteFolder: (folder: LocalFolder) => void;
    isDarkMode: boolean;
    onToggleTheme: () => void;
    onLogout: () => void;
    accountEmail?: string;
    open: boolean;
    onToggle: () => void;
    dropTarget: string | null;
    setDropTarget: (id: string | null) => void;
    onDropOnFolder: (folderId: string, e: React.DragEvent) => void;
    onDropOnCloud: (e: React.DragEvent) => void;
    isGuest: boolean;
    onSignIn: () => void;
    onCloudClickWhileGuest: () => void;
    folderCounts: Record<string, number>;
    showPrivacyButton: boolean;
    onOpenPrivacy: () => void;
}

function Sidebar({
    selection,
    onSelect,
    cloudCounts,
    folders,
    onAddFolder,
    onDeleteFolder,
    isDarkMode,
    onToggleTheme,
    onLogout,
    accountEmail,
    open,
    onToggle,
    dropTarget,
    setDropTarget,
    onDropOnFolder,
    onDropOnCloud,
    isGuest,
    onSignIn,
    onCloudClickWhileGuest,
    folderCounts,
    showPrivacyButton,
    onOpenPrivacy,
}: SidebarProps) {
    const dropSx = (id: string) =>
        dropTarget === id
            ? { outline: 2, outlineColor: 'primary.main', outlineOffset: -2 }
            : undefined;
    return (
        <Box
            sx={{
                width: open ? 240 : 0,
                flexShrink: 0,
                borderRight: open ? 1 : 0,
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                transition: (theme) => theme.transitions.create(['width'], {
                    duration: theme.transitions.duration.shortest,
                }),
            }}
        >
            <Box sx={{ height: 52, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', px: 1 }}>
                <Tooltip title="Hide sidebar">
                    <IconButton size="small" onClick={onToggle} aria-label="Hide sidebar">
                        <ViewSidebarIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
            </Box>

            {/* LOCAL */}
            <Box sx={{ px: 2 }}>
                <SectionHeader
                    label="Local"
                    trailing={
                        <Tooltip title="Add folder">
                            <IconButton size="small" onClick={onAddFolder} aria-label="Add folder">
                                <CreateFolderIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    }
                />
            </Box>
            <List sx={{ pt: 0, pb: 0 }}>
                {folders.length === 0 ? (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 3, py: 1 }}>
                        No folders yet
                    </Typography>
                ) : (
                    folders.map((f) => {
                        const candidate: Selection = { kind: 'folder', id: f.id };
                        return (
                            <ListItemButton
                                key={f.id}
                                selected={sameSelection(selection, candidate)}
                                onClick={() => onSelect(candidate)}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'copy';
                                    setDropTarget(`folder:${f.id}`);
                                }}
                                onDragLeave={() => setDropTarget(null)}
                                onDrop={(e) => onDropOnFolder(f.id, e)}
                                sx={{ py: 0.75, ...dropSx(`folder:${f.id}`) }}
                            >
                                <ListItemIcon sx={{ minWidth: 36 }}>
                                    <Box sx={iconChipSx(accent.purple)}>
                                        <FolderIcon />
                                    </Box>
                                </ListItemIcon>
                                <ListItemText
                                    primary={f.name}
                                    primaryTypographyProps={{ fontSize: 14, fontWeight: 500 }}
                                />
                                <Typography variant="body2" color="text.secondary" sx={{ mr: 0.5 }}>
                                    {folderCounts[f.id] ?? 0}
                                </Typography>
                                <IconButton
                                    size="small"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onDeleteFolder(f);
                                    }}
                                    aria-label={`Delete ${f.name}`}
                                    sx={{ color: 'text.secondary', opacity: 0, '.MuiListItemButton-root:hover &': { opacity: 1 } }}
                                >
                                    <DeleteIcon fontSize="small" />
                                </IconButton>
                            </ListItemButton>
                        );
                    })
                )}
            </List>

            {/* Divider between LOCAL and CLOUD */}
            <Box sx={{ borderTop: 1, borderColor: 'divider', mx: 2, my: 1.5 }} />

            {/* CLOUD */}
            <Box sx={{ px: 2 }}>
                <SectionHeader
                    label="Cloud"
                    trailing={<CloudIcon sx={{ fontSize: 16, color: 'text.secondary' }} />}
                />
            </Box>
            <List sx={{ pt: 0, pb: 0 }}>
                {CLOUD_SECTIONS.map((s) => {
                    const candidate: Selection = { kind: 'cloud', id: s.id };
                    return (
                        <ListItemButton
                            key={s.id}
                            selected={sameSelection(selection, candidate)}
                            onClick={() => (isGuest ? onCloudClickWhileGuest() : onSelect(candidate))}
                            disabled={isGuest}
                            onDragOver={(e) => {
                                if (isGuest) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                setDropTarget(`cloud:${s.id}`);
                            }}
                            onDragLeave={() => setDropTarget(null)}
                            onDrop={(e) => {
                                if (isGuest) return;
                                onDropOnCloud(e);
                            }}
                            sx={{ py: 0.75, ...dropSx(`cloud:${s.id}`) }}
                        >
                            <ListItemIcon sx={{ minWidth: 36 }}>
                                <Box sx={iconChipSx(s.color)}>{s.icon}</Box>
                            </ListItemIcon>
                            <ListItemText
                                primary={s.label}
                                primaryTypographyProps={{ fontSize: 14, fontWeight: 500 }}
                            />
                            <Typography variant="body2" color="text.secondary">
                                {cloudCounts[s.id]}
                            </Typography>
                        </ListItemButton>
                    );
                })}
            </List>

            <Box sx={{ flex: 1 }} />
            <Box sx={{ p: 2 }}>
                {isGuest ? (
                    <>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                            Offline — no cloud sync.
                        </Typography>
                        <Button
                            onClick={onSignIn}
                            variant="contained"
                            size="small"
                            fullWidth
                            sx={{ mb: 1 }}
                        >
                            Sign in
                        </Button>
                        <Box sx={{ display: 'flex', gap: 0.5 }}>
                            <Tooltip title={isDarkMode ? 'Switch to light' : 'Switch to dark'}>
                                <IconButton size="small" onClick={onToggleTheme}>
                                    {isDarkMode ? <Brightness7 fontSize="small" /> : <Brightness4 fontSize="small" />}
                                </IconButton>
                            </Tooltip>
                            {showPrivacyButton && (
                                <Tooltip title="Privacy & analytics">
                                    <IconButton size="small" onClick={onOpenPrivacy}>
                                        <PrivacyIcon fontSize="small" />
                                    </IconButton>
                                </Tooltip>
                            )}
                        </Box>
                    </>
                ) : (
                    <>
                        {accountEmail && (
                            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', mb: 1 }}>
                                {accountEmail}
                            </Typography>
                        )}
                        <Box sx={{ display: 'flex', gap: 0.5 }}>
                            <Tooltip title={isDarkMode ? 'Switch to light' : 'Switch to dark'}>
                                <IconButton size="small" onClick={onToggleTheme}>
                                    {isDarkMode ? <Brightness7 fontSize="small" /> : <Brightness4 fontSize="small" />}
                                </IconButton>
                            </Tooltip>
                            {showPrivacyButton && (
                                <Tooltip title="Privacy & analytics">
                                    <IconButton size="small" onClick={onOpenPrivacy}>
                                        <PrivacyIcon fontSize="small" />
                                    </IconButton>
                                </Tooltip>
                            )}
                            <Tooltip title="Sign out">
                                <IconButton size="small" onClick={onLogout}>
                                    <LogoutIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        </Box>
                    </>
                )}
            </Box>
        </Box>
    );
}

interface MapCardProps {
    map: MapInfo;
    onOpen: () => void;
    onMenuClick: (anchor: HTMLElement) => void;
    onDragStart?: (e: React.DragEvent) => void;
}

function MapCard({ map, onOpen, onMenuClick, onDragStart }: MapCardProps) {
    const initial = map.title.charAt(0).toUpperCase() || '?';
    return (
        <Paper
            elevation={0}
            onClick={onOpen}
            draggable={Boolean(onDragStart)}
            onDragStart={onDragStart}
            sx={{
                cursor: 'pointer',
                overflow: 'hidden',
                position: 'relative',
                transition: 'transform 120ms ease',
                '&:hover': { transform: 'translateY(-2px)' },
            }}
        >
            <Box
                sx={{
                    height: 180,
                    bgcolor: '#ffffff',
                    color: '#c7c7cc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 64,
                    fontWeight: 700,
                    letterSpacing: '-0.02em',
                    fontFamily: 'inherit',
                    userSelect: 'none',
                }}
            >
                {initial}
            </Box>
            <Box sx={{ p: 1.75, pr: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
                    <Box sx={{ flex: 1, minWidth: 0, mr: 1 }}>
                        <Typography variant="subtitle1" noWrap sx={{ fontWeight: 600, fontSize: 15 }}>
                            {map.title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: 12 }}>
                            {new Date(map.lastModificationTime).toLocaleString(undefined, {
                                month: 'numeric',
                                day: 'numeric',
                                year: '2-digit',
                                hour: 'numeric',
                                minute: '2-digit',
                            })}
                        </Typography>
                    </Box>
                    <IconButton
                        size="small"
                        sx={{ color: 'text.secondary', mt: -0.25 }}
                        onClick={(e) => {
                            e.stopPropagation();
                            onMenuClick(e.currentTarget);
                        }}
                    >
                        <MoreVertIcon fontSize="small" />
                    </IconButton>
                </Box>
            </Box>
        </Paper>
    );
}

interface LocalMapCardProps {
    map: LocalMapMetadata;
    onOpen: () => void;
    onMenuClick: (anchor: HTMLElement) => void;
    onDragStart?: (e: React.DragEvent) => void;
}

function LocalMapCard({ map, onOpen, onMenuClick, onDragStart }: LocalMapCardProps) {
    const initial = map.title.charAt(0).toUpperCase() || '?';
    return (
        <Paper
            elevation={0}
            onClick={onOpen}
            draggable={Boolean(onDragStart)}
            onDragStart={onDragStart}
            sx={{
                cursor: 'pointer',
                overflow: 'hidden',
                position: 'relative',
                transition: 'transform 120ms ease',
                '&:hover': { transform: 'translateY(-2px)' },
            }}
        >
            <Box
                sx={{
                    height: 180,
                    bgcolor: '#ffffff',
                    color: '#c7c7cc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 64,
                    fontWeight: 700,
                    letterSpacing: '-0.02em',
                    fontFamily: 'inherit',
                    userSelect: 'none',
                }}
            >
                {initial}
            </Box>
            <Box sx={{ p: 1.75, pr: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
                    <Box sx={{ flex: 1, minWidth: 0, mr: 1 }}>
                        <Typography variant="subtitle1" noWrap sx={{ fontWeight: 600, fontSize: 15 }}>
                            {map.title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: 12 }}>
                            {map.modified
                                ? new Date(map.modified).toLocaleString(undefined, {
                                    month: 'numeric',
                                    day: 'numeric',
                                    year: '2-digit',
                                    hour: 'numeric',
                                    minute: '2-digit',
                                })
                                : 'Local'}
                        </Typography>
                    </Box>
                    <IconButton
                        size="small"
                        sx={{ color: 'text.secondary', mt: -0.25 }}
                        onClick={(e) => {
                            e.stopPropagation();
                            onMenuClick(e.currentTarget);
                        }}
                    >
                        <MoreVertIcon fontSize="small" />
                    </IconButton>
                </Box>
            </Box>
        </Paper>
    );
}

const fullScreenCenterSx = {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    height: '100vh',
    bgcolor: 'background.default',
};

const iconChipSx = (color: string) => ({
    width: 24,
    height: 24,
    borderRadius: 1,
    bgcolor: color,
    color: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    '& svg': { fontSize: 16 },
});

const viewToggleSx = (active: boolean) => ({
    borderRadius: 1,
    px: 1,
    py: 0.25,
    color: active ? 'text.primary' : 'text.secondary',
    bgcolor: active ? 'background.paper' : 'transparent',
    '&:hover': { bgcolor: active ? 'background.paper' : 'action.hover' },
});
