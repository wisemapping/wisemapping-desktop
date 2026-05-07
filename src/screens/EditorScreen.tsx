import { useEffect, useMemo } from 'react';
import Editor, { useEditor } from '@wisemapping/editor';
import type { EditorRenderMode } from '@wisemapping/editor';
import RestPersistenceManager from '@wisemapping/mindplot/src/components/RestPersistenceManager';
import { Box, CircularProgress } from '@mui/material';
import { IntlProvider } from 'react-intl';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { tokenStore } from '../auth/tokenStore';
import { useAuth } from '../auth/AuthContext';
import { MapInfoImpl } from '../persistence/MapInfoImpl';

interface EditorScreenProps {
    mindmapId: number;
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

export default function EditorScreen({ mindmapId, onBack, isDarkMode }: EditorScreenProps) {
    const { account } = useAuth();

    useEffect(() => {
        themeStorage.setThemeVariant(isDarkMode ? 'dark' : 'light');
    }, [isDarkMode]);

    const mapQuery = useQuery({
        queryKey: ['map', mindmapId],
        queryFn: async () => {
            const list = await apiClient.fetchAllMaps();
            const meta = list.find((m) => m.id === mindmapId);
            if (!meta) throw new Error('Mindmap not found');
            return meta;
        },
    });

    const persistenceManager = useMemo(() => {
        const base = apiClient.baseUrl;
        return new RestPersistenceManager({
            documentUrl: `${base}/api/restful/maps/{id}/document`,
            revertUrl: `${base}/api/restful/maps/{id}/history/{hid}`,
            lockUrl: `${base}/api/restful/maps/{id}/lock`,
            jwt: tokenStore.get() ?? undefined,
        });
    }, [mindmapId]);

    if (mapQuery.isLoading || !mapQuery.data) {
        return (
            <Box sx={loadingSx}>
                <CircularProgress />
            </Box>
        );
    }

    if (mapQuery.isError) {
        // Fall back: surface error and let the user go home.
        return (
            <Box sx={loadingSx}>
                <Box sx={{ textAlign: 'center' }}>
                    <p>Failed to load mindmap.</p>
                    <button onClick={onBack}>Go back</button>
                </Box>
            </Box>
        );
    }

    const meta = mapQuery.data;
    const mapInfo = new MapInfoImpl(
        String(mindmapId),
        meta.title,
        account?.email ?? meta.createdBy ?? 'Unknown',
        false,
        meta.starred,
    );

    return (
        <EditorContent mapInfo={mapInfo} persistenceManager={persistenceManager} onBack={onBack} />
    );
}

interface EditorContentProps {
    mapInfo: MapInfoImpl;
    persistenceManager: RestPersistenceManager;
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
                            onAction={async (action) => {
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
