import Box from '@mui/material/Box';
import ListItemButton from '@mui/material/ListItemButton';
import { alpha, styled } from '@mui/material/styles';

/** The sections next to the maps, in the colour of the drawer of the web app. */
export const SidePanel = styled(Box)(({ theme }) => ({
    width: 260,
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    borderRadius: '0 12px 12px 0',
    backgroundColor: theme.palette.primary.main,
    ...theme.applyStyles('dark', { backgroundColor: theme.palette.grey[900] }),
}));

/** The logo that reads on the panel: the one with dark text is for its light mode. */
export const Logo = styled('img')(({ theme }) => ({
    height: 32,
    alignSelf: 'flex-start',
    margin: theme.spacing(2.5, 2, 1.5),
}));

export const SectionButton = styled(ListItemButton, { shouldForwardProp: (prop) => prop !== 'isOver' })<{
    isOver: boolean;
}>(({ theme, isOver }) => ({
    minHeight: 44,
    margin: '2px 8px',
    borderRadius: 8,
    ...(isOver && { outline: `2px solid ${theme.palette.text.primary}` }),
    '& .MuiListItemIcon-root': { minWidth: 32, color: theme.palette.secondary.main },
    '& .MuiListItemIcon-root .MuiSvgIcon-root': { fontSize: 20 },
    '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: alpha(theme.palette.common.white, 0.35) },
    ...theme.applyStyles('dark', {
        '& .MuiListItemIcon-root': { color: theme.palette.text.secondary },
        '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: theme.palette.grey[800] },
    }),
}));

export const Page = styled(Box)({ height: '100%', display: 'flex' });

export const Bar = styled(Box)(({ theme }) => ({
    minHeight: 64,
    backgroundColor: theme.palette.background.paper,
    boxShadow: theme.shadows[1],
    marginBottom: theme.spacing(1),
    paddingInline: theme.spacing(2),
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
}));

/** The name of the section, and what filters its maps. */
export const Heading = styled(Box)(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    paddingBlock: theme.spacing(1, 2),
}));

export const Content = styled(Box)(({ theme }) => ({
    flex: 1,
    overflowY: 'auto',
    padding: theme.spacing(0, 2, 4),
    [theme.breakpoints.up('md')]: { paddingInline: theme.spacing(4) },
}));

export const Cards = styled(Box)(({ theme }) => ({
    display: 'grid',
    gap: theme.spacing(2),
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 230px), 1fr))',
}));

/** The place of the picture of a map, or of its first letter, in a colour that is always the same for it. */
export const Cover = styled(Box, { shouldForwardProp: (prop) => prop !== 'of' && prop !== 'small' })<{
    of: string;
    small: boolean;
}>(({ theme, of, small }) => {
    const { tints } = theme.palette.avatar;
    const hash = [...of].reduce((sum, char) => (sum * 31 + (char.codePointAt(0) ?? 0)) % 9973, 7);
    const tint = tints[hash % tints.length] ?? tints[0];
    return {
        // The one of PICTURE_SIZE.
        aspectRatio: '2 / 1',
        overflow: 'hidden',
        ...(small && { width: 80, flexShrink: 0, borderRadius: 4 }),
        display: 'grid',
        placeItems: 'center',
        fontSize: small ? 18 : 44,
        fontWeight: 700,
        userSelect: 'none',
        color: tint,
        backgroundColor: alpha(tint, 0.14),
    };
});

export const Picture = styled('img')({ display: 'block', width: '100%', height: '100%' });
