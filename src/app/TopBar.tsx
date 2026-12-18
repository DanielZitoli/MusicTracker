import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { Link, useLocation } from 'react-router';
import { AccountMenu } from '../features/auth/AccountMenu';
import { Logo } from './Logo';
import { TABS } from './routes';

export function TopBar() {
  const { pathname } = useLocation();
  const current = TABS.find((tab) => tab.path !== '/' && pathname.startsWith(tab.path))?.path ?? '/';

  return (
    <Box
      component="header"
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: (theme) => theme.zIndex.appBar,
        bgcolor: 'background.banner',
        borderBottom: 1,
        borderColor: 'divider',
        mb: 3,
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '1fr auto 1fr' },
        alignItems: 'center',
        justifyItems: { xs: 'center', md: 'stretch' },
        gap: 2,
        px: { xs: 2, md: 4 },
        py: 2,
      }}
    >
      <Logo />
      <Tabs value={current} variant="scrollable" scrollButtons={false} aria-label="Sections" sx={{ maxWidth: '100%' }}>
        {TABS.map((tab) => (
          <Tab key={tab.path} value={tab.path} label={tab.label} component={Link} to={tab.path} />
        ))}
      </Tabs>
      <Box sx={{ position: { xs: 'absolute', md: 'static' }, top: 12, right: 12, justifySelf: 'end' }}>
        <AccountMenu />
      </Box>
    </Box>
  );
}
