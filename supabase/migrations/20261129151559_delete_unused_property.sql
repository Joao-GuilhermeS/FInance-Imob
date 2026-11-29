create function private.delete_unused_property(p_property uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  property public.properties;
begin
  perform private.require_role(array['admin']);

  select * into property from public.properties where id = p_property for update;
  if not found then return; end if;

  if exists (
    select 1
    from storage.objects
    where bucket_id = 'documents' and name like 'properties/' || p_property::text || '/%'
  ) then
    raise exception 'Este imóvel tem documentos anexados e não pode ser excluído.';
  end if;

  delete from public.properties where id = p_property;
  insert into public.audit_log(actor_id, operation, entity, record_id, before_data)
  values (auth.uid(), 'DELETE', 'properties', p_property::text, to_jsonb(property));
exception
  when foreign_key_violation then
    raise exception 'Este imóvel possui registros vinculados e não pode ser excluído.'
      using errcode = '23503';
end;
$$;

create function public.delete_unused_property(p_property uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.delete_unused_property(p_property) $$;

revoke all on function private.delete_unused_property(uuid), public.delete_unused_property(uuid) from public, anon, authenticated;
grant execute on function private.delete_unused_property(uuid), public.delete_unused_property(uuid) to authenticated;
