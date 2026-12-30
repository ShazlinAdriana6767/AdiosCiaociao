-- Replace the email below with Princess Anne's recreated login email.
-- Only run after checking that the other account is your partner.
do $$
declare
  login_email text := 'REPLACE_WITH_YOUR_EMAIL';
  anne_id uuid;
  partner_space uuid;
  current_space uuid;
begin
  lock table public.couple_members in share row exclusive mode;
  if (select count(*) from auth.users) <> 2 then
    raise exception 'Expected exactly two accounts. Check Authentication > Users.';
  end if;
  select id into anne_id from auth.users
    where lower(email) = lower(trim(login_email)) and deleted_at is null;
  if anne_id is null then
    raise exception 'Recreated email not found. Check the email in this script.';
  end if;
  select m.couple_id into partner_space
    from public.couple_members m join auth.users u on u.id = m.user_id
    where m.user_id <> anne_id and u.deleted_at is null;
  if partner_space is null then
    raise exception 'Partner has no existing space. No changes made.';
  end if;
  select couple_id into current_space from public.couple_members where user_id = anne_id;
  if current_space = partner_space then
    raise notice 'Already linked. No changes made.';
    return;
  elsif current_space is not null then
    raise exception 'Already linked elsewhere. No changes made.';
  end if;
  insert into public.couple_members (couple_id, user_id, display_name)
  values (partner_space, anne_id, 'Princess Anne');
end $$;

select display_name, 'Linked' as status from public.couple_members
where couple_id in (select couple_id from public.couple_members group by couple_id having count(*) = 2);
