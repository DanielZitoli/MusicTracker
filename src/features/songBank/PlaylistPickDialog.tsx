import { useAppSelector } from '../../app/store';
import { PickDialog } from '../../components/dialogs';
import { addSongs, removeSongs, sortedPlaylists } from '../../domain/playlists';
import type { SongId } from '../../domain/types';
import { selectPlaylistResults } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';

const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'song' : 'songs'}`;

/** Asks which playlist, then adds the selected songs to it or removes them from it by hand. */
export function PlaylistPickDialog({ mode, songIds, onClose }: { mode: 'add' | 'remove'; songIds: SongId[]; onClose: () => void }) {
  const playlists = useAppSelector((state) => state.user.playlists);
  const results = useAppSelector(selectPlaylistResults);
  const edit = useEditUser();
  const adding = mode === 'add';

  return (
    <PickDialog
      title={`${adding ? 'Add' : 'Remove'} ${count(songIds.length)} ${adding ? 'to' : 'from'} a playlist`}
      confirmLabel={adding ? 'Add' : 'Remove'}
      label="Playlist"
      choices={sortedPlaylists(playlists).map((playlist) => ({ id: playlist.id, label: playlist.name }))}
      onClose={onClose}
      onSubmit={(id) => {
        const name = playlists[id]?.name ?? 'playlist';
        const byRules = results[id]?.byRules ?? new Set<SongId>();
        return edit(`${adding ? 'Added' : 'Removed'} ${count(songIds.length)} ${adding ? 'to' : 'from'} ${name}`, (user) =>
          adding ? addSongs(user, id, songIds, byRules) : removeSongs(user, id, songIds, byRules),
        );
      }}
    />
  );
}
