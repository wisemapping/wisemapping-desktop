import MoreVert from '@mui/icons-material/MoreVert';
import PeopleOutlined from '@mui/icons-material/PeopleOutlined';
import PublicOutlined from '@mui/icons-material/PublicOutlined';
import Star from '@mui/icons-material/Star';
import StarBorder from '@mui/icons-material/StarBorder';
import Box from '@mui/material/Box';
import CardActionArea from '@mui/material/CardActionArea';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Paper from '@mui/material/Paper';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useDate } from '@webapp/classes/app-i18n/dates';
import type { MapInfo } from '@webapp/classes/client';
import { useIntl } from 'react-intl';
import { startDragging } from './dragging';
import MapCover from './MapCover';
import { Cards } from './styled';

export type ViewMode = 'grid' | 'list';

type MapListProps = {
    maps: MapInfo[];
    view: ViewMode;
    onStar: (map: MapInfo) => void;
    onMenu: (map: MapInfo, anchor: HTMLElement) => void;
};

type ItemProps = Omit<MapListProps, 'maps' | 'view'> & { map: MapInfo };

/** `href` and not a click: it opens in another window with ⌘, as in the web app. */
const hrefOf = ({ id }: MapInfo): string => `/c/maps/${id}/edit`;

const Actions = ({ map, onStar, onMenu }: ItemProps) => {
    const intl = useIntl();
    return (
        <Box sx={{ display: 'flex', flexShrink: 0 }}>
            <IconButton
                size="small"
                onClick={() => onStar(map)}
                aria-pressed={map.starred}
                sx={{ color: map.starred ? 'warning.main' : 'text.secondary' }}
                aria-label={intl.formatMessage({ id: 'maps.tooltip-starred' })}
            >
                {map.starred ? <Star fontSize="small" /> : <StarBorder fontSize="small" />}
            </IconButton>
            <IconButton
                size="small"
                onClick={(event) => onMenu(map, event.currentTarget)}
                aria-label={intl.formatMessage({ id: 'map.more-actions' })}
            >
                <MoreVert fontSize="small" />
            </IconButton>
        </Box>
    );
};

const Details = ({ map }: { map: MapInfo }) => {
    const intl = useIntl();
    const date = useDate();
    const modified = date(map.lastModificationTime);
    return (
        <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="subtitle2" noWrap title={map.title}>
                {map.title}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'text.secondary' }}>
                {map.role !== 'owner' && (
                    <Tooltip title={intl.formatMessage({ id: 'maps.nav-shared' })}>
                        <PeopleOutlined sx={{ fontSize: 14 }} />
                    </Tooltip>
                )}
                {map.public && (
                    <Tooltip title={intl.formatMessage({ id: 'maps.nav-public' })}>
                        <PublicOutlined sx={{ fontSize: 14 }} />
                    </Tooltip>
                )}
                <Typography variant="caption" noWrap title={modified.format('lll')}>
                    {modified.fromNow()}
                </Typography>
            </Box>
        </Box>
    );
};

const Labels = ({ map }: { map: MapInfo }) =>
    map.labels.map(({ id, title, color }) => (
        <Chip key={id} size="small" label={title} variant="outlined" sx={{ borderColor: color, maxWidth: 140 }} />
    ));

const MapCard = (props: ItemProps) => {
    const { map } = props;
    return (
        <Paper
            component="li"
            elevation={0}
            sx={{ overflow: 'hidden', listStyle: 'none', border: 1, borderColor: 'divider' }}
        >
            <CardActionArea
                component="a"
                href={hrefOf(map)}
                aria-label={map.title}
                draggable
                onDragStart={(event) => startDragging(map, event)}
            >
                <MapCover map={map} />
            </CardActionArea>
            <Box sx={{ p: 1.5, pr: 0.5, display: 'flex', alignItems: 'flex-start' }}>
                <Details map={map} />
                <Actions {...props} />
            </Box>
            {map.labels.length > 0 && (
                <Box sx={{ px: 1.5, pb: 1.5, display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    <Labels map={map} />
                </Box>
            )}
        </Paper>
    );
};

const MapRow = (props: ItemProps) => {
    const { map } = props;
    return (
        <ListItem divider disablePadding sx={{ gap: 1, py: 0.5 }}>
            <Link
                href={hrefOf(map)}
                underline="none"
                draggable
                onDragStart={(event) => startDragging(map, event)}
                sx={{ flex: 1, minWidth: 0, color: 'text.primary', p: 1, display: 'flex', alignItems: 'center', gap: 1.5 }}
            >
                <MapCover map={map} small />
                <Details map={map} />
            </Link>
            <Labels map={map} />
            <Actions {...props} />
        </ListItem>
    );
};

const MapList = ({ maps, view, ...handlers }: MapListProps) =>
    view === 'grid' ? (
        <Cards as="ul" sx={{ p: 0, m: 0 }}>
            {maps.map((map) => (
                <MapCard key={map.id} map={map} {...handlers} />
            ))}
        </Cards>
    ) : (
        <List disablePadding>
            {maps.map((map) => (
                <MapRow key={map.id} map={map} {...handlers} />
            ))}
        </List>
    );

export default MapList;
