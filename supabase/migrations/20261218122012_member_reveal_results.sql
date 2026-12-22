-- Member-facing presentation projection. The legacy raw-dataset RPC remains
-- admin-only for compatibility; the app uses this narrower contract instead.
-- No ballots, eligibility rows, scores, or season state are modified.
create function public.get_shared_reveal_results(p_season uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; season_row public.seasons; actor uuid;
begin
 perform set_config('response.headers', '[{"Cache-Control":"no-store"}]', true);
 actor := private.require_user();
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
 select jsonb_build_object(
  'version','reveal-v1', 'tasteAlgorithm','taste-love-v2',
  'seasonId',p_season, 'seasonName',season_row.name,
  'viewerEligible', exists(select 1 from private.reveal_member_eligibility
    where season_id=p_season and user_id=actor),
  'members', coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'nickname',m.nickname) order by m.user_id)
   from private.reveal_member_eligibility e join public.season_members m
    on m.season_id=e.season_id and m.user_id=e.user_id
   where e.season_id=p_season),'[]'::jsonb),
  'tracks', coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,
    'artists',coalesce((select jsonb_agg(a.name order by ta.credit_order)
     from public.track_artists ta join public.artists a on a.id=ta.artist_id where ta.track_id=t.id),'[]'::jsonb),
    'breakdown',jsonb_build_object(
      'PASS',coalesce(b.passes,'[]'::jsonb),
      'LIKE',coalesce(b.likes,'[]'::jsonb),
      'SUPER_LIKE',coalesce(b.super_likes,'[]'::jsonb)
    )) order by t.id)
   from private.reveal_track_eligibility e join public.tracks t on t.id=e.track_id
   left join (
     select v.track_id,
       jsonb_agg(v.user_id order by v.user_id) filter (where v.choice='PASS') as passes,
       jsonb_agg(v.user_id order by v.user_id) filter (where v.choice='LIKE') as likes,
       jsonb_agg(v.user_id order by v.user_id) filter (where v.choice='SUPER_LIKE') as super_likes
     from public.votes v join private.reveal_member_eligibility m
       on m.season_id=v.season_id and m.user_id=v.user_id
     join private.reveal_track_eligibility eligible
       on eligible.season_id=v.season_id and eligible.track_id=v.track_id
     where v.season_id=p_season
     group by v.track_id
   ) b on b.track_id=t.id
   where e.season_id=p_season),'[]'::jsonb)
 ) into result;
 return result;
end $$;
revoke all on function public.get_shared_reveal_results(uuid) from public, anon, authenticated;
grant execute on function public.get_shared_reveal_results(uuid) to authenticated;

-- Retire the older all-ballots projection from the exposed API. Full Results
-- named breakdowns remain available through get_shared_reveal_results.
revoke execute on function public.get_reveal_dataset(uuid) from public, anon, authenticated;
