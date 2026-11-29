alter table public.profiles add column glider_frame text;
create table public.glider_wallets (
  player uuid primary key references public.profiles on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  owned text[] not null default '{}',
  best integer not null default 0,
  played boolean not null default false,
  run_id uuid,
  seed integer,
  started timestamptz,
  reward integer,
  score integer
);
alter table public.glider_wallets enable row level security;
revoke all on public.glider_wallets from public, anon, authenticated;

-- Serialize each player's purchases and replay settlement on their wallet row.
create function public.glider(p_action text, p_value text default '', p_run uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  w public.glider_wallets;
  y integer := 50;
  course integer;
  gates integer := 0;
  streak integer := 0;
  bonus integer := 0;
  distance integer;
  hit boolean := false;
  cost integer;
  earned integer;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  insert into public.glider_wallets(player) values(uid) on conflict do nothing;
  select * into strict w from public.glider_wallets where player=uid for update;
  if p_action='start' then
    if p_value is null or p_value !~ '^[0-9]{1,4}$' or p_value::integer > 9972 then raise exception 'Invalid course'; end if;
    update public.glider_wallets set run_id=gen_random_uuid(), seed=p_value::integer,
      started=clock_timestamp(), reward=null, score=null where player=uid returning * into w;
  elsif p_action='finish' then
    if p_run is null or p_run is distinct from w.run_id then raise exception 'Run expired'; end if;
    if w.reward is null then
      if p_value is null or length(p_value) not between 16 and 480 or length(p_value)%16<>0
        or p_value !~ '^[01]+$' or clock_timestamp()-w.started < length(p_value)*interval '95 milliseconds'
        then raise exception 'Invalid replay'; end if;
      course := w.seed;
      for i in 1..length(p_value) loop
        y := greatest(2,least(98,y + case substr(p_value,i,1) when '1' then -3 else 3 end));
        if i%16=0 then
          distance := abs(y-(24+course%53));
          hit := distance>16;
          if hit then
            if i<>length(p_value) then raise exception 'Invalid replay'; end if;
            exit;
          end if;
          gates := gates+1;
          streak := case when distance<=5 then streak+1 else 0 end;
          if streak>=2 then bonus := bonus+1; end if;
          course := (course*73+41)%9973;
        end if;
      end loop;
      if not hit and gates<>30 then raise exception 'Incomplete replay'; end if;
      earned := case when gates=0 then 0 else 8+least(gates,12)+bonus end + case when w.played then 0 else 20 end;
      update public.glider_wallets set played=true,balance=balance+earned,best=greatest(best,gates),reward=earned,score=gates
        where player=uid returning * into w;
    end if;
  elsif p_action='equip' then
    cost := case p_value when 'halo' then 60 when 'prism' then 180 when 'orbit' then 120 when '' then 0 end;
    if cost is null then raise exception 'Unknown frame'; end if;
    if cost>0 and not p_value=any(w.owned) then
      if w.balance<cost then raise exception 'Недостаточно Gleams'; end if;
      update public.glider_wallets set balance=balance-cost, owned=array_append(owned,p_value)
        where player=uid returning * into w;
    end if;
    update public.profiles set glider_frame=nullif(p_value,'') where id=uid;
  elsif p_action is distinct from 'wallet' then raise exception 'Unknown action';
  end if;
  return jsonb_build_object('balance',w.balance,'owned',w.owned,'best',w.best,'run',w.run_id,'reward',w.reward,'score',w.score);
end;
$$;
revoke all on function public.glider(text,text,uuid) from public,anon;
grant execute on function public.glider(text,text,uuid) to authenticated;
