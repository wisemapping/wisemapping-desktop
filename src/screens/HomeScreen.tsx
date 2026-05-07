import { useState, useMemo } from 'react';
import {
    Alert,
    AppBar,
    Box,
    Button,
    Card,
    CardActionArea,
    CardContent,
    CircularProgress,
    Container,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Grid,
    IconButton,
    InputAdornment,
    Menu,
    MenuItem,
    TextField,
    Toolbar,
    Tooltip,
    Typography,
} from '@mui/material';
import {
    Add as AddIcon,
    Brightness4,
    Brightness7,
    Logout as LogoutIcon,
    MoreVert as MoreVertIcon,
    Search as SearchIcon,
} from '@mui/icons-material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import type { MapInfo } from '../api/types';
import { useAuth } from '../auth/AuthContext';

interface HomeScreenProps {
    onOpenMindmap: (id: number) => void;
    isDarkMode: boolean;
    onToggleTheme: () => void;
}

const MAPS_KEY = ['maps'];

export default function HomeScreen({ onOpenMindmap, isDarkMode, onToggleTheme }: HomeScreenProps) {
    const { account, logout } = useAuth();
    const queryClient = useQueryClient();

    const mapsQuery = useQuery<MapInfo[], Error>({
        queryKey: MAPS_KEY,
        queryFn: () => apiClient.fetchAllMaps(),
    });

    const createMutation = useMutation({
        mutationFn: (title: string) => apiClient.createMap({ title }),
        onSuccess: (id) => {
            queryClient.invalidateQueries({ queryKey: MAPS_KEY });
            onOpenMindmap(id);
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => apiClient.deleteMap(id),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: MAPS_KEY }),
    });

    const [search, setSearch] = useState('');
    const [createOpen, setCreateOpen] = useState(false);
    const [newTitle, setNewTitle] = useState('New Mindmap');
    const [toDelete, setToDelete] = useState<MapInfo | null>(null);
    const [menuAnchor, setMenuAnchor] = useState<{ el: HTMLElement; map: MapInfo } | null>(null);

    const filtered = useMemo(() => {
        const list = mapsQuery.data ?? [];
        if (!search.trim()) return list;
        const q = search.toLowerCase();
        return list.filter((m) => m.title.toLowerCase().includes(q));
    }, [mapsQuery.data, search]);

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTitle.trim()) return;
        setCreateOpen(false);
        createMutation.mutate(newTitle.trim());
    };

    const confirmDelete = () => {
        if (!toDelete) return;
        deleteMutation.mutate(toDelete.id);
        setToDelete(null);
    };

    return (
        <Box sx={{ bgcolor: 'background.default', minHeight: '100vh' }}>
            <AppBar position="static" elevation={0}>
                <Toolbar>
                    <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 700, color: 'primary.main' }}>
                        WiseMapping
                    </Typography>
                    {account && (
                        <Typography variant="body2" sx={{ mr: 2, display: { xs: 'none', sm: 'block' } }}>
                            {account.email}
                        </Typography>
                    )}
                    <Tooltip title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
                        <IconButton onClick={onToggleTheme} color="inherit">
                            {isDarkMode ? <Brightness7 /> : <Brightness4 />}
                        </IconButton>
                    </Tooltip>
                    <Tooltip title="Sign out">
                        <IconButton onClick={() => logout()} color="inherit">
                            <LogoutIcon />
                        </IconButton>
                    </Tooltip>
                </Toolbar>
            </AppBar>

            <Container maxWidth="lg" sx={{ py: 3 }}>
                <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
                    <TextField
                        placeholder="Search mindmaps"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        size="small"
                        sx={{ flex: 1, minWidth: 240 }}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" />
                                </InputAdornment>
                            ),
                        }}
                    />
                    <Button
                        variant="contained"
                        startIcon={<AddIcon />}
                        onClick={() => {
                            setNewTitle('New Mindmap');
                            setCreateOpen(true);
                        }}
                    >
                        New
                    </Button>
                </Box>

                {mapsQuery.isLoading && (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                        <CircularProgress />
                    </Box>
                )}

                {mapsQuery.isError && (
                    <Alert severity="error" sx={{ mb: 2 }}>
                        Failed to load mindmaps: {mapsQuery.error.message}
                    </Alert>
                )}

                {mapsQuery.isSuccess && filtered.length === 0 && (
                    <Box sx={{ textAlign: 'center', py: 8 }}>
                        <Typography variant="h6" color="text.secondary">
                            {search ? 'No mindmaps match your search.' : 'No mindmaps yet — create your first one.'}
                        </Typography>
                    </Box>
                )}

                <Grid container spacing={2}>
                    {filtered.map((map) => (
                        <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} key={map.id}>
                            <Card>
                                <CardActionArea onClick={() => onOpenMindmap(map.id)}>
                                    <CardContent>
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                            <Typography variant="subtitle1" sx={{ fontWeight: 600, flex: 1, mr: 1 }} noWrap>
                                                {map.title}
                                            </Typography>
                                            <IconButton
                                                size="small"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    e.preventDefault();
                                                    setMenuAnchor({ el: e.currentTarget, map });
                                                }}
                                            >
                                                <MoreVertIcon fontSize="small" />
                                            </IconButton>
                                        </Box>
                                        <Typography variant="caption" color="text.secondary">
                                            Modified {new Date(map.lastModificationTime).toLocaleString()}
                                        </Typography>
                                    </CardContent>
                                </CardActionArea>
                            </Card>
                        </Grid>
                    ))}
                </Grid>
            </Container>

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

            <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth="xs">
                <form onSubmit={handleCreate}>
                    <DialogTitle>Create Mindmap</DialogTitle>
                    <DialogContent>
                        <TextField
                            autoFocus
                            fullWidth
                            label="Title"
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                            sx={{ mt: 1 }}
                        />
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
                        <Button type="submit" variant="contained" disabled={!newTitle.trim()}>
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
        </Box>
    );
}
