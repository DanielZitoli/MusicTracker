import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import { useEffect } from 'react';
import { noticeClosed, redo, undo } from '../store/undo';
import { useAppDispatch, useAppSelector } from './store';

/** Text boxes keep their own undo. */
function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !['checkbox', 'radio', 'button'].includes(target.type);
  return target instanceof HTMLTextAreaElement || target.isContentEditable;
}

/** The snackbar after each change, and the undo/redo shortcuts. */
export function UndoBar() {
  const dispatch = useAppDispatch();
  const notice = useAppSelector((state) => state.history.notice);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z' || isTyping(event.target)) return;
      event.preventDefault();
      dispatch(event.shiftKey ? redo() : undo());
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);

  return (
    <Snackbar
      key={notice?.id}
      open={notice !== null}
      message={notice?.text}
      autoHideDuration={6000}
      onClose={(_event, reason) => {
        if (reason !== 'clickaway') dispatch(noticeClosed());
      }}
      action={
        notice && (
          <Button variant="text" color="inherit" onClick={() => dispatch(notice.action === 'undo' ? undo() : redo())}>
            {notice.action === 'undo' ? 'Undo' : 'Redo'}
          </Button>
        )
      }
    />
  );
}
