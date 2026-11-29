create or replace function private.register_purchase(p_request uuid,p_property uuid,p_contact uuid,p_description text,p_category text,p_amount bigint,p_purchased date,p_due date,p_notes text,p_quantity numeric,p_unit text,p_classification text)
returns uuid language plpgsql security definer set search_path=''
as $$ declare previous public.expenses; payload jsonb; result uuid; quantity numeric; unit text; begin
 perform private.require_role(array['admin','finance','works']);
 if p_request is null or p_purchased is null or p_purchased>(now() at time zone 'America/Sao_Paulo')::date or p_due is null then raise exception 'Informe a data da compra (até hoje) e o vencimento.'; end if;
 if p_property is null and private.current_role()='works' then raise exception 'Selecione o imóvel ou obra.'; end if;
 if p_category is null or p_category not in ('materials','labor','services','other','taxes','commission','freight','equipment','utilities') then raise exception 'Selecione uma categoria de compra ou despesa.'; end if;
 if length(trim(coalesce(p_description,''))) not between 2 and 2000 or length(coalesce(p_notes,''))>2000 or length(trim(coalesce(p_classification,'')))>80 then raise exception 'Confira a descrição, a classificação e as observações.'; end if;
 if p_amount is null or p_amount not between 1 and 1000000000000 then raise exception 'Informe um valor total maior que zero.'; end if;
 quantity:=coalesce(p_quantity,1); unit:=coalesce(nullif(trim(p_unit),''),'registro');
 if quantity<=0 or quantity>=1000000000 or round(quantity,3)<>quantity or length(unit)>30 then raise exception 'Confira a quantidade (até três casas decimais) e a unidade.'; end if;
 payload:=jsonb_build_object('property',p_property,'contact',p_contact,'description',trim(p_description),'category',p_category,'amount',p_amount,'purchased',p_purchased,'due',p_due,'notes',trim(coalesce(p_notes,'')),'quantity',quantity,'unit',unit,'classification',trim(coalesce(p_classification,'')));
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into previous from public.expenses where request_id=p_request;
 if found then
  if previous.purchase_terms is distinct from payload or previous.created_by is distinct from auth.uid() then raise exception 'Esta solicitação já foi utilizada com outros dados. Atualize a tela.'; end if;
  return previous.id;
 end if;
 if p_property is not null then
  perform 1 from public.properties where id=p_property for share;
  if not found then raise exception 'Imóvel não encontrado.'; end if;
 end if;
 if p_contact is not null then
  perform 1 from public.contacts where id=p_contact and kind in ('supplier','provider','worker') for share;
  if not found then raise exception 'Selecione um fornecedor, prestador ou trabalhador válido.'; end if;
  if p_property is null and exists (select 1 from public.contacts where id=p_contact and kind='worker') then raise exception 'Selecione a obra da despesa do trabalhador.'; end if;
 end if;
 insert into public.expenses(request_id,property_id,contact_id,description,category,quantity,unit,amount_cents,due_on,purchased_on,notes,classification,created_by,purchase_terms)
 values(p_request,p_property,p_contact,trim(p_description),p_category,quantity,unit,p_amount,p_due,p_purchased,trim(coalesce(p_notes,'')),trim(coalesce(p_classification,'')),auth.uid(),payload) returning id into result;
 return result;
end $$;

create table public.worker_allocations (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.contacts(id),
  property_id uuid not null references public.properties(id),
  started_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  check (ended_at is null or ended_at >= started_at)
);

create unique index worker_allocations_one_current
  on public.worker_allocations(worker_id) where ended_at is null;
create index worker_allocations_worker_history on public.worker_allocations(worker_id, started_at);
create index worker_allocations_property on public.worker_allocations(property_id);

alter table public.worker_allocations enable row level security;
revoke all on public.worker_allocations from public, anon, authenticated;
grant select on public.worker_allocations to authenticated;
create policy worker_allocations_read on public.worker_allocations for select to authenticated
using ((select private.current_role()) in ('admin', 'finance', 'works'));

create function private.set_worker_allocation(p_worker uuid, p_property uuid, p_expected uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_allocation public.worker_allocations;
  changed_at timestamptz;
begin
  perform private.require_role(array['admin', 'finance', 'works']);

  -- Serialize changes even when the worker has no active allocation.
  perform 1 from public.contacts
  where id = p_worker and kind = 'worker'
    and profession in ('Mestre de obra', 'Pedreiro', 'Servente')
  for update;
  if not found then raise exception 'Selecione um trabalhador com função válida.'; end if;

  select * into current_allocation from public.worker_allocations
  where worker_id = p_worker and ended_at is null;
  if current_allocation.property_id is not distinct from p_property then return; end if;
  if current_allocation.id is distinct from p_expected then
    raise exception 'A alocação mudou. Atualize os dados antes de tentar novamente.';
  end if;

  if p_property is not null then
    perform 1 from public.properties
    where id = p_property and kind = 'house' and construction_status in ('building', 'finishing')
    for share;
    if not found then raise exception 'Selecione uma obra em andamento.'; end if;
  end if;

  changed_at := clock_timestamp();
  if current_allocation.id is not null then
    update public.worker_allocations set ended_at = changed_at where id = current_allocation.id;
  end if;
  if p_property is not null then
    insert into public.worker_allocations(worker_id, property_id, started_at)
    values (p_worker, p_property, changed_at);
  end if;
end;
$$;

create function public.set_worker_allocation(p_worker uuid, p_property uuid, p_expected uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.set_worker_allocation(p_worker, p_property, p_expected) $$;
revoke all on function public.set_worker_allocation(uuid, uuid, uuid),
  private.set_worker_allocation(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.set_worker_allocation(uuid, uuid, uuid),
  private.set_worker_allocation(uuid, uuid, uuid) to authenticated;

create function private.end_reclassified_worker_allocation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.worker_allocations set ended_at = clock_timestamp()
  where worker_id = new.id and ended_at is null;
  return new;
end;
$$;
revoke all on function private.end_reclassified_worker_allocation() from public, anon, authenticated;
create trigger end_reclassified_worker_allocation after update of kind on public.contacts
for each row when (old.kind = 'worker' and new.kind <> 'worker')
execute function private.end_reclassified_worker_allocation();

-- The Obras role can see payment amounts for labor without access to cash accounts.
create function private.team_expense_payments()
returns table (id uuid, expense_id uuid, property_id uuid, occurred_on date, amount_cents bigint, reversal_of uuid)
language sql stable security definer set search_path = ''
as $$
  select l.id, e.id, coalesce(l.property_id, e.property_id), l.occurred_on, l.amount_cents, l.reversal_of
  from public.expenses e
  join public.ledger l on l.expense_id = e.id
  left join public.contacts c on c.id = e.contact_id
  where (select private.current_role()) = 'works'
    and e.category not in ('acquisition', 'refund')
    and (e.category in ('labor', 'services') or c.kind = 'worker'
      or exists (select 1 from public.worker_allocations a where a.worker_id = e.contact_id))
$$;
revoke all on function private.team_expense_payments() from public, anon, authenticated;
grant execute on function private.team_expense_payments() to authenticated;
create view public.team_expense_payments with (security_invoker = true)
as select * from private.team_expense_payments();
revoke all on public.team_expense_payments from public, anon, authenticated;
grant select on public.team_expense_payments to authenticated;
