begin;
insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000081','local@example.invalid');
update public.profiles set ativo=true,role='Analista' where id='00000000-0000-4000-8000-000000000081';
insert into public.obras(id,nome) values('00000000-0000-4000-8000-000000000082','Fixture exclusão local');
insert into public.acessos_obras values('00000000-0000-4000-8000-000000000081','00000000-0000-4000-8000-000000000082');
insert into public.locais(id,obra_id,nome) values
('00000000-0000-4000-8000-000000000083','00000000-0000-4000-8000-000000000082','Livre'),
('00000000-0000-4000-8000-000000000084','00000000-0000-4000-8000-000000000082','Com nota'),
('00000000-0000-4000-8000-000000000086','00000000-0000-4000-8000-000000000082','Com mapa');
insert into public.mapas(id,obra_id,local_id,peca,desde,ate) values
('00000000-0000-4000-8000-000000000087','00000000-0000-4000-8000-000000000082','00000000-0000-4000-8000-000000000086','Fixture','2026-12-09','2026-12-09');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000081","role":"authenticated"}',true);
select public.salvar_nota('{"id":"00000000-0000-4000-8000-000000000085","obra_id":"00000000-0000-4000-8000-000000000082","local_id":"00000000-0000-4000-8000-000000000084","numero":"001","data":"2026-12-09","fck":30,"slump":"12","volume":8}',null);
do $$
begin
 begin
  perform public.excluir_local('00000000-0000-4000-8000-000000000083','00000000-0000-4000-8000-000000000082','Nome antigo');
  raise exception 'Nome divergente aceito';
 exception when serialization_failure then null;end;
 begin
  perform public.excluir_local('00000000-0000-4000-8000-000000000084','00000000-0000-4000-8000-000000000082','Com nota');
  raise exception 'Local com nota excluído';
 exception when object_not_in_prerequisite_state then null;end;
 begin
  perform public.excluir_local('00000000-0000-4000-8000-000000000086','00000000-0000-4000-8000-000000000082','Com mapa');
  raise exception 'Local com mapa excluído';
 exception when object_not_in_prerequisite_state then null;end;
 if not exists(select 1 from public.mapas where id='00000000-0000-4000-8000-000000000087') then raise exception 'Mapa removido';end if;
 perform public.excluir_local('00000000-0000-4000-8000-000000000083','00000000-0000-4000-8000-000000000082','Livre');
 if exists(select 1 from public.locais where id='00000000-0000-4000-8000-000000000083') then raise exception 'Local livre preservado';end if;
 if not exists(select 1 from public.notas where id='00000000-0000-4000-8000-000000000085') then raise exception 'Nota removida';end if;
end $$;
reset role;
update public.profiles set role='Cliente' where id='00000000-0000-4000-8000-000000000081';
set local role authenticated;
do $$ begin
 begin
  perform public.excluir_local('00000000-0000-4000-8000-000000000084','00000000-0000-4000-8000-000000000082','Com nota');
  raise exception 'Cliente exclui';
 exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.excluir_local(uuid,uuid,text)','execute') then raise exception 'Anon executa';end if;
end $$;
reset role;
rollback;
