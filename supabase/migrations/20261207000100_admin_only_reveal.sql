-- Admin-only party results. Preserve the REVEAL lifecycle guard and raw ballot RLS.
-- This migration changes no vote, invitation, membership, catalog, or lifecycle rows.
create or replace function public.get_reveal_dataset(p_season uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; season_row public.seasons;
begin
 perform private.require_user();
 if p_season is null or not private.is_admin(p_season) then
  raise exception using errcode='42501', message='season_admin_required';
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

create or replace function public.get_love_similarity_results(p_season uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare season_state text; result jsonb;
begin
 perform private.require_user();
 if p_season is null or not private.is_admin(p_season) then
  raise exception using errcode='42501', message='season_admin_required';
 end if;
 if current_setting('transaction_isolation') <> 'read committed' then
  raise exception using errcode='25000', message='read_committed_required';
 end if;
 select state into season_state from public.seasons where id=p_season for update;
 if season_state is distinct from 'REVEAL' then
  raise exception using errcode='42501', message='results_not_available';
 end if;
 perform set_config('response.headers', '[{"Cache-Control":"no-store"}]', true);
 with eligible_votes as materialized (
  select v.user_id, v.track_id, v.choice from public.votes v
  join public.season_tracks st on st.season_id=v.season_id and st.track_id=v.track_id
  where v.season_id=p_season and st.active
 ), members as materialized (
  select user_id, nickname from public.season_members where season_id=p_season
 )
 select jsonb_build_object('seasonId', p_season, 'algorithm', 'taste-love-v1',
  'pairs', coalesce(jsonb_agg(jsonb_build_object(
   'first', jsonb_build_object('memberId', a.user_id, 'nickname', a.nickname),
   'second', jsonb_build_object('memberId', b.user_id, 'nickname', b.nickname),
   'coRatedCount', counts.co_rated,
   'loveIntersectionCount', counts.love_intersection,
   'loveUnionCount', counts.love_union,
   'slIntersectionCount', counts.sl_intersection,
   'slUnionCount', counts.sl_union
  ) order by a.user_id, b.user_id), '[]'::jsonb)) into result
 from members a join members b on a.user_id < b.user_id
 cross join lateral (
  select count(*) as co_rated,
   count(*) filter (where va.choice in ('LIKE','SUPER_LIKE') and vb.choice in ('LIKE','SUPER_LIKE')) as love_intersection,
   count(*) filter (where va.choice in ('LIKE','SUPER_LIKE') or vb.choice in ('LIKE','SUPER_LIKE')) as love_union,
   count(*) filter (where va.choice='SUPER_LIKE' and vb.choice='SUPER_LIKE') as sl_intersection,
   count(*) filter (where va.choice='SUPER_LIKE' or vb.choice='SUPER_LIKE') as sl_union
  from eligible_votes va join eligible_votes vb on vb.track_id=va.track_id
  where va.user_id=a.user_id and vb.user_id=b.user_id
 ) counts;
 return result;
end $$;

revoke all on function public.get_love_similarity_results(uuid) from public, anon, authenticated;
grant execute on function public.get_love_similarity_results(uuid) to authenticated;
