-- One-time fixture for the isolated Supabase Preview project only.
-- Never run against production. Creates its own fictional users, catalog,
-- audited votes, and REVEAL season; it never reads or changes existing ballots.
-- The known Preview pilot season is a fail-closed target guard.
begin;

do $fixture$
declare
  preview_pilot constant uuid := 'b4603c94-629e-446d-b0c1-0a389d035911';
  season_name constant text := 'STAGING ONLY — Reveal fixture 2026';
  moods constant text[] := array['Afterglow','Concrete','Midnight','Static','Voltage','Northern','Chrome','Final'];
  motifs constant text[] := array['Circuit','Horizon','Signal','Frequency','Pressure','Pulse'];
  artists constant text[] := array['STAGING Artist A','STAGING Artist B','STAGING Artist C',
                                    'STAGING Artist D','STAGING Artist E','STAGING Artist F'];
  user_ids uuid[] := array[]::uuid[];
  track_ids uuid[] := array[]::uuid[];
  season_id uuid;
  user_id uuid;
  email_address text;
  title text;
  choice text;
  i integer;
  j integer;
begin
  if current_setting('transaction_isolation') <> 'read committed'
     or not exists (select 1 from public.seasons where id = preview_pilot)
     or to_regprocedure('public.get_reveal_dataset(uuid)') is null
     or to_regclass('private.reveal_track_eligibility') is null then
    raise exception 'Wrong target or missing Reveal migration; no fixture written';
  end if;
  if exists (select 1 from public.seasons where name = season_name)
     or exists (select 1 from auth.users where id between
       'f0000000-0000-0000-0000-000000000001'::uuid and
       'f0000000-0000-0000-0000-000000000008'::uuid) then
    raise exception 'Reveal fixture already exists; refusing a second seed';
  end if;

  for j in 1..8 loop
    user_id := ('f0000000-0000-0000-0000-' || lpad(j::text, 12, '0'))::uuid;
    email_address := 'reveal-fixture-' || j || '@example.invalid';
    insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,
                           raw_user_meta_data,created_at,updated_at)
    values (user_id,'authenticated','authenticated',email_address,now(),
            '{"provider":"google","providers":["google"]}'::jsonb,'{}'::jsonb,now(),now());
    insert into auth.identities(id,user_id,provider_id,provider,identity_data,created_at,updated_at)
    values (gen_random_uuid(),user_id,user_id::text,'google',
            jsonb_build_object('sub',user_id::text,'email',email_address,'email_verified',true),now(),now());
    user_ids := array_append(user_ids,user_id);
  end loop;

  perform set_config('request.jwt.claims',
    jsonb_build_object('sub',user_ids[1]::text,'role','authenticated')::text,true);
  season_id := public.create_season(season_name,2026,20,'Fixture Guest 1');
  -- The human pilot tests real email-bound invitations separately. These
  -- fixture-only memberships avoid sending mail or admitting real accounts.
  for j in 2..8 loop
    insert into public.season_members(season_id,user_id,nickname)
    values (season_id,user_ids[j],'Fixture Guest ' || j);
  end loop;
  for i in 1..48 loop
    title := 'STAGING ' || lpad(i::text,2,'0') || ' — ' || moods[((i-1)%8)+1]
             || ' ' || motifs[((i-1)/8)+1];
    track_ids := array_append(track_ids,
      public.add_track(season_id,title,array[artists[((i-1)/8)+1]]));
  end loop;
  perform public.transition_season(season_id,'VOTING');

  for j in 1..8 loop
    perform set_config('request.jwt.claims',
      jsonb_build_object('sub',user_ids[j]::text,'role','authenticated')::text,true);
    for i in 1..48 loop
      if i = 1 then
        choice := case when j <= 3 then 'LIKE' else 'PASS' end; -- divisive
      elsif i = 2 then
        choice := case when j = 1 then 'SUPER_LIKE' else 'PASS' end; -- against the world
      elsif i = 3 or i = 5 then
        choice := 'LIKE'; -- unanimous / no Super Likes
      elsif i = 4 then
        choice := case when j = 8 then 'PASS' else 'LIKE' end; -- lone PASS
      elsif j <= 2 and i <= 40 then
        choice := case when (i+j)%13 = 0 then 'SUPER_LIKE' else 'LIKE' end;
      elsif (i*7+j*11)%23 = 0 then
        continue; -- a missing rating is not a PASS
      else
        choice := case when (i*17+j*31)%19 < 2 then 'SUPER_LIKE'
                       when (i*17+j*31)%19 < 10 then 'LIKE' else 'PASS' end;
      end if;
      perform public.cast_vote(season_id,track_ids[i],choice,0,gen_random_uuid());
    end loop;
  end loop;
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub',user_ids[1]::text,'role','authenticated')::text,true);
  perform public.transition_season(season_id,'LOCKED');
  perform public.transition_season(season_id,'REVEAL');
  raise notice 'Created isolated Reveal fixture season %, with 48 fictional tracks and 8 fixture members',season_id;
end
$fixture$;

commit;
