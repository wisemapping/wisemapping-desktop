import type { MapInfo } from '@webapp/classes/client';
import { useState, type DragEvent } from 'react';

const TYPE = 'application/x-wisemapping-map';

export const startDragging = (map: MapInfo, event: DragEvent): void => {
    // The card is a link: without its address, which a drag to another app would take.
    event.dataTransfer.clearData();
    event.dataTransfer.setData(TYPE, map.id);
    event.dataTransfer.effectAllowed = 'copyMove';
};

export type DropTarget = {
    isOver: boolean;
    handlers: {
        onDragOver: (event: DragEvent) => void;
        onDragLeave: () => void;
        onDrop: (event: DragEvent) => void;
    };
};

/** Takes the maps that are dropped on it, by their id. */
export const useDropTarget = (onMap: (id: string) => void): DropTarget => {
    const [isOver, setIsOver] = useState(false);
    return {
        isOver,
        handlers: {
            onDragOver: (event) => {
                if (!event.dataTransfer.types.includes(TYPE)) return;
                event.preventDefault();
                setIsOver(true);
            },
            onDragLeave: () => setIsOver(false),
            onDrop: (event) => {
                setIsOver(false);
                const id = event.dataTransfer.getData(TYPE);
                if (!id) return;
                event.preventDefault();
                onMap(id);
            },
        },
    };
};
