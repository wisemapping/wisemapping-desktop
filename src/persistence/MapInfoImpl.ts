import type { MapInfo } from '@wisemapping/editor';

export class MapInfoImpl implements MapInfo {
    private id: string;
    private title: string;
    private creator: string;
    private locked: boolean;
    private starred: boolean;

    constructor(id: string, title: string, creator: string, locked: boolean, starred: boolean = false) {
        this.id = id;
        this.title = title;
        this.creator = creator;
        this.locked = locked;
        this.starred = starred;
    }

    getId(): string {
        return this.id;
    }

    getTitle(): string {
        return this.title;
    }

    isStarred(): Promise<boolean> {
        return Promise.resolve(this.starred);
    }

    setTitle(title: string): void {
        this.title = title;
    }

    async updateTitle(title: string): Promise<void> {
        this.title = title;
    }

    getCreator(): string {
        return this.creator;
    }

    isLocked(): boolean {
        return this.locked;
    }

    getLockedMessage(): string {
        return '';
    }

    getZoom(): number {
        return 1;
    }
}
