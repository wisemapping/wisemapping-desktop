import { useTheme } from '@mui/material/styles';
import { useQuery } from '@tanstack/react-query';
import type { MapInfo } from '@webapp/classes/client';
import { ClientContext } from '@webapp/classes/provider/client-context';
import { use, useEffect, useRef, useState } from 'react';
import { loadMapPicture, pictureKey } from './mapPicture';
import { Cover, Picture } from './styled';

/** What is about to be seen is read too, for it to be there when it is. */
const AHEAD = '200px';

/** True from the first time that it is seen. */
const useSeen = () => {
    const ref = useRef<HTMLDivElement>(null);
    const [seen, setSeen] = useState(false);
    useEffect(() => {
        if (!ref.current || seen) return undefined;
        const observer = new IntersectionObserver(
            (entries) => entries.some(({ isIntersecting }) => isIntersecting) && setSeen(true),
            { rootMargin: AHEAD },
        );
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [seen]);
    return { ref, seen };
};

/** A picture of the map, or its first letter when there is none: it is too big, or there is no connection. */
const MapCover = ({ map, small = false }: { map: MapInfo; small?: boolean }) => {
    const { mode } = useTheme().palette;
    const client = use(ClientContext);
    const { ref, seen } = useSeen();
    const { data: picture, isPending } = useQuery({
        queryKey: pictureKey(map, mode),
        queryFn: ({ signal }) => loadMapPicture(map, client, mode, signal),
        enabled: seen,
        staleTime: Infinity,
        retry: false,
        // It is not the default with `networkMode: 'always'`. Only those that failed are asked for again.
        refetchOnReconnect: true,
    });
    return (
        <Cover ref={ref} aria-hidden of={map.id} small={small}>
            {picture ? (
                <Picture src={picture} alt="" draggable={false} />
            ) : (
                !isPending && ([...map.title][0]?.toUpperCase() ?? '?')
            )}
        </Cover>
    );
};

export default MapCover;
