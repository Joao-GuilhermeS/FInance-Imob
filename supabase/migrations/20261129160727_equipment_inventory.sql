create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  category text not null check (category in ('machine', 'tool', 'other')),
  asset_code text not null check (length(trim(asset_code)) between 1 and 40),
  description text not null default '' check (length(description) <= 2000),
  property_id uuid references public.properties(id),
  service text not null default '' check (length(service) <= 160),
  expense_id uuid unique references public.expenses(id),
  cost_kind text check (cost_kind in ('purchase', 'rent')),
  revision integer not null default 1,
  check ((property_id is null and service = '') or (property_id is not null and length(trim(service)) > 0)),
  check ((expense_id is null) = (cost_kind is null))
);

create unique index equipment_asset_code on public.equipment (lower(asset_code));
create index equipment_property on public.equipment (property_id) where property_id is not null;

create table public.equipment_movements (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id),
  from_property_id uuid references public.properties(id),
  to_property_id uuid references public.properties(id),
  from_service text not null default '',
  to_service text not null default '',
  moved_at timestamptz not null default clock_timestamp(),
  actor_id uuid,
  actor_name text
);

create index equipment_movements_history on public.equipment_movements (equipment_id, moved_at desc);
create index equipment_movements_from_property on public.equipment_movements (from_property_id);
create index equipment_movements_to_property on public.equipment_movements (to_property_id);

alter table public.equipment enable row level security;
alter table public.equipment_movements enable row level security;
revoke all on public.equipment, public.equipment_movements from public, anon, authenticated;
grant select on public.equipment, public.equipment_movements to authenticated;

create policy equipment_read on public.equipment for select to authenticated
using ((select private.current_role()) in ('admin', 'finance', 'works'));
create policy equipment_movements_read on public.equipment_movements for select to authenticated
using ((select private.current_role()) in ('admin', 'finance', 'works'));

create function private.log_equipment_movement()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.equipment_movements
    (equipment_id, from_property_id, to_property_id, from_service, to_service, actor_id, actor_name)
  values (new.id, old.property_id, new.property_id, coalesce(old.service, ''), new.service,
    auth.uid(), (select name from public.profiles where id = auth.uid()));
  return new;
end;
$$;

revoke all on function private.log_equipment_movement() from public, anon, authenticated;
create trigger equipment_allocated_at_creation after insert on public.equipment
for each row when (new.property_id is not null) execute function private.log_equipment_movement();
create trigger equipment_location_changed after update of property_id, service on public.equipment
for each row when (old.property_id is distinct from new.property_id or old.service is distinct from new.service)
execute function private.log_equipment_movement();

create function private.check_equipment_location(p_property uuid, p_service text)
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  if p_property is not null then
    perform 1 from public.properties where id = p_property and kind = 'house' for share;
    if not found then raise exception 'Selecione uma casa ou obra válida.'; end if;
    if length(p_service) not between 1 and 160 then raise exception 'Informe o serviço ou a etapa.'; end if;
  end if;
end;
$$;
revoke all on function private.check_equipment_location(uuid, text) from public, anon, authenticated;

create function private.save_equipment(
  p_id uuid, p_request uuid, p_revision integer, p_name text, p_category text, p_code text,
  p_description text, p_property uuid, p_service text, p_cost bigint, p_cost_kind text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  item public.equipment;
  item_id uuid := coalesce(p_id, p_request);
  linked_expense uuid;
  today_br date := (now() at time zone 'America/Sao_Paulo')::date;
  service_value text := case when p_property is null then '' else trim(coalesce(p_service, '')) end;
begin
  perform private.require_role(array['admin', 'finance', 'works']);
  if p_request is null then raise exception 'Solicitação inválida.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(item_id::text, 1));
  select * into item from public.equipment where id = item_id for update;
  if p_id is null and found then return item_id; end if;
  if p_id is not null and (not found or item.revision is distinct from p_revision) then
    raise exception 'O equipamento mudou. Atualize a tela antes de salvar.';
  end if;
  perform private.check_equipment_location(p_property, service_value);

  linked_expense := item.expense_id;
  if linked_expense is not null and (p_cost is not null or p_cost_kind is not null) then
    raise exception 'O custo já está registrado em Despesas Gerais.';
  end if;
  if p_cost is not null and p_cost not between 0 and 1000000000000 then
    raise exception 'Informe um custo válido.';
  end if;
  if p_cost > 0 then
    if p_cost_kind is null or p_cost_kind not in ('purchase', 'rent') then
      raise exception 'Selecione aquisição ou locação.';
    end if;
    -- Inventário também pode gerar despesa geral sem imóvel pelo perfil Obras.
    -- A data e o valor são registrados no formato padrão de despesas.
    insert into public.expenses
      (request_id, property_id, description, category, amount_cents, due_on, purchased_on, unit, classification, created_by)
    values (p_request, p_property,
      (case when p_cost_kind = 'purchase' then 'Aquisição de equipamento: ' else 'Locação de equipamento: ' end) || trim(p_name),
      'equipment', p_cost, today_br, today_br, 'registro', 'Inventário', auth.uid())
    returning id into linked_expense;
  end if;

  if p_id is null then
    insert into public.equipment (id, name, category, asset_code, description, property_id, service, expense_id, cost_kind)
    values (item_id, trim(p_name), p_category, upper(trim(p_code)), trim(coalesce(p_description, '')), p_property,
      service_value, linked_expense, case when linked_expense is not null then p_cost_kind end);
  else
    update public.equipment
    set name = trim(p_name), category = p_category, asset_code = upper(trim(p_code)),
      description = trim(coalesce(p_description, '')), property_id = p_property, service = service_value,
      expense_id = linked_expense, cost_kind = coalesce(item.cost_kind, case when linked_expense is not null then p_cost_kind end),
      revision = item.revision + 1
    where id = item_id;
  end if;
  return item_id;
exception
  when unique_violation then
    raise exception 'Já existe um equipamento com este código ou uma despesa com esta solicitação.'
      using errcode = '23505';
end;
$$;

create function public.save_equipment(
  p_id uuid, p_request uuid, p_revision integer, p_name text, p_category text, p_code text,
  p_description text, p_property uuid, p_service text, p_cost bigint, p_cost_kind text
)
returns uuid language sql security invoker set search_path = ''
as $$
  select private.save_equipment(p_id, p_request, p_revision, p_name, p_category, p_code,
    p_description, p_property, p_service, p_cost, p_cost_kind)
$$;

create function private.move_equipment(p_id uuid, p_revision integer, p_property uuid, p_service text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  service_value text := case when p_property is null then '' else trim(coalesce(p_service, '')) end;
begin
  perform private.require_role(array['admin', 'finance', 'works']);
  perform 1 from public.equipment where id = p_id and revision = p_revision for update;
  if not found then raise exception 'O equipamento mudou. Atualize a tela antes de movimentá-lo.'; end if;
  perform private.check_equipment_location(p_property, service_value);
  update public.equipment set property_id = p_property, service = service_value, revision = revision + 1 where id = p_id;
end;
$$;

create function public.move_equipment(p_id uuid, p_revision integer, p_property uuid, p_service text)
returns void language sql security invoker set search_path = ''
as $$ select private.move_equipment(p_id, p_revision, p_property, p_service) $$;

revoke all on function private.save_equipment(uuid, uuid, integer, text, text, text, text, uuid, text, bigint, text),
  public.save_equipment(uuid, uuid, integer, text, text, text, text, uuid, text, bigint, text),
  private.move_equipment(uuid, integer, uuid, text), public.move_equipment(uuid, integer, uuid, text)
from public, anon, authenticated;
grant execute on function private.save_equipment(uuid, uuid, integer, text, text, text, text, uuid, text, bigint, text),
  public.save_equipment(uuid, uuid, integer, text, text, text, text, uuid, text, bigint, text),
  private.move_equipment(uuid, integer, uuid, text), public.move_equipment(uuid, integer, uuid, text)
to authenticated;
