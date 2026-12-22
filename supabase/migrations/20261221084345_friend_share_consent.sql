-- Separate, withdrawable consent for exporting shared selections. The default is off.
create table private.friend_share_consents (
  season_id uuid not null references public.seasons(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  allowed boolean not null default false,
  primary key (season_id, user_id)
);
alter table private.friend_share_consents enable row level security;
revoke all on private.friend_share_consents from public, anon, authenticated;

create function public.set_friend_share_consent(p_season uuid, p_allowed boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid; season_state text;
begin
 actor := private.require_user();
 if p_allowed is null or p_season is null or not private.is_member(p_season) then
  raise exception using errcode='42501',message='season_membership_required';
 end if;
 select state into season_state from public.seasons where id=p_season;
 if season_state is distinct from 'REVEAL' or not exists (
  select 1 from private.reveal_member_eligibility where season_id=p_season and user_id=actor
 ) then raise exception using errcode='42501',message='results_not_available'; end if;
 insert into private.friend_share_consents(season_id,user_id,allowed) values(p_season,actor,p_allowed)
 on conflict(season_id,user_id) do update set allowed=excluded.allowed;
 return p_allowed;
end $$;
revoke all on function public.set_friend_share_consent(uuid,boolean) from public, anon, authenticated;
grant execute on function public.set_friend_share_consent(uuid,boolean) to authenticated;

create function public.get_friend_share_consents(p_season uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid; season_state text; result jsonb;
begin
 perform set_config('response.headers','[{"Cache-Control":"no-store"}]',true);
 actor := private.require_user();
 if p_season is null or not private.is_member(p_season) then
  raise exception using errcode='42501',message='season_membership_required';
 end if;
 select state into season_state from public.seasons where id=p_season;
 if season_state is distinct from 'REVEAL' or not exists (
  select 1 from private.reveal_member_eligibility where season_id=p_season and user_id=actor
 ) then raise exception using errcode='42501',message='results_not_available'; end if;
 select coalesce(jsonb_agg(c.user_id order by c.user_id),'[]'::jsonb) into result
 from private.friend_share_consents c join private.reveal_member_eligibility e
 on e.season_id=c.season_id and e.user_id=c.user_id
 where c.season_id=p_season and c.allowed;
 return result;
end $$;
revoke all on function public.get_friend_share_consents(uuid) from public, anon, authenticated;
grant execute on function public.get_friend_share_consents(uuid) to authenticated;
