import { useTheme } from '@mui/material/styles';
import { useQuery } from '@tanstack/react-query';
import Editor, { EditorLoadingSkeleton, useEditor, type EditorOptions } from '@wisemapping/editor';
import AppI18n from '@webapp/classes/app-i18n';
import type { MapMetadata } from '@webapp/classes/client';
import MapInfoImpl from '@webapp/classes/editor-map-info';
import { ClientContext } from '@webapp/classes/provider/client-context';
import { KeyboardContext } from '@webapp/classes/provider/keyboard-context';
import type { ActionType } from '@webapp/components/maps-page/action-chooser';
import ActionDispatcher from '@webapp/components/maps-page/action-dispatcher';
import { createThemeVariantStorage } from '@webapp/services/createThemeVariantStorage';
import { use, useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { useSearchParams } from 'react-router';
import { trackPageView } from '../analytics/analytics';
import { LocalClient } from '../persistence/LocalClient';
import { LocalFilePersistenceManager } from '../persistence/LocalFilePersistenceManager';
import ErrorScreen from './ErrorScreen';

const ZOOM = 0.8;
const client = new LocalClient();
const themeStorage = createThemeVariantStorage();

const LoadedEditor = ({ map }: { map: MapMetadata }) => {
    const intl = useIntl();
    const theme = useTheme();
    const [searchParams] = useSearchParams();
    const { hotkeyEnabled } = use(KeyboardContext);
    // Kept in the storage once the account is known: the client of this page has no account.
    const [locale] = useState(() => AppI18n.getUserLocale().code);
    const [action, setAction] = useState<ActionType>();

    // Made once: the editor loads the map again when it gets others.
    const [mapInfo] = useState(() => new MapInfoImpl(map.id, client, map.title, '', ZOOM, map.starred));
    const [persistenceManager] = useState(
        () => new LocalFilePersistenceManager(() => intl.formatMessage({ id: 'app.save-failed' })),
    );
    const options: EditorOptions = useMemo(
        () => ({ mode: 'desktop', locale, enableKeyboardEvents: hotkeyEnabled, enableAppBar: true, zoom: ZOOM }),
        [locale, hotkeyEnabled],
    );
    const config = useEditor({ mapInfo, options, persistenceManager });
    const { model } = config;

    useEffect(() => {
        trackPageView('local_editor');
        document.title = map.title;
    }, [map.title]);

    const onAction = async (next: ActionType): Promise<void> => {
        // The list is another page load: the map is in its file before it.
        if (next === 'back') await model?.flushPendingChangesOnce();
        setAction(next);
    };

    return (
        <>
            <Editor
                config={config}
                onAction={onAction}
                theme={theme}
                themeVariantStorage={themeStorage}
                initialSearchParams={searchParams}
            />
            {action && (
                <ActionDispatcher
                    action={action}
                    mapsId={[map.id]}
                    onClose={() => setAction(undefined)}
                    fromEditor
                    designer={model?.isMapLoadded() ? model.getDesigner() : undefined}
                />
            )}
        </>
    );
};

/** The editor on a map of this device. */
const LocalEditor = ({ id }: { id: string }) => {
    const { data: map, error } = useQuery({
        // Not the one of the dialogs: a change of the title does not open the map again.
        queryKey: ['local-map', id],
        queryFn: () => client.fetchMapMetadata(id),
        staleTime: Infinity,
        retry: false,
    });
    if (error) return <ErrorScreen error={error} />;
    return (
        // Its dialogs work on the maps of this device, also for who is signed in.
        <ClientContext value={client}>
            {map ? <LoadedEditor key={id} map={map} /> : <EditorLoadingSkeleton />}
        </ClientContext>
    );
};

export default LocalEditor;
