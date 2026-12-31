import { track } from '../analytics/analytics';

/**
 * What the web app measures, through the analytics of this app: only once the user agreed, and never
 * with what tells who the user is or which map it is. The web app sends the address of the page (it
 * has the id of the map) and an id made from the email: neither is sent from here.
 */
export const trackMindmapListAction = (action: string, category = 'mindmap_list', _label?: string): void =>
    track('map_action', { action, category });

export const trackToolbarAction = (action: string, _label?: string): void =>
    track('map_action', { action, category: 'toolbar' });

export const trackExport = (format: string, group: string): void => track('map_export', { format, group });

/** The screens of this app are told by its own router. */
export const trackPageView = (_page: string, _title: string): void => undefined;

/** The first change of a map since it was opened. */
export const trackMapEdited = (): void => track('map_edited');

/** The sign-ups and logins of the web pages: this app has its own login, which tells them. */
export const trackSignUp = (_method: string): void => undefined;

export const rememberLogin = (_method: string): void => undefined;

export const reportLogin = (_accountCreated: Date | undefined): void => undefined;

export const setAnalyticsUserEmail = (_email: string | undefined): Promise<void> => Promise.resolve();

export const clearAnalyticsUserId = (): void => undefined;
