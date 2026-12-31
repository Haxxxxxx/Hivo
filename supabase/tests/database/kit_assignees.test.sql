-- Kit step assignees: nullable, an object only, owner-written, member-read, old clients unaffected.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select has_column('public', 'songs', 'kit_assignees', 'songs has kit_assignees');
select col_is_null('public', 'songs', 'kit_assignees', 'kit_assignees is nullable (older clients never send it)');

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'ana@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'ben@test.local');

create temp table ids (k text primary key, v text);
grant all on ids to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
insert into ids values ('crew', public.create_crew('Crew', 'Ana')::text);
insert into ids values ('code', public.create_invite((select v::uuid from ids where k = 'crew'), 5));

-- An older client's insert, without the column: still works, nobody assigned.
insert into public.songs (id, crew_id, title) values ('5b000000-0000-0000-0000-000000000001', (select v::uuid from ids where k = 'crew'), 'Old Client');
select is((select kit_assignees from public.songs where id = '5b000000-0000-0000-0000-000000000001'), null::jsonb, 'a row from an older client has no assignees');

-- The owner gives a step to a crewmate, and takes it back.
insert into public.songs (id, crew_id, title, kit_assignees) values
  ('5b000000-0000-0000-0000-000000000002', (select v::uuid from ids where k = 'crew'), 'New Client', '{"cover":"b0000000-0000-0000-0000-000000000002"}');
select is((select kit_assignees ->> 'cover' from public.songs where id = '5b000000-0000-0000-0000-000000000002'), 'b0000000-0000-0000-0000-000000000002', 'the owner gives the cover step to a crewmate');
select lives_ok($$ update public.songs set kit_assignees = null where id = '5b000000-0000-0000-0000-000000000001' $$, 'null is accepted');

-- Only an object, and a small one.
select throws_ok($$ update public.songs set kit_assignees = '["cover"]' where id = '5b000000-0000-0000-0000-000000000002' $$, '23514', null, 'an array is refused');
select throws_ok($$ update public.songs set kit_assignees = jsonb_build_object('cover', repeat('x', 4000)) where id = '5b000000-0000-0000-0000-000000000002' $$, '23514', null, 'an oversized value is refused');

-- A member reads it but can't change someone else's row.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select public.join_crew((select v from ids where k = 'code'), 'Ben');
select is((select kit_assignees ->> 'cover' from public.songs where id = '5b000000-0000-0000-0000-000000000002'), 'b0000000-0000-0000-0000-000000000002', 'a crewmate reads it');
update public.songs set kit_assignees = '{}' where id = '5b000000-0000-0000-0000-000000000002';
select is((select kit_assignees ->> 'cover' from public.songs where id = '5b000000-0000-0000-0000-000000000002'), 'b0000000-0000-0000-0000-000000000002', 'a crewmate cannot change it');

select * from finish();
rollback;
