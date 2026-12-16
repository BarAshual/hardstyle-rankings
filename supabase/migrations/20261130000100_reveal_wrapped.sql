-- Additive Reveal v1 contract. No current votes, events, or historical migrations change.
-- Snapshot only catalog/member IDs; no preference rows are read during migration.
create table private.reveal_track_eligibility (
 season_id uuid not null references public.seasons(id) on delete restrict,
 track_id uuid not null references public.tracks(id) on delete restrict,
 primary key (season_id, track_id)
);
create table private.reveal_member_eligibility (
 season_id uuid not null references public.seasons(id) on delete restrict,
 user_id uuid not null references auth.users(id) on delete restrict,
 primary key (season_id, user_id)
);
alter table private.reveal_track_eligibility enable row level security;
alter table private.reveal_member_eligibility enable row level security;
revoke all on private.reveal_track_eligibility, private.reveal_member_eligibility from public, anon, authenticated;

-- Existing seasons may have reached LOCKED before this migration. This one-time
-- metadata-only capture uses their current eligible sets and never opens ballots.
insert into private.reveal_track_eligibility(season_id, track_id)
select st.season_id, st.track_id from public.season_tracks st
join public.seasons s on s.id=st.season_id
where s.state in ('LOCKED','REVEAL') and st.active;
insert into private.reveal_member_eligibility(season_id, user_id)
select m.season_id, m.user_id from public.season_members m
join public.seasons s on s.id=m.season_id
where s.state in ('LOCKED','REVEAL');

create or replace function public.transition_season(p_season uuid,p_state text) returns text
language plpgsql security definer set search_path = '' as $$
declare s public.seasons;
begin
 s:=private.lock_admin_season(p_season);
 if p_state is null or not ((s.state,p_state) in (('SETUP','VOTING'),('VOTING','LOCKED'),('LOCKED','REVEAL'))) then
  raise exception using errcode='P0001',message='invalid_transition';
 end if;
 if p_state='LOCKED' then
  insert into private.reveal_track_eligibility(season_id,track_id)
   select st.season_id,st.track_id from public.season_tracks st
   where st.season_id=p_season and st.active;
  insert into private.reveal_member_eligibility(season_id,user_id)
   select m.season_id,m.user_id from public.season_members m where m.season_id=p_season;
 end if;
 update public.seasons set state=p_state where id=p_season;
 insert into public.season_lifecycle_events(season_id,actor_id,old_state,new_state)
  values(p_season,auth.uid(),s.state,p_state);
 return p_state;
end $$;

create or replace function public.invite_member(p_season uuid,p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare iid uuid; s public.seasons;
begin
 s:=private.lock_admin_season(p_season);
 if s.state not in ('SETUP','VOTING') then
  raise exception using errcode='P0001', message='membership_closed';
 end if;
 insert into public.season_invitations(season_id,email,invited_by)
  values(p_season,private.normalize_email(p_email),auth.uid())
  on conflict(season_id,email) do nothing returning id into iid;
 if iid is null then select id into iid from public.season_invitations
  where season_id=p_season and email=private.normalize_email(p_email); end if;
 return iid;
end $$;

create or replace function public.accept_invitation(p_invitation uuid,p_nickname text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare mail text; inv public.season_invitations; sid uuid; season_state text; violated_constraint text;
begin
 mail := private.google_email();
 select season_id into sid from public.season_invitations where id=p_invitation;
 if sid is null then raise exception using errcode='42501',message='invitation_not_available'; end if;
 select state into season_state from public.seasons where id=sid for update;
 select * into inv from public.season_invitations where id=p_invitation;
 if inv.email <> mail or (inv.accepted_by is not null and inv.accepted_by <> auth.uid()) then
  raise exception using errcode='42501',message='invitation_not_available';
 end if;
 if inv.accepted_by=auth.uid() then return sid; end if;
 if season_state not in ('SETUP','VOTING') then
  raise exception using errcode='P0001',message='membership_closed';
 end if;
 insert into public.season_members(season_id,user_id,nickname)
  values(sid,auth.uid(),p_nickname) on conflict (season_id,user_id) do nothing;
 update public.season_invitations set accepted_by=auth.uid(),accepted_at=clock_timestamp()
  where id=p_invitation;
 return sid;
exception when unique_violation then
 get stacked diagnostics violated_constraint = CONSTRAINT_NAME;
 if violated_constraint = 'season_members_nickname_unique' then
  raise exception using errcode='23505',message='nickname_unavailable';
 end if;
 raise;
end $$;

-- Purpose-built presentation projection: no emails, event history, versions,
-- action IDs, timestamps, or direct ballot-table privileges. Same-season
-- membership and REVEAL are checked before any preference-bearing read.
create function public.get_reveal_dataset(p_season uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; season_row public.seasons;
begin
 perform private.require_user();
 if p_season is null or not private.is_member(p_season) then
  raise exception using errcode='42501', message='season_membership_required';
 end if;
 if current_setting('transaction_isolation') <> 'read committed' then
  raise exception using errcode='25000', message='read_committed_required';
 end if;
 select * into season_row from public.seasons where id=p_season for update;
 if season_row.state is distinct from 'REVEAL' then
  raise exception using errcode='42501', message='results_not_available';
 end if;
 perform set_config('response.headers', '[{"Cache-Control":"no-store"}]', true);
 select jsonb_build_object(
  'version','reveal-v1', 'tasteAlgorithm','taste-love-v2', 'seasonId',p_season, 'seasonName',season_row.name,
  'members', coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'nickname',m.nickname) order by m.user_id)
   from private.reveal_member_eligibility e join public.season_members m
    on m.season_id=e.season_id and m.user_id=e.user_id
   where e.season_id=p_season),'[]'::jsonb),
  'tracks', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,
    'artists',coalesce((select jsonb_agg(a.name order by ta.credit_order)
     from public.track_artists ta join public.artists a on a.id=ta.artist_id where ta.track_id=t.id),'[]'::jsonb)) order by t.id)
   from private.reveal_track_eligibility e join public.tracks t on t.id=e.track_id
   where e.season_id=p_season),'[]'::jsonb),
  'votes', coalesce((select jsonb_agg(jsonb_build_object('memberId',v.user_id,'trackId',v.track_id,'choice',v.choice) order by v.user_id,v.track_id)
   from public.votes v join private.reveal_member_eligibility m
    on m.season_id=v.season_id and m.user_id=v.user_id
   join private.reveal_track_eligibility t on t.season_id=v.season_id and t.track_id=v.track_id
   where v.season_id=p_season),'[]'::jsonb)
 ) into result;
 return result;
end $$;
revoke all on function public.get_reveal_dataset(uuid) from public, anon, authenticated;
grant execute on function public.get_reveal_dataset(uuid) to authenticated;
