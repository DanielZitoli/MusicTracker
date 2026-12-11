import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Collapse from '@mui/material/Collapse';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { useAppSelector } from '../../app/store';
import { GENRE_ID, sortedProperties } from '../../domain/builtins';
import { defaultRoles, songsFor, tagTable, type ColumnRole, type SongChoice } from '../../domain/tagExport';
import type { PropertyId, SongId } from '../../domain/types';
import { downloadText } from '../../io/download';
import { TAG_CSV_FILENAME, tagCsvText } from '../../io/tagCsv';
import { buildTagPrompt } from '../../io/tagPrompt';
import { selectCatalog } from '../../store/selectors';

const ROLE_LABELS: Record<ColumnRole, string> = { none: 'Not included', reference: 'Reference only', fill: 'Fill in' };

const count = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

/** Download the tag CSV and copy the prompt that goes with it. */
export function ExportTagsDialog({ selectedIds, onClose }: { selectedIds: SongId[]; onClose: () => void }) {
  const catalog = useAppSelector(selectCatalog);
  const user = useAppSelector((state) => state.user);
  const properties = useMemo(() => sortedProperties(user), [user]);

  const [which, setWhich] = useState<SongChoice['kind']>(selectedIds.length > 0 ? 'selected' : 'all');
  const [missingId, setMissingId] = useState<PropertyId>(GENRE_ID);
  const [roles, setRoles] = useState(() => defaultRoles(user));
  const [suggestGenres, setSuggestGenres] = useState(false);
  const [extra, setExtra] = useState('');
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);

  const choice = (kind: SongChoice['kind']): SongChoice =>
    kind === 'selected'
      ? { kind, songIds: selectedIds }
      : kind === 'missing'
        ? { kind, propertyId: missingId }
        : { kind };
  const songCount = (kind: SongChoice['kind']) => songsFor(catalog, user, choice(kind)).length;
  const songIds = songsFor(catalog, user, choice(which));

  const genreFilled = roles[GENRE_ID] === 'fill';
  const prompt = buildTagPrompt(user, roles, { suggestGenres: suggestGenres && genreFilled, extra });

  const download = () => {
    downloadText(TAG_CSV_FILENAME, tagCsvText(tagTable(catalog, user, songIds, roles)), 'text/csv');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowPrompt(true); // The user can copy it by hand.
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" scroll="paper">
      <DialogTitle>Export Tags</DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ pt: 1 }}>
          <Box>
            <Typography sx={{ fontWeight: 700 }}>Songs</Typography>
            <RadioGroup value={which} onChange={(event) => setWhich(event.target.value as SongChoice['kind'])}>
              <FormControlLabel value="all" control={<Radio size="small" />} label={`All songs (${songCount('all').toLocaleString()})`} />
              <FormControlLabel
                value="selected"
                disabled={selectedIds.length === 0}
                control={<Radio size="small" />}
                label={
                  selectedIds.length === 0
                    ? 'Selected songs (select songs in the Song Bank first)'
                    : `Selected songs (${songCount('selected').toLocaleString()})`
                }
              />
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <FormControlLabel
                  value="missing"
                  control={<Radio size="small" />}
                  label={`Songs missing a property (${songCount('missing').toLocaleString()})`}
                  sx={{ mr: 0 }}
                />
                <TextField
                  select
                  size="small"
                  value={missingId}
                  onChange={(event) => {
                    setMissingId(event.target.value);
                    setWhich('missing');
                  }}
                  slotProps={{ select: { 'aria-label': 'Property' } as object }}
                  sx={{ minWidth: 140 }}
                >
                  {properties.map((def) => (
                    <MenuItem key={def.id} value={def.id}>
                      {def.name}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
            </RadioGroup>
          </Box>

          <Box>
            <Typography sx={{ fontWeight: 700 }}>Columns</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Reference columns show your tags for context. The assistant fills in the others.
            </Typography>
            <Stack spacing={1}>
              {properties.map((def) => (
                <Box key={def.id} sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Typography sx={{ flex: 1, minWidth: 0 }} noWrap>
                    {def.name}
                  </Typography>
                  <ToggleButtonGroup
                    exclusive
                    size="small"
                    aria-label={`${def.name} column`}
                    value={roles[def.id] ?? 'none'}
                    onChange={(_event, role: ColumnRole | null) => role && setRoles({ ...roles, [def.id]: role })}
                  >
                    {(Object.keys(ROLE_LABELS) as ColumnRole[]).map((role) => (
                      <ToggleButton key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </Box>
              ))}
            </Stack>
          </Box>

          <Box>
            <Typography sx={{ fontWeight: 700 }}>Prompt</Typography>
            <FormControlLabel
              disabled={!genreFilled}
              control={<Checkbox size="small" checked={suggestGenres && genreFilled} onChange={(_e, on) => setSuggestGenres(on)} />}
              label="Afterwards, suggest new subgenres and a better genre tree"
            />
            <TextField
              fullWidth
              multiline
              minRows={2}
              maxRows={6}
              size="small"
              label="Your own instructions (optional)"
              value={extra}
              onChange={(event) => setExtra(event.target.value)}
              sx={{ mt: 1 }}
            />
            <Button size="small" variant="text" onClick={() => setShowPrompt(!showPrompt)} sx={{ mt: 1 }}>
              {showPrompt ? 'Hide prompt' : 'Show prompt'}
            </Button>
            <Collapse in={showPrompt}>
              <TextField
                fullWidth
                multiline
                maxRows={10}
                size="small"
                value={prompt}
                slotProps={{ input: { readOnly: true }, htmlInput: { 'aria-label': 'Prompt' } }}
              />
            </Collapse>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="text" onClick={onClose}>
          Close
        </Button>
        <Button onClick={() => void copy()}>{copied ? 'Copied' : 'Copy prompt'}</Button>
        <Button variant="contained" disabled={songIds.length === 0} onClick={download}>
          {songIds.length === 0 ? 'No songs to export' : `Download CSV (${count(songIds.length, 'song')})`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
