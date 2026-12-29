create extension if not exists pgcrypto;

create table if not exists public.professionals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  display_name text,
  handle text,
  location text,
  bio text,
  avatar_url text,
  booking_rate integer,
  booking_rate_label text default 'per day',
  roles text[] not null default '{}'::text[],
  jobs_done integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals (id) on delete cascade,
  name text not null,
  price integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.portfolio_media (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals (id) on delete cascade,
  url text not null,
  type text not null check (type in ('image', 'video')),
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals (id) on delete cascade,
  client_id uuid not null references auth.users (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  review_text text,
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals (id) on delete cascade,
  client_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'inquiry' check (status in ('inquiry', 'confirmed', 'completed')),
  service_id uuid references public.services (id) on delete set null,
  requested_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  user_type text
);
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists user_type text;

alter table public.professionals add column if not exists user_id uuid;
alter table public.professionals add column if not exists display_name text;
alter table public.professionals add column if not exists handle text;
alter table public.professionals add column if not exists location text;
alter table public.professionals add column if not exists booking_rate integer;
alter table public.professionals add column if not exists booking_rate_label text default 'per day';
alter table public.professionals add column if not exists roles text[] not null default '{}'::text[];
alter table public.professionals add column if not exists jobs_done integer not null default 0;
alter table public.professionals add column if not exists updated_at timestamptz not null default now();
alter table public.professionals add column if not exists bio text;
alter table public.professionals add column if not exists avatar_url text;
alter table public.professionals add column if not exists created_at timestamptz not null default now();

update public.professionals
set user_id = id
where user_id is null;

alter table public.professionals
  alter column user_id set not null;

create unique index if not exists professionals_one_profile_per_user
  on public.professionals (user_id);

alter table public.services add column if not exists professional_id uuid;
alter table public.services add column if not exists name text;
alter table public.services add column if not exists price integer not null default 0;
alter table public.services add column if not exists created_at timestamptz not null default now();
alter table public.services add column if not exists updated_at timestamptz not null default now();

alter table public.portfolio_media add column if not exists professional_id uuid;
alter table public.portfolio_media add column if not exists url text;
alter table public.portfolio_media add column if not exists type text;
alter table public.portfolio_media add column if not exists created_at timestamptz not null default now();

alter table public.reviews add column if not exists professional_id uuid;
alter table public.reviews add column if not exists client_id uuid;
alter table public.reviews add column if not exists rating integer;
alter table public.reviews add column if not exists review_text text;
alter table public.reviews add column if not exists created_at timestamptz not null default now();

alter table public.bookings add column if not exists professional_id uuid;
alter table public.bookings add column if not exists client_id uuid;
alter table public.bookings add column if not exists status text not null default 'inquiry';
alter table public.bookings add column if not exists service_id uuid;
alter table public.bookings add column if not exists requested_date date;
alter table public.bookings add column if not exists notes text;
alter table public.bookings add column if not exists created_at timestamptz not null default now();
alter table public.bookings add column if not exists updated_at timestamptz not null default now();

alter table public.professionals enable row level security;
alter table public.services enable row level security;
alter table public.portfolio_media enable row level security;
alter table public.reviews enable row level security;
alter table public.bookings enable row level security;

alter table public.profiles enable row level security;

drop policy if exists "professionals_select_public" on public.professionals;
create policy "professionals_select_public"
  on public.professionals
  for select
  using (true);

drop policy if exists "professionals_insert_owner" on public.professionals;
create policy "professionals_insert_owner"
  on public.professionals
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "professionals_update_owner" on public.professionals;
create policy "professionals_update_owner"
  on public.professionals
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "profiles_insert_owner" on public.profiles;
create policy "profiles_insert_owner"
  on public.profiles
  for insert
  with check (auth.uid() = id);

drop policy if exists "services_select_public" on public.services;
create policy "services_select_public"
  on public.services
  for select
  using (true);

drop policy if exists "services_write_owner" on public.services;
create policy "services_write_owner"
  on public.services
  for all
  using (
    exists (
      select 1
      from public.professionals p
      where p.id = professional_id
        and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.professionals p
      where p.id = professional_id
        and p.user_id = auth.uid()
    )
  );

drop policy if exists "portfolio_select_public" on public.portfolio_media;
create policy "portfolio_select_public"
  on public.portfolio_media
  for select
  using (true);

drop policy if exists "portfolio_write_owner" on public.portfolio_media;
create policy "portfolio_write_owner"
  on public.portfolio_media
  for all
  using (
    exists (
      select 1
      from public.professionals p
      where p.id = professional_id
        and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.professionals p
      where p.id = professional_id
        and p.user_id = auth.uid()
    )
  );

drop policy if exists "reviews_select_public" on public.reviews;
create policy "reviews_select_public"
  on public.reviews
  for select
  using (true);

drop policy if exists "reviews_insert_authenticated" on public.reviews;
create policy "reviews_insert_authenticated"
  on public.reviews
  for insert
  with check (
    auth.uid() = client_id
    and exists (
      select 1
      from public.bookings b
      where b.professional_id = professional_id
        and b.client_id = auth.uid()
        and b.status = 'completed'
    )
  );

drop policy if exists "bookings_select_owner_or_client" on public.bookings;
create policy "bookings_select_owner_or_client"
  on public.bookings
  for select
  using (
    auth.uid() = client_id
    or exists (
      select 1
      from public.professionals p
      where p.id = professional_id
        and p.user_id = auth.uid()
    )
  );

drop policy if exists "bookings_insert_client" on public.bookings;
create policy "bookings_insert_client"
  on public.bookings
  for insert
  with check (
    auth.uid() = client_id
    and status = 'inquiry'
  );

drop policy if exists "bookings_update_owner" on public.bookings;
create policy "bookings_update_owner"
  on public.bookings
  for update
  using (
    exists (
      select 1
      from public.professionals p
      where p.id = professional_id
        and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.professionals p
      where p.id = professional_id
        and p.user_id = auth.uid()
    )
  );

drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public"
  on public.profiles
  for select
  using (true);

drop policy if exists "profiles_update_owner" on public.profiles;
create policy "profiles_update_owner"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('portfolio-media', 'portfolio-media', true)
on conflict (id) do nothing;

create or replace function public.increment_jobs_done_on_completed_booking()
returns trigger
language plpgsql
as $$
begin
  if old.status is distinct from new.status and new.status = 'completed' then
    update public.professionals
    set jobs_done = coalesce(jobs_done, 0) + 1,
        updated_at = now()
    where id = new.professional_id;
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_completed_jobs_done on public.bookings;
create trigger bookings_completed_jobs_done
after update of status on public.bookings
for each row
execute function public.increment_jobs_done_on_completed_booking();

create or replace function public.enforce_portfolio_media_limit()
returns trigger
language plpgsql
as $$
declare
  image_count integer;
  video_count integer;
begin
  if new.type = 'image' then
    select count(*) into image_count
    from public.portfolio_media
    where professional_id = new.professional_id
      and type = 'image';

    if image_count >= 10 then
      raise exception 'Image limit reached (10/10).';
    end if;
  elsif new.type = 'video' then
    select count(*) into video_count
    from public.portfolio_media
    where professional_id = new.professional_id
      and type = 'video';

    if video_count >= 5 then
      raise exception 'Video limit reached (5/5).';
    end if;
  else
    raise exception 'Invalid media type: %', new.type;
  end if;

  return new;
end;
$$;

drop trigger if exists portfolio_media_limit on public.portfolio_media;
create trigger portfolio_media_limit
before insert on public.portfolio_media
for each row
execute function public.enforce_portfolio_media_limit();

create unique index if not exists reviews_one_per_client_professional
  on public.reviews (professional_id, client_id);

create unique index if not exists bookings_one_active_per_client_professional
  on public.bookings (professional_id, client_id)
  where status in ('inquiry', 'confirmed');

create or replace function public.enforce_booking_status_transition()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'inquiry' and new.status <> 'confirmed' then
    raise exception 'Invalid booking status transition.';
  elsif old.status = 'confirmed' and new.status <> 'completed' then
    raise exception 'Invalid booking status transition.';
  elsif old.status = 'completed' and new.status is distinct from 'completed' then
    raise exception 'Completed bookings cannot change status.';
  elsif old.status = new.status then
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_status_transition on public.bookings;
create trigger bookings_status_transition
before update of status on public.bookings
for each row
execute function public.enforce_booking_status_transition();

drop policy if exists "reviews_update_owner" on public.reviews;
create policy "reviews_update_owner"
  on public.reviews
  for update
  using (auth.uid() = client_id)
  with check (auth.uid() = client_id);

drop policy if exists "reviews_delete_owner" on public.reviews;
create policy "reviews_delete_owner"
  on public.reviews
  for delete
  using (auth.uid() = client_id);

drop policy if exists "bookings_cancel_inquiry" on public.bookings;
create policy "bookings_cancel_inquiry"
  on public.bookings
  for delete
  using (auth.uid() = client_id and status = 'inquiry');

drop policy if exists "avatars_read_public" on storage.objects;
create policy "avatars_read_public"
  on storage.objects
  for select
  using (bucket_id = 'avatars');

drop policy if exists "avatars_write_owner" on storage.objects;
create policy "avatars_write_owner"
  on storage.objects
  for insert
  with check (
    bucket_id = 'avatars'
    and split_part(name, '/', 2) = auth.uid()::text
  );

drop policy if exists "avatars_update_owner" on storage.objects;
create policy "avatars_update_owner"
  on storage.objects
  for update
  using (
    bucket_id = 'avatars'
    and split_part(name, '/', 2) = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and split_part(name, '/', 2) = auth.uid()::text
  );

drop policy if exists "avatars_delete_owner" on storage.objects;
create policy "avatars_delete_owner"
  on storage.objects
  for delete
  using (
    bucket_id = 'avatars'
    and split_part(name, '/', 2) = auth.uid()::text
  );

drop policy if exists "portfolio_read_public" on storage.objects;
create policy "portfolio_read_public"
  on storage.objects
  for select
  using (bucket_id = 'portfolio-media');

drop policy if exists "portfolio_write_owner" on storage.objects;
create policy "portfolio_write_owner"
  on storage.objects
  for insert
  with check (
    bucket_id = 'portfolio-media'
    and split_part(name, '/', 2) = auth.uid()::text
  );

drop policy if exists "portfolio_update_owner" on storage.objects;
create policy "portfolio_update_owner"
  on storage.objects
  for update
  using (
    bucket_id = 'portfolio-media'
    and split_part(name, '/', 2) = auth.uid()::text
  )
  with check (
    bucket_id = 'portfolio-media'
    and split_part(name, '/', 2) = auth.uid()::text
  );

drop policy if exists "portfolio_delete_owner" on storage.objects;
create policy "portfolio_delete_owner"
  on storage.objects
  for delete
  using (
    bucket_id = 'portfolio-media'
    and split_part(name, '/', 2) = auth.uid()::text
  );
