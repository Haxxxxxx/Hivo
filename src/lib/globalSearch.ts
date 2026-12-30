// The search field in the menu: songs, releases and people by name, from
// anywhere in the app. Pure: the menu renders what this returns.
import type { Album, Person, ProjectInfo, Workspace } from "../types";

export interface SearchHits {
  songs: ProjectInfo[];
  releases: Album[];
  people: Person[];
}

/** How many of each kind the menu lists. */
export const SEARCH_LIMIT = 6;

const fold = (s: string) => s.normalize("NFC").toLowerCase();

/** Every word of the query is somewhere in the text, in any order. */
function matches(words: string[], text: string): boolean {
  const hay = fold(text);
  return words.every((w) => hay.includes(w));
}

/** Names that start with the query come before names that only contain it;
 * the order is otherwise the one given. */
function ranked<T>(items: T[], name: (item: T) => string, query: string, limit: number): T[] {
  const q = fold(query.trim());
  const first = items.filter((i) => fold(name(i)).startsWith(q));
  const rest = items.filter((i) => !fold(name(i)).startsWith(q));
  return [...first, ...rest].slice(0, limit);
}

/** What the query finds. A song by its name, its shared title or a tag; a
 * release by its title; a person by their name or an alias. Templates and
 * archived songs are left out, as in the song list. Empty for a blank query. */
export function searchAll(query: string, projects: ProjectInfo[], workspace: Workspace, limit = SEARCH_LIMIT): SearchHits {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return { songs: [], releases: [], people: [] };
  const songs = projects.filter((p) => {
    if (p.isTemplate) return false;
    const meta = workspace.songs[p.path];
    if (meta?.archived) return false;
    return matches(words, [p.name, meta?.shareTitle ?? "", ...(meta?.tags ?? []).map((t) => `#${t}`)].join(" "));
  });
  const releases = workspace.albums.filter((a) => matches(words, a.title));
  const people = workspace.people.filter((p) => matches(words, [p.name, ...p.aliases].join(" ")));
  return {
    songs: ranked(songs, (s) => s.name, query, limit),
    releases: ranked(releases, (a) => a.title, query, limit),
    people: ranked(people, (p) => p.name, query, limit),
  };
}

export function hitCount(hits: SearchHits): number {
  return hits.songs.length + hits.releases.length + hits.people.length;
}
