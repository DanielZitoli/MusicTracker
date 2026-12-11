import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useMemo, useRef, useState } from 'react';
import { useAppSelector } from '../../app/store';
import { planTagImport, readReply, type MergeMode, type Reply } from '../../domain/tagImport';
import type { PropertyId } from '../../domain/types';
import { readTagCsv } from '../../io/tagCsv';
import { selectCatalog } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';

const count = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
/** Long lists of problems show this many. */
const SHOWN = 6;

/** Take the tags from the CSV an AI assistant sent back. */
export function ImportTagsDialog({ onClose }: { onClose: () => void }) {
  const catalog = useAppSelector(selectCatalog);
  const user = useAppSelector((state) => state.user);
  const edit = useEditUser();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ filename: string; reply: Reply } | null>(null);
  const [mode, setMode] = useState<MergeMode>('fill');
  const [off, setOff] = useState<PropertyId[]>([]);

  const read = async (file: File | undefined) => {
    if (!file) return;
    try {
      const reply = readReply(readTagCsv(await file.text()), catalog, user);
      if (reply.columns.length === 0) {
        throw new Error('None of the columns match your properties. The file must keep the column names from the export.');
      }
      setLoaded({ filename: file.name, reply });
      setOff([]);
      setError(null);
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  const reply = loaded?.reply;
  const include = reply ? reply.columns.map((column) => column.propertyId).filter((id) => !off.includes(id)) : [];
  const plan = useMemo(
    () => (reply ? planTagImport(reply, user, mode, reply.columns.map((c) => c.propertyId).filter((id) => !off.includes(id))) : null),
    [reply, user, mode, off],
  );

  const apply = () => {
    if (!reply || !plan) return;
    const problem = edit(`Imported tags for ${count(plan.songsChanged, 'song')}`, (current) =>
      planTagImport(reply, current, mode, include).user,
    );
    if (problem) setError(problem);
    else onClose();
  };

  const name = (id: PropertyId) => user.properties[id]?.name ?? id;
  const problems = reply ? listProblems(reply, include, name) : [];

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" scroll="paper">
      <DialogTitle>Import Tags</DialogTitle>
      <DialogContent>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          hidden
          data-testid="tags-input"
          onChange={(event) => {
            void read(event.target.files?.[0]);
            event.target.value = ''; // so the same file can be picked again
          }}
        />
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}

          {!loaded || !reply || !plan ? (
            <Box
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                void read(event.dataTransfer.files[0]);
              }}
              sx={{ border: '2px dashed', borderColor: 'divider', borderRadius: 1, p: 5, textAlign: 'center' }}
            >
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                Drop the CSV file your AI assistant gave you here.
              </Typography>
              <Button variant="contained" onClick={() => input.current?.click()}>
                Choose file
              </Button>
            </Box>
          ) : (
            <>
              <Box>
                <Typography variant="h2" sx={{ fontSize: '1.25rem' }}>
                  {plan.songsChanged > 0 ? `${count(plan.songsChanged, 'song')} will change` : 'No songs will change'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  From {loaded.filename}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontWeight: 700 }}>Properties</Typography>
                {reply.columns.map(({ propertyId }) => (
                  <Box key={propertyId} sx={{ display: 'flex', alignItems: 'center' }}>
                    <FormControlLabel
                      sx={{ flex: 1, mr: 0 }}
                      label={name(propertyId)}
                      control={
                        <Checkbox
                          size="small"
                          checked={!off.includes(propertyId)}
                          onChange={(_event, on) =>
                            setOff((current) => (on ? current.filter((id) => id !== propertyId) : [...current, propertyId]))
                          }
                        />
                      }
                    />
                    <Typography color="text.secondary">
                      {off.includes(propertyId) ? 'not taken' : count(plan.perProperty[propertyId] ?? 0, 'song')}
                    </Typography>
                  </Box>
                ))}
              </Box>

              <Box>
                <Typography sx={{ fontWeight: 700 }}>If a song already has tags</Typography>
                <RadioGroup value={mode} onChange={(event) => setMode(event.target.value as MergeMode)}>
                  <FormControlLabel value="fill" control={<Radio size="small" />} label="Fill blanks only (keep what is there)" />
                  <FormControlLabel value="overwrite" control={<Radio size="small" />} label="Overwrite with the file's tags" />
                </RadioGroup>
                <Typography variant="body2" color="text.secondary">
                  Blank cells in the file never remove a tag.
                </Typography>
              </Box>

              {problems.length > 0 && (
                <Alert severity="warning" sx={{ '& ul': { m: 0, pl: 2.5 } }}>
                  <Typography sx={{ fontWeight: 700 }}>Skipped</Typography>
                  <ul>
                    {problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                </Alert>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="text" onClick={onClose}>
          Cancel
        </Button>
        {loaded && <Button onClick={() => input.current?.click()}>Choose another file</Button>}
        {loaded && (
          <Button variant="contained" disabled={!plan || plan.songsChanged === 0} onClick={apply}>
            Apply
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

/** What the file had that was set aside, for the properties that are being taken. */
function listProblems(reply: Reply, include: PropertyId[], name: (id: PropertyId) => string): string[] {
  const taken = new Set(include);
  const more = (items: string[]) =>
    items.length > SHOWN ? [...items.slice(0, SHOWN), `and ${items.length - SHOWN} more`] : items;

  const lines: string[] = [];
  if (reply.unmatched.length > 0) {
    const examples = reply.unmatched.slice(0, 3).map((row) => `"${row.label}"`).join(', ');
    lines.push(`${count(reply.unmatched.length, 'row')} matched no song, such as ${examples}.`);
  }
  lines.push(
    ...more(
      reply.unknown
        .filter((item) => taken.has(item.propertyId))
        .map((item) => `${name(item.propertyId)}: "${item.value}" is not in your list (${count(item.songs, 'song')}).`),
    ),
    ...more(
      reply.unreadable
        .filter((item) => taken.has(item.propertyId))
        .map((item) => `${name(item.propertyId)}, row ${item.row}: could not read "${item.text}".`),
    ),
  );
  if (reply.ignored.length > 0) lines.push(`Columns that are not properties: ${reply.ignored.join(', ')}.`);
  return lines;
}
