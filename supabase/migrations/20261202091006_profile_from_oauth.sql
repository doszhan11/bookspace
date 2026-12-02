-- Профиль при регистрации: берём имя и аватар из данных OAuth-провайдера (Google),
-- если они есть. Для email-регистрации поведение не меняется.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base      text;
  candidate text;
  n         integer := 0;
  meta      jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  base := lower(coalesce(nullif(meta ->> 'username', ''), split_part(new.email, '@', 1)));
  base := regexp_replace(base, '[^a-z0-9_]', '_', 'g');
  if char_length(base) < 3 then
    base := 'reader_' || base;
  end if;
  base := left(base, 24);
  candidate := base;
  while exists (select 1 from public.profiles p where p.username = candidate) loop
    n := n + 1;
    candidate := base || n::text;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    candidate,
    coalesce(
      nullif(meta ->> 'display_name', ''),
      nullif(meta ->> 'full_name', ''),
      nullif(meta ->> 'name', ''),
      split_part(new.email, '@', 1)
    ),
    coalesce(nullif(meta ->> 'avatar_url', ''), nullif(meta ->> 'picture', ''))
  );
  return new;
end;
$$;

-- Дозаполняем профили, созданные через OAuth до этой миграции.
update public.profiles p
set display_name = coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', ''), p.display_name),
    avatar_url   = coalesce(p.avatar_url, nullif(u.raw_user_meta_data ->> 'avatar_url', ''), nullif(u.raw_user_meta_data ->> 'picture', ''))
from auth.users u
where u.id = p.id
  and (p.display_name = p.username or p.display_name = split_part(u.email, '@', 1))
  and (u.raw_user_meta_data ? 'full_name' or u.raw_user_meta_data ? 'name');
