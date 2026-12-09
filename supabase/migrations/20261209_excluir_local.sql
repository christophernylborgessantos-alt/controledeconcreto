create function public.excluir_local(p_id uuid,p_obra uuid,p_nome text) returns uuid
language plpgsql security definer set search_path='' as $$
declare local_atual public.locais%rowtype;
begin
 if not public.perfil_editor() or not public.acessa_obra(p_obra) then
  raise exception 'Acesso de exclusão negado.' using errcode='42501';
 end if;
 perform id from public.obras where id=p_obra for no key update;
 select * into local_atual from public.locais where id=p_id and obra_id=p_obra for update;
 if not found or local_atual.nome is distinct from p_nome then
  raise exception 'Local alterado ou removido. Recarregue.' using errcode='40001';
 end if;
 if exists(select 1 from public.notas where local_id=p_id and obra_id=p_obra)
    or exists(select 1 from public.mapas where local_id=p_id and obra_id=p_obra) then
  raise exception 'Local vinculado a notas ou mapas.' using errcode='55000';
 end if;
 delete from public.locais where id=p_id and obra_id=p_obra;
 return p_id;
end;
$$;
revoke all on function public.excluir_local(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.excluir_local(uuid,uuid,text) to authenticated;
