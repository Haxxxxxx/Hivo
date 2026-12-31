-- Who does each Launch Kit step (V2 redesign: "Who does this step").
-- The song's owner can give a kit step (cover art, captions…) to a
-- crewmate; the crew board shows it. Stored on the shared song row as
-- {"<step id>": "<member's user id>"}; a step done by the owner has no
-- entry. Nullable on purpose: null means nobody was given anything, or a
-- row written by a Hivo from before this column, so old clients keep
-- working.
--
-- Only ids go in: no names, no notes, no file. Clients check the step ids
-- and show an entry only while that user is still a member, so nothing is
-- enforced here beyond the shape and a size cap.
--
-- Same rules as the other song details: only the owner writes it (the
-- songs_update policy), every member reads it.

alter table public.songs
  add column kit_assignees jsonb;

alter table public.songs
  add constraint songs_kit_assignees_shape
  check (kit_assignees is null or (jsonb_typeof(kit_assignees) = 'object' and pg_column_size(kit_assignees) <= 1024));

comment on column public.songs.kit_assignees is
  'Launch Kit steps the owner gave to a crewmate: {"step id": "user id"}; null = none or unknown (older client).';
