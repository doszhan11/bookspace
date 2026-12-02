-- A note may be just a highlight: the quote is required then, the text is optional.
alter table public.reading_notes drop constraint reading_notes_content_check;
alter table public.reading_notes
  add constraint reading_notes_content_check
  check (char_length(content) <= 5000 and (quote is not null or char_length(content) > 0));
