create table public.message_reactions (
  message_id text not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🔥')),
  active boolean not null default true,
  primary key (message_id, user_id, emoji)
);
create index message_reactions_user_idx on public.message_reactions (user_id);
alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from public, anon, authenticated;
grant select, insert on public.message_reactions to authenticated;
-- PostgREST upsert includes all supplied columns in its update clause.
grant update on public.message_reactions to authenticated;

create policy reactions_read on public.message_reactions for select to authenticated using (
  exists (select 1 from public.messages m where m.id = message_id and m.deleted_at is null)
);
create policy reactions_insert on public.message_reactions for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (
    select 1 from public.messages m where m.id = message_id and m.deleted_at is null
      and public.has_perm(m.group_id, 'add_reactions')
  )
);
create policy reactions_update on public.message_reactions for update to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.messages m where m.id = message_id and m.deleted_at is null
      and public.has_perm(m.group_id, 'add_reactions')
  ))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.messages m where m.id = message_id and m.deleted_at is null
      and public.has_perm(m.group_id, 'add_reactions')
  ));

alter publication supabase_realtime add table public.message_reactions;

create function public.can_access_call_topic(topic text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.channels c join public.groups g on g.id = c.group_id
    where c.id = case when topic ~ '^huddle-(call|ring):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then split_part(topic, ':', 2)::uuid end
      and public.is_member(g.id)
      and public.has_perm(g.id, 'join_voice')
      and (g.kind = 'dm' or (c.kind = 'voice' and split_part(topic, ':', 1) = 'huddle-call'))
  );
$$;
revoke all on function public.can_access_call_topic(text) from public, anon, authenticated;
grant execute on function public.can_access_call_topic(text) to authenticated;

create policy huddle_calls_receive on realtime.messages for select to authenticated using (
  extension in ('broadcast', 'presence') and (select public.can_access_call_topic(realtime.topic()))
);
create policy huddle_calls_send on realtime.messages for insert to authenticated with check (
  extension in ('broadcast', 'presence') and (select public.can_access_call_topic(realtime.topic()))
);
