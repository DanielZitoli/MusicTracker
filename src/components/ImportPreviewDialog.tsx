import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { planImport, summarizeImport, type ImportChoices } from '../domain/importMerge';
import type { ParsedSource } from '../domain/importTypes';
import type { Catalog, SourceId } from '../domain/types';
import type { FileError } from '../io/exportify';

interface Props {
  catalog: Catalog;
  parsed: ParsedSource[];
  errors: FileError[];
  onCancel: () => void;
  onConfirm: (choices: ImportChoices) => void;
}

const count = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

export function ImportPreviewDialog({ catalog, parsed, errors, onCancel, onConfirm }: Props) {
  const plan = useMemo(() => planImport(catalog, parsed), [catalog, parsed]);
  const [replaces, setReplaces] = useState<ImportChoices['replaces']>({});
  const [remove, setRemove] = useState<SourceId[]>([]);

  const replaced = new Set(Object.values(replaces));
  const choices: ImportChoices = { replaces, remove: remove.filter((id) => !replaced.has(id)) };
  const summary = summarizeImport(catalog, plan.sources, choices);
  const kept = plan.absent.filter((source) => !replaced.has(source.id));
  const withSkipped = plan.sources.filter((source) => source.skipped.length > 0);

  const chooseReplaced = (fileKey: string, id: SourceId) => {
    setReplaces((current) => {
      const next = { ...current };
      if (id) next[fileKey] = id;
      else delete next[fileKey];
      return next;
    });
  };

  return (
    <Dialog open onClose={onCancel} fullWidth maxWidth="sm">
      <DialogTitle>Import preview</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5}>
          <Typography>
            {[
              count(summary.sources, 'source'),
              count(summary.rows, 'row'),
              count(summary.uniqueSongs, 'unique song'),
              `${summary.newSongs.toLocaleString()} new`,
              summary.localFiles > 0 && `${count(summary.localFiles, 'local file')} skipped`,
              summary.skipped > 0 && `${count(summary.skipped, 'row')} skipped`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Typography>

          {errors.map((error) => (
            <Alert key={error.filename} severity="warning">
              {error.filename}: {error.message}
            </Alert>
          ))}

          {plan.combinedNames.length > 0 && (
            <Alert severity="info">
              Several files are named {plan.combinedNames.join(', ')}. Their songs are merged into one source.
            </Alert>
          )}

          {plan.updated.length > 0 && (
            <Section title="Updated">
              {plan.updated.map((source) => (
                <Typography key={source.fileKey}>
                  {source.name} · {count(source.entries.length, 'song')}
                </Typography>
              ))}
            </Section>
          )}

          {plan.added.length > 0 && (
            <Section title="New">
              {plan.added.map((source) => (
                <Box key={source.fileKey} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                  <Typography sx={{ flex: 1, minWidth: 160 }}>
                    {source.name} · {count(source.entries.length, 'song')}
                  </Typography>
                  {plan.absent.length > 0 && (
                    <TextField
                      select
                      size="small"
                      value={replaces[source.fileKey] ?? ''}
                      onChange={(event) => chooseReplaced(source.fileKey, event.target.value)}
                      slotProps={{
                        select: { displayEmpty: true, inputProps: { 'aria-label': `How to add ${source.name}` } },
                      }}
                      sx={{ minWidth: 220 }}
                    >
                      <MenuItem value="">Add as a new source</MenuItem>
                      {plan.absent.map((existing) => (
                        <MenuItem
                          key={existing.id}
                          value={existing.id}
                          disabled={replaced.has(existing.id) && replaces[source.fileKey] !== existing.id}
                        >
                          This replaces {existing.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                </Box>
              ))}
            </Section>
          )}

          {kept.length > 0 && (
            <Section title="Not in this upload (kept unless you remove them)">
              {kept.map((source) => (
                <FormControlLabel
                  key={source.id}
                  label={`Remove ${source.name} · ${count(source.entries.length, 'song')}`}
                  control={
                    <Checkbox
                      checked={remove.includes(source.id)}
                      onChange={(_event, checked) =>
                        setRemove((ids) => (checked ? [...ids, source.id] : ids.filter((id) => id !== source.id)))
                      }
                    />
                  }
                />
              ))}
            </Section>
          )}

          {withSkipped.length > 0 && (
            <Section title="Skipped rows">
              <Box sx={{ maxHeight: 160, overflowY: 'auto' }}>
                {withSkipped.flatMap((source) =>
                  source.skipped.map((skip, index) => (
                    <Typography key={`${source.fileKey}-${index}`} variant="body2" color="text.secondary">
                      {source.name}, row {skip.row}: {skip.reason}
                    </Typography>
                  )),
                )}
              </Box>
            </Section>
          )}

          {summary.droppedSongs > 0 && (
            <Alert severity="warning">
              {count(summary.droppedSongs, 'song')} will leave your library because no source lists them any more.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="text" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="contained" onClick={() => onConfirm(choices)}>
          Import
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box>
      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
        {title}
      </Typography>
      <Stack spacing={1} sx={{ alignItems: 'flex-start', '& > div': { alignSelf: 'stretch' } }}>
        {children}
      </Stack>
    </Box>
  );
}
