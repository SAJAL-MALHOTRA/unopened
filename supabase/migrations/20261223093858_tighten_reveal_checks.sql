create or replace function public.create_tree(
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
    if (opening at time zone p_timezone)<>p_date::timestamp then
      return jsonb_build_object('error','invalid_date');
    end if;
  end if;
  if not public.take_rate(p_rate_key,60,5) then return jsonb_build_object('error','rate_limited'); end if;
  insert into public.tree(slug,owner_name,occasion,reveal_at,timezone,owner_key_hash)
    values(p_slug,p_owner_name,p_occasion,opening,p_timezone,p_owner_key_hash) returning * into t;
  return jsonb_build_object('slug',t.slug,'revealAt',t.reveal_at);
end;
$$;

create or replace function public.create_gift(
  p_slug text,p_id uuid,p_edit_key_hash text,p_sender_name_enc text,p_message_enc text,p_wrap jsonb,p_rate_key text
) returns jsonb
language plpgsql set search_path = '' as $$
declare t public.tree; existing public.gift; available integer;
begin
  select * into t from public.tree where slug=p_slug for update;
  if not found or t.reveal_at<=clock_timestamp()-interval '1 year' then return jsonb_build_object('error','not_found'); end if;
  if clock_timestamp()>=t.reveal_at then return jsonb_build_object('error','locked'); end if;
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

