-- adiosciaociao: one private couple per invited user.
-- Run once in the Supabase SQL Editor. Idempotent table setup, policy recreation.
create extension if not exists pgcrypto;
create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'adiosciaociao',
  created_at timestamptz not null default now()
);
create table if not exists public.couple_members (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check(char_length(display_name) between 1 and 35),
  created_at timestamptz not null default now()
);
create index if not exists member_couple_idx on public.couple_members(couple_id);
create table if not exists public.world_items (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check(kind in ('album','photo','event','wish','bucket','letter','journal','fridge','song','mood','setting')),
  visibility text not null default 'shared' check(visibility in ('shared','private','letter')),
  recipient_id uuid references auth.users(id) on delete cascade,
  unlock_at timestamptz,
  data jsonb not null default '{}'::jsonb check(jsonb_typeof(data)='object' and octet_length(data::text)<200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint letter_scope check (
    (kind='letter' and ((visibility='private' and recipient_id is null and unlock_at is null and data->>'status'='draft') or (visibility='letter' and recipient_id is not null and recipient_id<>owner_id and data->>'status'='sent')))
    or (kind<>'letter' and visibility in ('private','shared') and recipient_id is null and unlock_at is null)
  )
);
create index if not exists world_couple_idx on public.world_items(couple_id,kind,created_at desc);
create index if not exists world_owner_idx on public.world_items(owner_id);
create table if not exists public.drive_files (
  photo_id uuid primary key references public.world_items(id) on delete cascade,
  couple_id uuid not null references public.couples(id) on delete cascade,
  drive_id text not null unique,
  created_at timestamptz not null default now()
);
alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.world_items enable row level security;
alter table public.drive_files enable row level security;

create or replace function public.is_couple_member(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.couple_members m where m.couple_id=cid and m.user_id=(select auth.uid()));
$$;
revoke all on function public.is_couple_member(uuid) from public,anon;
grant execute on function public.is_couple_member(uuid) to authenticated;

create or replace function public.valid_recipient(cid uuid, rid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select rid is null or exists(select 1 from public.couple_members m where m.couple_id=cid and m.user_id=rid);
$$;
revoke all on function public.valid_recipient(uuid,uuid) from public,anon;
grant execute on function public.valid_recipient(uuid,uuid) to authenticated;

-- Limit each couple to two profiles. Admin creates the users and members.
create or replace function public.limit_couple_members()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.couples where id=new.couple_id for update;
  if (select count(*) from public.couple_members where couple_id=new.couple_id)>=2 then
    raise exception 'A couple may have at most two members.';
  end if;
  return new;
end $$;
drop trigger if exists couple_members_limit on public.couple_members;
create trigger couple_members_limit before insert on public.couple_members for each row execute function public.limit_couple_members();

drop policy if exists couple_read on public.couples;
create policy couple_read on public.couples for select to authenticated using(public.is_couple_member(id));
drop policy if exists members_read on public.couple_members;
create policy members_read on public.couple_members for select to authenticated using(public.is_couple_member(couple_id));
drop policy if exists members_rename on public.couple_members;
create policy members_rename on public.couple_members for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

drop policy if exists items_read on public.world_items;
create policy items_read on public.world_items for select to authenticated using(
 public.is_couple_member(couple_id) and (
 visibility='shared' or owner_id=(select auth.uid()) or
 (visibility='letter' and recipient_id=(select auth.uid()) and (unlock_at is null or unlock_at<=now()))
 ));
drop policy if exists items_insert on public.world_items;
create policy items_insert on public.world_items for insert to authenticated with check(
 public.is_couple_member(couple_id) and owner_id=(select auth.uid())
 and public.valid_recipient(couple_id,recipient_id)
 and (kind<>'photo' or (
   visibility='shared' and data->>'storagePath'=couple_id::text||'/'||owner_id::text||'/'||id::text||'.jpg'
   and not (data ? 'driveId')
 ))
);
drop policy if exists items_update on public.world_items;
create policy items_update on public.world_items for update to authenticated using(
 public.is_couple_member(couple_id) and (visibility='shared' or owner_id=(select auth.uid()))
 ) with check(
 public.is_couple_member(couple_id) and (visibility='shared' or owner_id=(select auth.uid()))
 and public.valid_recipient(couple_id,recipient_id)
 );
drop policy if exists items_delete on public.world_items;
create policy items_delete on public.world_items for delete to authenticated using(
 public.is_couple_member(couple_id) and (visibility='shared' or owner_id=(select auth.uid()))
 );

-- Prevent changes to protected fields through a client update, including forged Drive IDs.
create or replace function public.protect_world_items()
returns trigger language plpgsql set search_path='' as $$
begin
 if auth.role()='authenticated' then
  if new.id<>old.id or new.owner_id<>old.owner_id or new.couple_id<>old.couple_id or new.kind<>old.kind then
    raise exception 'Record identity is immutable.';
  end if;
  if new.kind='photo' and ((new.data->>'storagePath') is distinct from (old.data->>'storagePath') or (new.data->>'driveId') is distinct from (old.data->>'driveId') or new.visibility<>'shared') then
    raise exception 'Photo storage metadata is server-managed.';
  end if;
  if old.owner_id<>auth.uid() and (new.visibility<>old.visibility or new.recipient_id is distinct from old.recipient_id or new.unlock_at is distinct from old.unlock_at) then
    raise exception 'Only the author can change visibility.';
  end if;
  if old.kind='letter' and old.data->>'status'='sent' and (new.data->>'status') is distinct from 'sent' then
    raise exception 'A sent letter cannot become a draft.';
  end if;
 end if;
 return new;
end $$;
drop trigger if exists protect_items on public.world_items;
create trigger protect_items before update on public.world_items for each row execute function public.protect_world_items();

-- Recipient may mark only their delivered letter as read, not change its body or metadata.
create or replace function public.mark_letter_read(letter_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.world_items
 set data=jsonb_set(data,'{read}','true'::jsonb,true),updated_at=now()
 where id=letter_id and kind='letter' and visibility='letter'
   and recipient_id=auth.uid() and public.is_couple_member(couple_id)
   and (unlock_at is null or unlock_at<=now());
 if not found then raise exception 'Letter not available'; end if;
end $$;
revoke all on function public.mark_letter_read(uuid) from public,anon;
grant execute on function public.mark_letter_read(uuid) to authenticated;

revoke all on public.couples,public.couple_members,public.world_items,public.drive_files from anon,authenticated;
grant select on public.couples,public.couple_members to authenticated;
alter table public.couple_members add column if not exists avatar text
  check (length(avatar) <= 180000 and avatar like 'data:image/jpeg;base64,%');
grant update(display_name, avatar) on public.couple_members to authenticated;
grant select,insert,delete on public.world_items to authenticated;
grant update(data,visibility,recipient_id,unlock_at,updated_at) on public.world_items to authenticated;
grant all on public.couples,public.couple_members,public.world_items,public.drive_files to service_role;

-- Private image staging. No public URLs, only member/owner access.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('couple-media','couple-media',false,52428800,array['image/jpeg','video/mp4','video/quicktime','video/webm'])
on conflict(id) do update set public=false,file_size_limit=52428800,allowed_mime_types=array['image/jpeg','video/mp4','video/quicktime','video/webm'];

drop policy if exists couple_media_insert on storage.objects;
create policy couple_media_insert on storage.objects for insert to authenticated with check(
 bucket_id='couple-media' and (storage.foldername(name))[2]=(select auth.uid())::text
 and exists(select 1 from public.couple_members m where m.user_id=(select auth.uid()) and m.couple_id::text=(storage.foldername(name))[1])
 and array_length(storage.foldername(name),1)=2 and name ~* '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
);
drop policy if exists couple_media_read on storage.objects;
create policy couple_media_read on storage.objects for select to authenticated using(
 bucket_id='couple-media' and exists(select 1 from public.couple_members m where m.user_id=(select auth.uid()) and m.couple_id::text=(storage.foldername(name))[1])
 and ((storage.foldername(name))[2]=(select auth.uid())::text
      or exists(select 1 from public.world_items i where i.kind='photo' and i.data->>'storagePath'=name and i.visibility='shared'))
);
drop policy if exists couple_media_delete on storage.objects;
create policy couple_media_delete on storage.objects for delete to authenticated using(
 bucket_id='couple-media' and (storage.foldername(name))[2]=(select auth.uid())::text
 and exists(select 1 from public.couple_members m where m.user_id=(select auth.uid()) and m.couple_id::text=(storage.foldername(name))[1])
);

-- A recipient must not see a locked letter. Polling/focus refresh covers delayed unlock.
-- Realtime is an optional convenience; access is always checked with RLS on normal queries.
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='world_items')
 and exists(select 1 from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.world_items;
 end if;
end $$;
