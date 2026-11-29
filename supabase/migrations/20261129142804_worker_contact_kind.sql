alter table public.contacts
  drop constraint contacts_kind_check,
  add constraint contacts_kind_check check (kind in ('client', 'supplier', 'provider', 'worker')),
  add constraint contacts_worker_profession_check check (
    kind <> 'worker' or profession in ('Mestre de obra', 'Pedreiro', 'Servente')
  );

alter policy contact_insert on public.contacts
with check (
  (select private.current_role()) in ('admin', 'finance', 'sales')
  or ((select private.current_role()) = 'works' and kind in ('supplier', 'provider', 'worker'))
);

alter policy member_read on public.contacts
using (
  (select private.current_role()) in ('admin', 'finance', 'sales')
  or ((select private.current_role()) = 'works' and kind in ('supplier', 'provider', 'worker'))
);
