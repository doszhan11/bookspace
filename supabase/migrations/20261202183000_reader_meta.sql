-- Lets the person who uploaded a book's text record its language and source.
-- books has no update policy for clients, so this goes through a checked RPC.
create or replace function public.set_book_text_language(p_book_id uuid, p_language text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if not exists (select 1 from public.book_pages where book_id = p_book_id and created_by = uid) then
    raise exception 'only the uploader of the text can change it';
  end if;
  update public.books
     set text_language = p_language,
         text_source   = 'Uploaded by @' || (select username from public.profiles where id = uid)
   where id = p_book_id;
end;
$$;
revoke execute on function public.set_book_text_language(uuid, text) from public, anon;
grant execute on function public.set_book_text_language(uuid, text) to authenticated;
