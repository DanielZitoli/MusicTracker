import AddIcon from '@mui/icons-material/AddRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAppSelector } from '../../app/store';
import { TreeEditor } from '../../components/TreeEditor';
import { GENRE_ID } from '../../domain/builtins';
import { createMeasure, measureWords, sortedMeasures } from '../../domain/measures';
import { createMood, moodRecipe, sortedMoods } from '../../domain/moods';
import type { PropertyDef } from '../../domain/types';
import { selectSongIds } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';
import { MoodsHelp } from './MoodsHelp';
import { NewPropertyDialog } from './NewPropertyDialog';
import { describeProperty } from './describe';

export function PropertiesPage() {
  const properties = useAppSelector((state) => state.user.properties);
  const moods = useAppSelector((state) => state.user.moods);
  const edit = useEditUser();
  const tags = useAppSelector((state) => state.user.tags);
  const songIds = useAppSelector(selectSongIds);
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);

  const cards = Object.values(properties)
    .filter((def) => def.id !== GENRE_ID)
    .sort((a, b) => a.name.localeCompare(b.name));
  const measures = useAppSelector((state) => state.user.similarityMeasures);
  const moodCards = sortedMoods(moods);
  const measureCards = sortedMeasures(measures);
  const addMood = () => {
    let id = '';
    const problem = edit('Added a mood', (user) => {
      const created = createMood(user);
      id = created.id;
      return created.user;
    });
    if (!problem) void navigate(`/properties/moods/${id}/edit`, { state: { isNew: true } });
  };
  const addMeasure = () => {
    let id = '';
    const problem = edit('Added a measure', (user) => {
      const created = createMeasure(user);
      id = created.id;
      return created.user;
    });
    if (!problem) void navigate(`/properties/measures/${id}/edit`, { state: { isNew: true } });
  };
  const tagged = (def: PropertyDef) => songIds.filter((id) => tags[id]?.[def.id] !== undefined).length;

  return (
    <Stack spacing={4}>
      <section>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1.5 }}>
          <Typography variant="h2">Moods</Typography>
          <MoodsHelp />
          <Button startIcon={<AddIcon />} onClick={addMood} sx={{ ml: 'auto' }}>
            New mood
          </Button>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 2 }}>
          {moodCards.map((mood) => (
            <Card key={mood.id}>
              <CardActionArea component={Link} to={`/properties/moods/${mood.id}`} sx={{ p: 2.5, height: '100%' }}>
                <Typography sx={{ fontWeight: 700 }}>{mood.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {moodRecipe(mood)}
                </Typography>
              </CardActionArea>
            </Card>
          ))}
        </Box>
      </section>

      <section>
        <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', mb: 1.5 }}>
          <Typography variant="h2">Genres</Typography>
          <Typography variant="body2" color="text.secondary">
            {properties[GENRE_ID] && `${tagged(properties[GENRE_ID]).toLocaleString()} songs tagged`}
          </Typography>
        </Box>
        <Card sx={{ p: 3 }}>
          <TreeEditor propertyId={GENRE_ID} />
        </Card>
      </section>

      <section>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Typography variant="h2">Filters</Typography>
          <Button startIcon={<AddIcon />} onClick={() => setAdding(true)}>
            New property
          </Button>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 2 }}>
          {cards.map((def) => (
            <Card key={def.id}>
              <CardActionArea component={Link} to={`/properties/${def.id}`} sx={{ p: 2.5, height: '100%' }}>
                <Typography sx={{ fontWeight: 700 }}>{def.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {describeProperty(def)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {tagged(def).toLocaleString()} songs tagged
                </Typography>
              </CardActionArea>
            </Card>
          ))}
        </Box>
      </section>

      <section>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Typography variant="h2">Similarity Measures</Typography>
          <Button startIcon={<AddIcon />} onClick={addMeasure}>
            New measure
          </Button>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 2 }}>
          {measureCards.map((measure) => (
            <Card key={measure.id}>
              <CardActionArea component={Link} to={`/properties/measures/${measure.id}`} sx={{ p: 2.5, height: '100%' }}>
                <Typography sx={{ fontWeight: 700 }}>{measure.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {measureWords(measure)}
                </Typography>
              </CardActionArea>
            </Card>
          ))}
        </Box>
        {measureCards.length === 0 && (
          <Typography color="text.secondary">
            A measure says what makes two songs alike, so a playlist can be ordered to flow from one song to the next.
          </Typography>
        )}
      </section>

      {adding && (
        <NewPropertyDialog onClose={() => setAdding(false)} onCreated={(id) => void navigate(`/properties/${id}/edit`)} />
      )}
    </Stack>
  );
}
