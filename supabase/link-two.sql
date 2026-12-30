-- Run in Supabase SQL Editor only after checking that Authentication > Users
-- contains exactly your two accounts. Existing memberships are never replaced.
do $$
declare
  ids uuid[];
  pair_id uuid;
  members integer;
  spaces integer;
begin
  lock table public.couple_members in share row exclusive mode;
  select array_agg(id order by created_at, id) into ids from auth.users;
  if cardinality(ids) is distinct from 2 then
    raise exception 'Expected exactly two accounts. No changes made.';
  end if;
  select count(*), count(distinct couple_id) into members, spaces
  from public.couple_members where user_id = any(ids);
  if members = 2 and spaces = 1 then
    raise notice 'Already linked.';
    return;
  end if;
  if members <> 0 then
    raise exception 'Existing memberships need review. No changes made.';
  end if;
  insert into public.couples default values returning id into pair_id;
  insert into public.couple_members(couple_id, user_id, display_name)
  values (pair_id, ids[1], 'Love 1'), (pair_id, ids[2], 'Love 2');
end $$;

select 'Linked' as status, count(*) as profiles
from public.couple_members group by couple_id having count(*) = 2;
