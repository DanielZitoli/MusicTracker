import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useMemo } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useAppSelector } from '../../app/store';
import { valueCounts } from '../../domain/tags';
import type { PropertyDef } from '../../domain/types';
import { selectSongIds } from '../../store/selectors';
import { describeProperty } from './describe';
import { TYPE_LABELS } from './NewPropertyDialog';

/** A property as it is used: its settings and, for a list, each choice with how many songs have it. */
export function PropertyPage() {
  const { propertyId } = useParams();
  const def = useAppSelector((state) => state.user.properties[propertyId ?? '']);
  // Genre is edited on the Properties tab itself. This also covers a property just deleted or undone.
  if (!def || def.type === 'tree') return <Navigate to="/properties" replace />;
  return <PropertyView key={def.id} def={def} />;
}

function PropertyView({ def }: { def: Exclude<PropertyDef, { type: 'tree' }> }) {
  const user = useAppSelector((state) => state.user);
  const songIds = useAppSelector(selectSongIds);
  const tagged = songIds.filter((id) => user.tags[id]?.[def.id] !== undefined).length;
  const counts = useMemo(() => (def.type === 'select' ? valueCounts(user, def.id, songIds) : null), [def, user, songIds]);

  return (
    <Stack spacing={3}>
      <Box>
        <Button variant="text" component={Link} to="/properties" startIcon={<ArrowBackIcon />}>
          Properties
        </Button>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h1">{def.name}</Typography>
          <Typography color="text.secondary">
            {TYPE_LABELS[def.type]} · {tagged.toLocaleString()} songs tagged
          </Typography>
        </Box>
        <Button component={Link} to={`/properties/${def.id}/edit`}>
          Edit
        </Button>
      </Box>

      <Card sx={{ p: 3 }}>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>Settings</Typography>
        {def.type === 'select' && (
          <Typography>{def.multi ? 'A song can have several choices.' : 'A song has one choice.'}</Typography>
        )}
        {def.type === 'number' && <Typography>{describeProperty(def)}</Typography>}
        {def.type === 'boolean' && <Typography>Songs are tagged Yes or No.</Typography>}
      </Card>

      {def.type === 'select' && (
        <Card sx={{ p: 3 }}>
          <Typography sx={{ fontWeight: 700, mb: 1 }}>Choices</Typography>
          {def.options.length === 0 && <Typography color="text.secondary">No choices yet. Edit to add some.</Typography>}
          {def.options.map((option) => (
            <Box key={option.id} sx={{ display: 'flex', gap: 1, maxWidth: 420 }}>
              <Typography sx={{ flex: 1 }}>{option.label}</Typography>
              <Typography color="text.secondary">{counts?.get(option.id) ?? 0}</Typography>
            </Box>
          ))}
        </Card>
      )}
    </Stack>
  );
}
