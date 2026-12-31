import { useAppStore } from "../store/useAppStore";
import { STATUSES, UNSORTED } from "../lib/songs";
import type { Workspace } from "../types";
import { ReleasePage } from "./releases/ReleasePage";
import { ReleasesView } from "./releases/ReleasesView";

/** Releases: the list (or the dates), or one release's page. */
export function AlbumsView() {
  const album = useAppStore((s) => s.workspace.albums.find((a) => a.id === s.openAlbumId));
  return album ? <ReleasePage key={album.id} album={album} /> : <ReleasesView />;
}

/** Segmented bar: songs per pipeline stage, ordinal colors, 2px gaps. */
export function ProgressBar({ trackPaths, workspace, height = 10 }: { trackPaths: string[]; workspace: Workspace; height?: number }) {
  const segments = [{ id: undefined, ...UNSORTED }, ...STATUSES]
    .map((s) => ({ ...s, count: trackPaths.filter((p) => workspace.songs[p]?.status === s.id).length }))
    .filter((s) => s.count > 0);
  if (trackPaths.length === 0) return <div className="rounded-full bg-raised" style={{ height }} />;
  return (
    <div className="flex gap-[2px]" style={{ height }}>
      {segments.map((s, i) => (
        <div
          key={s.label}
          title={`${s.label}: ${s.count}`}
          style={{ flexGrow: s.count, background: s.color }}
          className={`${i === 0 ? "rounded-l-full" : ""} ${i === segments.length - 1 ? "rounded-r-full" : ""}`}
        />
      ))}
    </div>
  );
}
