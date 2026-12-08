import AccountCircleIcon from '@mui/icons-material/AccountCircleRounded';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import { useRef, useState } from 'react';
import { useStore } from 'react-redux';
import { useAppDispatch, useAppSelector, type RootState } from '../../app/store';
import { SCHEMA_VERSION, type LibraryFile } from '../../domain/types';
import { BACKUP_FILENAME, parseLibraryFile, serializeLibrary } from '../../io/libraryFile';
import { libraryLoaded } from '../../store/actions';

/** Backup for now; sign out joins it with accounts (milestone 6). */
export function AccountMenu() {
  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const ready = useAppSelector((state) => state.ui.status === 'ready');
  const input = useRef<HTMLInputElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [restoring, setRestoring] = useState<LibraryFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const download = () => {
    setAnchor(null);
    const { catalog, user } = store.getState();
    const blob = new Blob([serializeLibrary({ schemaVersion: SCHEMA_VERSION, catalog, user })], {
      type: 'application/json',
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = BACKUP_FILENAME;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const read = async (file: File) => {
    try {
      setRestoring(parseLibraryFile(await file.text()));
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  const restore = () => {
    if (restoring) dispatch(libraryLoaded(restoring));
    setRestoring(null);
  };

  return (
    <>
      <IconButton aria-label="Account menu" disabled={!ready} onClick={(event) => setAnchor(event.currentTarget)}>
        <AccountCircleIcon />
      </IconButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        <MenuItem onClick={download}>Download backup</MenuItem>
        <MenuItem
          onClick={() => {
            setAnchor(null);
            input.current?.click();
          }}
        >
          Restore from backup
        </MenuItem>
      </Menu>
      <input
        ref={input}
        type="file"
        accept=".json"
        hidden
        data-testid="restore-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void read(file);
          event.target.value = '';
        }}
      />

      <Dialog open={restoring !== null} onClose={() => setRestoring(null)}>
        <DialogTitle>Replace your library?</DialogTitle>
        <DialogContent>
          <Typography>
            The backup has {Object.keys(restoring?.catalog.songs ?? {}).length.toLocaleString()} songs. Restoring
            replaces your whole library, including tags and playlists. This cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="text" onClick={() => setRestoring(null)}>
            Cancel
          </Button>
          <Button variant="contained" onClick={restore}>
            Replace library
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={error !== null} onClose={() => setError(null)}>
        <DialogTitle>Could not restore</DialogTitle>
        <DialogContent>
          <Typography>{error}</Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="text" onClick={() => setError(null)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
