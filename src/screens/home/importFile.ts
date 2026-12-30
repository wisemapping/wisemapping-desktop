/** What the importers of the editor read. */
const TYPES = ['wxml', 'mm', 'mmx', 'xmind', 'mmap', 'opml'];
/** They are ZIP files. */
const BINARY = ['xmind', 'mmap'];

export const IMPORTED_TYPES = TYPES.map((type) => `.${type}`).join(',');

/** The XML of a map of WiseMapping, from a file of it or of another application. */
export const readMapFile = async (file: File, title: string, description: string): Promise<string> => {
    const type = file.name.split('.').pop()?.toLowerCase() ?? '';
    const content = BINARY.includes(type) ? await file.arrayBuffer() : await file.text();
    // With the editor, that the list of maps does not need.
    const { TextImporterFactory } = await import('@wisemapping/editor');
    return TextImporterFactory.create(type, content).import(title, description);
};
