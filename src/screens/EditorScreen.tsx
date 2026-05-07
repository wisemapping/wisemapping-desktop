import { useEffect, useMemo } from 'react';
import Editor, { useEditor } from '@wisemapping/editor';
import type { EditorRenderMode } from '@wisemapping/editor';
import { PersistenceManager } from '@wisemapping/mindplot';
import { Box, CircularProgress } from '@mui/material';
import { IntlProvider } from 'react-intl';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api';
import { useAuth } from '../auth/AuthContext';
import { MapInfoImpl } from '../persistence/MapInfoImpl';
import { MobilePersistenceManager } from '../persistence/MobilePersistenceManager';
import { LocalFilePersistenceManager } from '../persistence/LocalFilePersistenceManager';
import { localMapStore } from '../persistence/localMapStore';
import type { MapRef } from '../persistence/MapRef';

interface EditorScreenProps {
    mapRef: MapRef;
    onBack: () => void;
    isDarkMode: boolean;
}

class MobileThemeStorage {
    private listeners: ((variant: 'light' | 'dark') => void)[] = [];

    getThemeVariant(): 'light' | 'dark' {
        return (localStorage.getItem('theme-variant') as 'light' | 'dark') || 'light';
    }
    setThemeVariant(variant: 'light' | 'dark'): void {
        localStorage.setItem('theme-variant', variant);
        this.listeners.forEach((l) => l(variant));
    }
    subscribe(callback: (variant: 'light' | 'dark') => void): () => void {
        this.listeners.push(callback);
        return () => {
            this.listeners = this.listeners.filter((l) => l !== callback);
        };
    }
}
const themeStorage = new MobileThemeStorage();

interface ResolvedMap {
    id: string;
    title: string;
    creator: string;
    starred: boolean;
    persistenceManager: InstanceType<typeof PersistenceManager>;
}

export default function EditorScreen({ mapRef, onBack, isDarkMode }: EditorScreenProps) {
    const { account } = useAuth();

    useEffect(() => {
        themeStorage.setThemeVariant(isDarkMode ? 'dark' : 'light');
    }, [isDarkMode]);

    const queryKey =
        mapRef.kind === 'cloud'
            ? ['map', 'cloud', mapRef.id]
            : ['map', 'local', mapRef.folderId, mapRef.mapId];

    const mapQuery = useQuery<ResolvedMap, Error>({
        queryKey,
        queryFn: async () => {
            if (mapRef.kind === 'cloud') {
                const list = await apiClient.fetchAllMaps();
                const meta = list.find((m) => m.id === mapRef.id);
                if (!meta) throw new Error('Mindmap not found');
                return {
                    id: String(mapRef.id),
                    title: meta.title,
                    creator: account?.email ?? meta.createdBy ?? 'Unknown',
                    starred: meta.starred,
                    persistenceManager: new MobilePersistenceManager(apiClient),
                };
            }
            const all = await localMapStore.listMaps(mapRef.folderId);
            const meta = all.find((m) => m.id === mapRef.mapId);
            if (!meta) throw new Error('Local mindmap not found');
            return {
                id: mapRef.mapId,
                title: meta.title,
                creator: account?.email ?? 'Local',
                starred: false,
                persistenceManager: new LocalFilePersistenceManager(mapRef.folderId),
            };
        },
    });

    if (mapQuery.isLoading || !mapQuery.data) {
        return (
            <Box sx={loadingSx}>
                <CircularProgress />
            </Box>
        );
    }

    if (mapQuery.isError) {
        return (
            <Box sx={loadingSx}>
                <Box sx={{ textAlign: 'center' }}>
                    <p>Failed to load mindmap.</p>
                    <button onClick={onBack}>Go back</button>
                </Box>
            </Box>
        );
    }

    const resolved = mapQuery.data;
    const mapInfo = new MapInfoImpl(resolved.id, resolved.title, resolved.creator, false, resolved.starred);

    return (
        <EditorContent
            mapInfo={mapInfo}
            persistenceManager={resolved.persistenceManager}
            onBack={onBack}
        />
    );
}

interface EditorContentProps {
    mapInfo: MapInfoImpl;
    persistenceManager: InstanceType<typeof PersistenceManager>;
    onBack: () => void;
}

function EditorContent({ mapInfo, persistenceManager, onBack }: EditorContentProps) {
    const options = useMemo(
        () => ({
            mode: 'desktop' as EditorRenderMode,
            locale: 'en',
            enableKeyboardEvents: true,
            enableAppBar: true,
            saveOnLoad: false,
            zoom: 0.8,
        }),
        [],
    );

    const editor = useEditor({ mapInfo, options, persistenceManager });

    return (
        <IntlProvider
            locale="en"
            onError={(err) => {
                if (err.code === 'MISSING_TRANSLATION') return;
                console.error(err);
            }}
        >
            <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', bgcolor: 'background.default' }}>
                <Box sx={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
                    <div style={{ height: '100%', width: '100%' }}>
                        <Editor
                            config={editor}
                            onAction={async (action: string) => {
                                if (action === 'back') {
                                    onBack();
                                }
                            }}
                            themeVariantStorage={themeStorage}
                        />
                    </div>
                </Box>
            </Box>
        </IntlProvider>
    );
}

const loadingSx = {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    height: '100vh',
    bgcolor: 'background.default',
};
