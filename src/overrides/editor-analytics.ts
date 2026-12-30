import { track } from '../analytics/analytics';

/** What the editor measures, through the analytics of this app: only once the user agreed. */
const trackAs =
    (category: string) =>
    (action: string, _label?: string): void =>
        track('editor_action', { action, category });

export const trackAppBarAction = trackAs('app_bar');
export const trackTopicStyleAction = trackAs('topic_style');
export const trackConnectionStyleAction = trackAs('connection_style');
export const trackFontFormatAction = trackAs('font_format');
export const trackRelationshipAction = trackAs('relationship');
export const trackCanvasAction = trackAs('canvas_style');
export const trackEditorPanelAction = trackAs('editor_panel');
export const trackEditorInteraction = trackAs('editor_interaction');
