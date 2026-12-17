-- One-time catalog for a human pilot in the isolated Supabase Preview project.
-- Never run against production. Leaves the new season in SETUP, with no
-- invitations or votes; invitees and VOTING remain deliberate owner actions.
begin;

do $pilot$
declare
  preview_pilot constant uuid := 'b4603c94-629e-446d-b0c1-0a389d035911';
  season_name constant text := 'STAGING ONLY — Friends Reveal Pilot 2026';
  moods constant text[] := array['Afterglow','Concrete','Midnight','Static','Voltage','Northern','Chrome','Final'];
  motifs constant text[] := array['Circuit','Horizon','Signal','Frequency','Pressure','Pulse'];
  artists constant text[] := array['STAGING Artist A','STAGING Artist B','STAGING Artist C',
                                    'STAGING Artist D','STAGING Artist E','STAGING Artist F'];
  owner_id uuid;
  owner_nickname text;
  season_id uuid;
  title text;
  i integer;
begin
  if current_setting('transaction_isolation') <> 'read committed'
     or not exists (select 1 from public.seasons where id = preview_pilot)
     or to_regprocedure('public.get_reveal_dataset(uuid)') is null then
    raise exception 'Wrong target or missing Reveal migration; no pilot written';
  end if;
  if exists (select 1 from public.seasons where name = season_name) then
    raise exception 'Friends Preview season already exists; refusing a duplicate';
  end if;
  select s.created_by,m.nickname into owner_id,owner_nickname
  from public.seasons s join public.season_members m
    on m.season_id=s.id and m.user_id=s.created_by
  where s.id=preview_pilot and m.role='admin';
  if owner_id is null then raise exception 'Preview pilot owner is unavailable'; end if;
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub',owner_id::text,'role','authenticated')::text,true);
  season_id := public.create_season(season_name,2026,20,owner_nickname);
  for i in 1..48 loop
    title := 'STAGING ' || lpad(i::text,2,'0') || ' — ' || moods[((i-1)%8)+1]
             || ' ' || motifs[((i-1)/8)+1];
    perform public.add_track(season_id,title,array[artists[((i-1)/8)+1]]);
  end loop;
  raise notice 'Created Friends Preview season % in SETUP, with 48 fictional tracks and no invitations or votes',season_id;
end
$pilot$;

commit;
