create table public.tree (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[A-Za-z0-9_-]{10}$'),
  owner_name text not null check (char_length(owner_name) between 1 and 30 and owner_name !~ '[[:cntrl:]]'),
  occasion text not null check (occasion in ('christmas','new-year','birthday','custom')),
  reveal_at timestamptz not null,
  timezone text not null,
  owner_key_hash text not null check (owner_key_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default clock_timestamp()
);

create function public.valid_wrap(value jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    jsonb_typeof(value) = 'object' and
    value = jsonb_build_object('shape',value->'shape','paper',value->'paper','ribbon',value->'ribbon') and
    jsonb_typeof(value->'shape') = 'string' and value->>'shape' in ('square','tall','wide') and
    jsonb_typeof(value->'paper') = 'string' and value->>'paper' in ('clay','gold','fern','blue','rose','cream') and
    jsonb_typeof(value->'ribbon') = 'string' and value->>'ribbon' in ('cream','night','clay','gold'),
    false
  );
$$;

create table public.gift (
  id uuid primary key,
  tree_id uuid not null references public.tree(id) on delete cascade,
  sender_name_enc text not null,
  message_enc text not null,
  wrap jsonb not null check (public.valid_wrap(wrap)),
  slot integer check (slot between 0 and 39),
  edit_key_hash text not null check (edit_key_hash ~ '^[a-f0-9]{64}$'),
  hidden boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (tree_id,slot),
  check (hidden = (slot is null))
);

create table public.report (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null references public.gift(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 400),
  created_at timestamptz not null default clock_timestamp(),
  unique(gift_id)
);

create table public.rate_limit (
  key text not null,
  window_start timestamptz not null,
  count integer not null check (count > 0),
  primary key (key,window_start)
);

create index tree_reveal_idx on public.tree(reveal_at);
create index rate_window_idx on public.rate_limit(window_start);
alter table public.tree enable row level security;
alter table public.gift enable row level security;
alter table public.report enable row level security;
alter table public.rate_limit enable row level security;
revoke all on public.tree, public.gift, public.report, public.rate_limit from public, anon, authenticated;
grant select,insert,update,delete on public.tree, public.gift, public.report, public.rate_limit to service_role;

create function public.take_rate(p_key text,p_minutes integer,p_limit integer) returns boolean
language plpgsql set search_path = '' as $$
declare n integer;
begin
  insert into public.rate_limit as r(key,window_start,count)
  values(p_key,date_bin(make_interval(mins=>p_minutes),clock_timestamp(),'2000-01-01T00:00:00Z'::timestamptz),1)
  on conflict(key,window_start) do update set count=r.count+1
    where r.count<p_limit
  returning count into n;
  return n is not null;
end;
$$;

create function public.create_tree(
  p_slug text,p_owner_name text,p_occasion text,p_date date,p_timezone text,
  p_owner_key_hash text,p_short integer,p_rate_key text
) returns jsonb
language plpgsql set search_path = '' as $$
declare today date; opening timestamptz; t public.tree;
begin
  if not exists(select 1 from pg_timezone_names where name=p_timezone) then
    return jsonb_build_object('error','invalid_date');
  end if;
  today := (clock_timestamp() at time zone p_timezone)::date;
  if p_short is not null then
    if p_short<1 or p_short>600 then return jsonb_build_object('error','invalid_date'); end if;
    opening := clock_timestamp()+make_interval(secs=>p_short);
  else
    if p_date is null or p_date<=today or p_date>today+365 then
      return jsonb_build_object('error','invalid_date');
    end if;
    opening := p_date::timestamp at time zone p_timezone;
    if (opening at time zone p_timezone)::date<>p_date then
      return jsonb_build_object('error','invalid_date');
    end if;
  end if;
  if not public.take_rate(p_rate_key,60,5) then return jsonb_build_object('error','rate_limited'); end if;
  insert into public.tree(slug,owner_name,occasion,reveal_at,timezone,owner_key_hash)
    values(p_slug,p_owner_name,p_occasion,opening,p_timezone,p_owner_key_hash) returning * into t;
  return jsonb_build_object('slug',t.slug,'revealAt',t.reveal_at);
end;
$$;

create function public.create_gift(
  p_slug text,p_id uuid,p_edit_key_hash text,p_sender_name_enc text,p_message_enc text,p_wrap jsonb,p_rate_key text
) returns jsonb
language plpgsql set search_path = '' as $$
declare t public.tree; existing public.gift; available integer;
begin
  select * into t from public.tree where slug=p_slug for update;
  if not found or t.reveal_at<=clock_timestamp()-interval '1 year' then return jsonb_build_object('error','not_found'); end if;
  select * into existing from public.gift where id=p_id;
  if found then
    if existing.tree_id=t.id and existing.edit_key_hash=p_edit_key_hash then
      return jsonb_build_object('id',existing.id,'slot',existing.slot,'retry',true);
    end if;
    return jsonb_build_object('error','conflict');
  end if;
  if clock_timestamp()>=t.reveal_at then return jsonb_build_object('error','locked'); end if;
  if (select count(*) from public.gift where tree_id=t.id)>=200 then
    return jsonb_build_object('error','full');
  end if;
  select s into available from generate_series(0,39) s
    where not exists(select 1 from public.gift where tree_id=t.id and slot=s)
    order by s limit 1;
  if available is null then return jsonb_build_object('error','full'); end if;
  if p_rate_key is not null and not public.take_rate(p_rate_key,60,15) then
    return jsonb_build_object('error','rate_limited');
  end if;
  if clock_timestamp()>=t.reveal_at then return jsonb_build_object('error','locked'); end if;
  insert into public.gift(id,tree_id,sender_name_enc,message_enc,wrap,slot,edit_key_hash)
    values(p_id,t.id,p_sender_name_enc,p_message_enc,p_wrap,available,p_edit_key_hash)
    on conflict(id) do nothing;
  if not found then return jsonb_build_object('error','conflict'); end if;
  return jsonb_build_object('id',p_id,'slot',available,'retry',false);
end;
$$;

create function public.public_tree(p_slug text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'ownerName',t.owner_name,'occasion',t.occasion,'revealAt',t.reveal_at,'timezone',t.timezone,
    'revealed',t.reveal_at<=statement_timestamp(),'serverNow',statement_timestamp(),
    'gifts',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'wrap',g.wrap,'slot',g.slot) order by g.slot)
      from public.gift g where g.tree_id=t.id and not g.hidden),'[]'::jsonb)
  ) from public.tree t where t.slug=p_slug and t.reveal_at>statement_timestamp()-interval '1 year';
$$;

create function public.owner_messages(p_slug text,p_tree_id uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare t public.tree;
begin
  select * into t from public.tree where slug=p_slug and reveal_at>clock_timestamp()-interval '1 year';
  if not found then return jsonb_build_object('error','not_found'); end if;
  if t.id<>p_tree_id then return jsonb_build_object('error','forbidden'); end if;
  if clock_timestamp()<t.reveal_at then return jsonb_build_object('error','locked'); end if;
  return jsonb_build_object('gifts',coalesce((
    select jsonb_agg(jsonb_build_object('id',id,'senderNameEnc',sender_name_enc,'messageEnc',message_enc,'wrap',wrap,'slot',slot) order by slot)
      from public.gift where tree_id=t.id and not hidden
  ),'[]'::jsonb));
end;
$$;

create function public.sender_gift(p_id uuid,p_hash text) returns jsonb
language plpgsql set search_path = '' as $$
declare result jsonb;
begin
  select jsonb_build_object('id',g.id,'senderNameEnc',g.sender_name_enc,'messageEnc',g.message_enc,
    'wrap',g.wrap,'slug',t.slug,'ownerName',t.owner_name,'revealAt',t.reveal_at)
    into result from public.gift g join public.tree t on t.id=g.tree_id
    where g.id=p_id and g.edit_key_hash=p_hash and t.reveal_at>clock_timestamp();
  if result is not null then return result; end if;
  return jsonb_build_object('error','locked');
end;
$$;

create function public.mutate_gift(p_id uuid,p_hash text,p_delete boolean,p_name text,p_message text,p_wrap jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare t_id uuid;
begin
  select tree_id into t_id from public.gift where id=p_id and edit_key_hash=p_hash;
  if not found then return jsonb_build_object('error','forbidden'); end if;
  perform 1 from public.tree where id=t_id for update;
  if p_delete then
    delete from public.gift g using public.tree t where g.id=p_id and g.edit_key_hash=p_hash
      and g.tree_id=t.id and t.reveal_at>clock_timestamp();
  else
    update public.gift g set sender_name_enc=coalesce(p_name,g.sender_name_enc),
      message_enc=coalesce(p_message,g.message_enc),wrap=coalesce(p_wrap,g.wrap),updated_at=clock_timestamp()
      from public.tree t where g.id=p_id and g.edit_key_hash=p_hash
      and g.tree_id=t.id and t.reveal_at>clock_timestamp();
  end if;
  if not found then return jsonb_build_object('error','locked'); end if;
  return jsonb_build_object('ok',true);
end;
$$;

create function public.hide_gift(p_id uuid,p_tree_id uuid,p_reason text) returns jsonb
language plpgsql set search_path = '' as $$
declare t public.tree;
begin
  select * into t from public.tree where id=p_tree_id and reveal_at>clock_timestamp()-interval '1 year' for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if not exists(select 1 from public.gift where id=p_id and tree_id=t.id) then return jsonb_build_object('error','forbidden'); end if;
  if p_reason is not null then
    if clock_timestamp()<t.reveal_at then return jsonb_build_object('error','locked'); end if;
    insert into public.report(gift_id,reason) values(p_id,p_reason) on conflict(gift_id) do nothing;
  end if;
  update public.gift set hidden=true,slot=null,updated_at=clock_timestamp() where id=p_id and tree_id=t.id;
  return jsonb_build_object('ok',true);
end;
$$;

create function public.purge_expired() returns jsonb
language plpgsql set search_path = '' as $$
declare n integer;
begin
  delete from public.tree where reveal_at<=clock_timestamp()-interval '1 year';
  get diagnostics n=row_count;
  delete from public.rate_limit where window_start<clock_timestamp()-interval '1 day';
  return jsonb_build_object('deleted',n);
end;
$$;

revoke execute on function public.valid_wrap(jsonb) from public,anon,authenticated;
revoke execute on function public.take_rate(text,integer,integer) from public,anon,authenticated;
revoke execute on function public.create_tree(text,text,text,date,text,text,integer,text) from public,anon,authenticated;
revoke execute on function public.create_gift(text,uuid,text,text,text,jsonb,text) from public,anon,authenticated;
revoke execute on function public.public_tree(text) from public,anon,authenticated;
revoke execute on function public.owner_messages(text,uuid) from public,anon,authenticated;
revoke execute on function public.sender_gift(uuid,text) from public,anon,authenticated;
revoke execute on function public.mutate_gift(uuid,text,boolean,text,text,jsonb) from public,anon,authenticated;
revoke execute on function public.hide_gift(uuid,uuid,text) from public,anon,authenticated;
revoke execute on function public.purge_expired() from public,anon,authenticated;
grant execute on function public.valid_wrap(jsonb),public.take_rate(text,integer,integer),
  public.create_tree(text,text,text,date,text,text,integer,text),
  public.create_gift(text,uuid,text,text,text,jsonb,text),public.public_tree(text),
  public.owner_messages(text,uuid),public.sender_gift(uuid,text),
  public.mutate_gift(uuid,text,boolean,text,text,jsonb),public.hide_gift(uuid,uuid,text),
  public.purge_expired() to service_role;
