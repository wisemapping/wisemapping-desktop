import EditorLoadingSkeleton from '@wisemapping/editor/components/editor-loading-skeleton';
import CommonPage from '@webapp/components/common-page';
import { loader as mapLoader, type PageModeType } from '@webapp/components/editor-page/loader';
import { lazy, Suspense, useEffect } from 'react';
import {
    createBrowserRouter,
    Navigate,
    redirect,
    useLocation,
    useNavigate,
    useParams,
    useSearchParams,
    type LoaderFunction,
} from 'react-router';
import { guest } from './auth/guest';
import LoginScreen from './auth/LoginScreen';
import { isSignedIn } from './auth/session';
import { isLocalId } from './persistence/mapRef';
import { WEB_URL } from './platform/env';
import { openExternal } from './platform/links';
import AppLayout from './screens/AppLayout';
import ErrorScreen from './screens/ErrorScreen';
import HomeScreen from './screens/home';

const HOME = '/c/maps/';
const EditorPage = lazy(() => import('@webapp/components/editor-page'));
const LocalEditor = lazy(() => import('./screens/LocalEditor'));

const toLogin = (url: string): Response => {
    const { pathname, search } = new URL(url);
    return redirect(`/c/login?redirect=${encodeURIComponent(pathname + search)}`);
};

const homeLoader: LoaderFunction = ({ request }) => (guest.is() || isSignedIn() ? null : toLogin(request.url));

/** The maps of the cloud are loaded as the web app does. The editor reads those of this device. */
const mapLoaderFor = (mode: PageModeType): LoaderFunction => {
    const loadFromCloud = mapLoader(mode, true);
    return (args) => {
        if (isLocalId(args.params['id'] ?? '')) return null;
        return mode === 'view-public' || isSignedIn() ? loadFromCloud(args) : toLogin(args.request.url);
    };
};

const MapPage = ({ mode }: { mode: PageModeType }) => {
    const { id = '', hid } = useParams();
    const [searchParams] = useSearchParams();
    const zoom = searchParams.get('zoom');
    return (
        <Suspense fallback={<EditorLoadingSkeleton />}>
            {isLocalId(id) ? (
                <LocalEditor id={id} />
            ) : (
                <EditorPage
                    pageMode={mode}
                    mapId={id}
                    hid={hid ? Number.parseInt(hid) : undefined}
                    zoom={zoom ? Number.parseFloat(zoom) : undefined}
                />
            )}
        </Suspense>
    );
};

/** What only the web app has, such as its administration. */
const InBrowser = () => {
    const { pathname, search } = useLocation();
    const navigate = useNavigate();
    useEffect(() => {
        openExternal(`${WEB_URL}${pathname}${search}`);
        void navigate(HOME, { replace: true });
    }, [pathname, search, navigate]);
    return null;
};

const mapRoute = (path: string, mode: PageModeType) => ({
    path,
    loader: mapLoaderFor(mode),
    element: <MapPage mode={mode} />,
    errorElement: <ErrorScreen />,
    hydrateFallbackElement: <EditorLoadingSkeleton />,
});

/** The addresses are those of the web app, as its code goes from one page to another by them. */
export const createRouter = (): ReturnType<typeof createBrowserRouter> =>
    createBrowserRouter([
        {
            element: <AppLayout />,
            errorElement: (
                <AppLayout>
                    <ErrorScreen />
                </AppLayout>
            ),
            hydrateFallbackElement: <EditorLoadingSkeleton />,
            children: [
                { path: '/c/login', element: <LoginScreen /> },
                {
                    element: <CommonPage />,
                    children: [
                        { path: HOME, loader: homeLoader, element: <HomeScreen />, errorElement: <ErrorScreen /> },
                        mapRoute('/c/maps/:id/edit', 'edit'),
                        mapRoute('/c/maps/:id/print', 'view-private'),
                        mapRoute('/c/maps/:id/:hid/view', 'view-private'),
                        mapRoute('/c/maps/:id/public', 'view-public'),
                        mapRoute('/c/maps/:id/embed', 'view-public'),
                    ],
                },
                { path: '/c/admin/*', element: <InBrowser /> },
                { path: '*', element: <Navigate to={HOME} replace /> },
            ],
        },
    ]);
