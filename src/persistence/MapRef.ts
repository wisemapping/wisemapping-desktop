/**
 * Identifies a mindmap to open. Cloud maps live on the server (number ID
 * from wise-api). Local maps are .wxml files on disk, addressed by
 * folderId + mapId (string IDs from localMapStore).
 */
export type MapRef =
    | { kind: 'cloud'; id: number }
    | { kind: 'local'; folderId: string; mapId: string };
