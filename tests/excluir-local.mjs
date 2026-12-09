import assert from 'node:assert/strict';
import {criarDados} from '../src/lib/dados.js';
const local={id:'local',obra_id:'obra',nome:'Escada'};
const dados=criarDados({rpc:async(nome,params)=>{
  assert.equal(nome,'excluir_local');
  assert.deepEqual(params,{p_id:'local',p_obra:'obra',p_nome:'Escada'});
  return {data:'local'};
}});
assert.equal(await dados.excluirLocal(local),'local');
await assert.rejects(dados.excluirLocal({}),/Selecione o local/);
const vinculado=criarDados({rpc:async()=>({error:{code:'55000'}})});
await assert.rejects(vinculado.excluirLocal(local),/notas ou mapas vinculados/);
console.log('Exclusão de local: identidade, obra, nome e erro de vínculo verificados.');
