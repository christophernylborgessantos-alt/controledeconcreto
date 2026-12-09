import {supabase} from './supabase.js';
export {definirSenhaNoAcesso} from './supabase.js';
import {idades,validarNota,esperadoFck} from './regras.js';

function erroBanco(error) {
  if (error.code==='55000') return 'Este local possui notas ou mapas vinculados. Corrija o local desses registros antes de excluí-lo.';
  if (error.code==='40001') return 'Este registro foi alterado por outra pessoa. Recarregue antes de continuar.';
  if (error.code==='23505') return 'Já existe um registro com esses dados nesta obra.';
  if (error.code==='42501') return 'Seu perfil não possui autorização para esta operação.';
  if (['23514','23503','22P02','22003'].includes(error.code)) return 'Confira os valores e o local da obra. Use números finitos, menores que 1 bilhão, com até seis casas decimais.';
  return 'Não foi possível concluir a operação. Confira sua conexão e tente novamente.';
}
async function conferir(promise) {
  const {data,error} = await promise;
  if (error) throw Error(erroBanco(error));
  return data;
}
async function todos(query,ordem='id'){
  const linhas=[];
  for(let inicio=0;;inicio+=500){
    const pagina=await conferir(query.order(ordem).range(inicio,inicio+499));
    linhas.push(...pagina);
    if(pagina.length<500)return linhas;
  }
}
function validarResistencias(ensaios) {
  for (const idade of idades) {
    const e=ensaios[idade];
    if (!e || e.resultados?.length!==2 || [e.esperado,...e.resultados].some(v=>v!==null&&(!Number.isFinite(v)||v<0))) {
      throw Error('Use resistências iguais ou maiores que zero; o segundo resultado de cada idade é opcional.');
    }
  }
}
export function criarDados(cliente) {
  function conectar() {
    if (!cliente) throw Error('Configure a conexão Supabase para entrar no sistema.');
    return cliente;
  }
  async function chamarFuncao(nome,body,fallback){
    const {data,error}=await conectar().functions.invoke(nome,{body});
    if(error){
      let mensagem=fallback;
      if(error.context?.json){try{mensagem=(await error.context.json()).erro||mensagem}catch{/* Resposta de erro sem JSON. */}}
      throw Error(mensagem);
    }
    return data;
  }
  const gestao=body=>chamarFuncao('usuarios',body,'Não foi possível concluir a gestão de usuários. Entre novamente ou tente recarregar.');
  const drive=body=>chamarFuncao('relatorios-drive',body,'Não foi possível consultar os laudos do Drive. Confira a configuração da obra e tente novamente.');
  return {
    async excluirLocal(local){
      if(!local?.id||!local.obra_id||!local.nome)throw Error('Selecione o local a excluir.');
      return conferir(conectar().rpc('excluir_local',{p_id:local.id,p_obra:local.obra_id,p_nome:local.nome}));
    },
    listarRelatoriosDrive:obra=>drive({acao:'listar',obra}),
    baixarRelatorioDrive:(obra,id)=>drive({acao:'baixar',obra,id}),
    obterUltimoUploadLaudo:obra=>conferir(conectar().from('ultimo_upload_laudo').select('arquivo,origem,confirmado_em,notas_atualizadas').eq('obra_id',obra).maybeSingle()),
    importarLaudo:(obra,linhas,arquivo,origem)=>conferir(conectar().rpc('importar_laudo',{
      p_obra:obra,p_linhas:linhas,p_arquivo:arquivo,p_origem:origem
    })),
    async importarEnsaios(obra,linhas){
      if(!obra||!Array.isArray(linhas)||!linhas.length||linhas.length>500)throw Error('Selecione a obra e atualize entre 1 e 500 notas.');
      return conferir(conectar().rpc('importar_resultados_ensaios',{p_obra:obra,p_linhas:linhas}));
    },
    async importarNotas(obra,linhas){
      if(!obra||!Array.isArray(linhas)||!linhas.length||linhas.length>500)throw Error('Selecione a obra e importe entre 1 e 500 notas novas.');
      return conferir(conectar().rpc('importar_notas',{p_obra:obra,p_linhas:linhas}));
    },
    async listarMapas(obra){return (await todos(conectar().from('mapas').select('id,obra_id,local_id,peca,desde,ate,versao').eq('obra_id',obra))).sort((a,b)=>b.desde.localeCompare(a.desde))},
    async obterMapa(id){
      const mapa=await conferir(conectar().from('mapas').select('id,obra_id,local_id,peca,desde,ate,imagem,versao').eq('id',id).single());
      const itens=await todos(conectar().from('mapa_itens').select('nota_id,betoneira,inicio,termino').eq('mapa_id',id),'nota_id');
      const atual=await conferir(conectar().from('mapas').select('versao').eq('id',id).single());
      if(atual.versao!==mapa.versao)throw Error('Este mapa foi alterado durante o carregamento. Recarregue antes de continuar.');
      return {...mapa,itens};
    },
    async salvarMapa(mapa){
      if(!mapa.peca.trim()||!mapa.local_id||!mapa.desde||!mapa.ate||mapa.ate<mapa.desde)throw Error('Informe peça, local e período válido.');
      if(mapa.imagem&&!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(mapa.imagem))throw Error('Use uma imagem JPG, PNG ou WebP.');
      if(mapa.imagem?.length>2800000)throw Error('A imagem deve ter até 2 MB.');
      return conferir(conectar().rpc('salvar_mapa',{p_mapa:mapa,p_versao:mapa.versao??null}));
    },
    async excluirMapa(mapa){return conferir(conectar().rpc('excluir_mapa',{p_id:mapa.id,p_versao:mapa.versao}))},
    async listarObrasUsuarios(){return (await gestao({acao:'obras_catalogo'})).obras},
    async listarObrasUsuario(id){return (await gestao({acao:'obras_usuario',id})).obras},
    async liberarObrasUsuario(id,obras){return gestao({acao:'salvar_obras',id,obras})},
    async excluirUsuario(id,nome){return gestao({acao:'excluir',id,nome})},
    async listarUsuarios(){return (await gestao({acao:'listar'})).usuarios},
    async gerarLinkAcesso(usuario){return gestao({acao:'link_acesso',id:usuario.id})},
    async convidarUsuario(usuario){return gestao({acao:'convidar',nome:usuario.nome,email:usuario.email,role:usuario.role})},
    async alterarUsuario(usuario){return gestao({acao:'alterar',id:usuario.id,nome:usuario.nome,role:usuario.role,ativo:usuario.ativo})},
    async entrar(email,senha) {
      const {data,error}=await conectar().auth.signInWithPassword({email,password:senha});
      if (error) throw Error('Não foi possível entrar. Confira e-mail e senha ou solicite seu convite.');
      return data.session;
    },
    async sair() { await conferir(conectar().auth.signOut()); },
    async definirSenha(senha) {
      if(senha.length<8)throw Error('Use uma senha com pelo menos oito caracteres.');
      await conferir(conectar().auth.updateUser({password:senha}));
    },
    async recuperarSenha(email) {
      await conferir(conectar().auth.resetPasswordForEmail(email,{redirectTo:globalThis.location?.origin}));
    },
    async sessaoAtual() { return (await conferir(conectar().auth.getSession())).session; },
    observarSessao(callback) { return conectar().auth.onAuthStateChange((evento,sessao)=>callback(sessao,evento)).data.subscription; },
    async perfil(id) {
      const perfil=await conferir(conectar().from('profiles').select('id,nome,role,ativo,gestor_usuarios').eq('id',id).single());
      if (!perfil.ativo) throw Error('Seu acesso aguarda liberação de Christopher.');
      return perfil;
    },
    async carregar() {
      const c=conectar();
      const [obras,locais,notas]=await Promise.all([
        todos(c.from('obras').select('id,nome,tipo')),
        todos(c.from('locais').select('id,obra_id,nome,teorico,created_at')),
        todos(c.from('notas').select('id,obra_id,local_id,numero,data,fck,slump,volume,peca_estrutural,observacoes,versao,nao_estrutural,ensaios(idade,esperado,resultado_1,resultado_2)'))
      ]);
      return {obras:obras.sort((a,b)=>a.nome.localeCompare(b.nome)),locais:locais.map(l=>({...l,teorico:l.teorico===null?null:Number(l.teorico)})),notas:notas.map(n=>{
        const porIdade=Object.fromEntries(n.ensaios.map(e=>[e.idade,{esperado:esperadoFck(n.fck,e.idade),resultados:[e.resultado_1,e.resultado_2].map(v=>v===null?null:Number(v))}]));
        if (idades.some(i=>!porIdade[i])) throw Error('Esta nota está sem uma idade de ensaio. Solicite a conferência do cadastro.');
        return {...n,volume:Number(n.volume),fck:Number(n.fck),ensaios:porIdade};
      })};
    },
    async salvarNota(nota) {
      validarNota(nota,[]);
      return conferir(conectar().rpc('salvar_nota',{p_nota:{id:nota.id,obra_id:nota.obra_id,local_id:nota.local_id,numero:nota.numero.trim(),data:nota.data,fck:nota.fck,slump:nota.slump,volume:nota.volume,...(nota.peca_estrutural!==undefined?{peca_estrutural:(nota.peca_estrutural??'').trim()}:{})},p_versao:nota.versao??null}));
    },
    async salvarEnsaios(nota) {
      const ensaios=Object.fromEntries(idades.map(idade=>[idade,{...nota.ensaios[idade],esperado:esperadoFck(nota.fck,idade)}]));
      validarResistencias(ensaios);
      return conferir(conectar().rpc('salvar_ensaios',{p_id:nota.id,p_versao:nota.versao,p_ensaios:{...ensaios,nao_estrutural:nota.nao_estrutural===true},p_observacoes:nota.observacoes}));
    },
    async excluirNota(nota){
      return conferir(conectar().rpc('excluir_nota',{p_id:nota.id,p_versao:nota.versao}));
    },
    async excluirObra(obra){
      return conferir(conectar().rpc('excluir_obra',{p_id:obra.id,p_nome:obra.nome}));
    },
    async salvarTeorico(id,value) {
      if(value!==null&&(!Number.isFinite(value)||value<=0)) throw Error('O volume teórico deve ser maior que zero, ou ficar vazio.');
      return conferir(conectar().from('locais').update({teorico:value,updated_at:new Date().toISOString()}).eq('id',id).select('id').single());
    },
    async salvarObra(obra) {
      const campos={nome:obra.nome.trim(),tipo:obra.tipo.trim()};
      if(!campos.nome) throw Error('Informe o nome da obra.');
      const q=obra.id?conectar().from('obras').update({...campos,updated_at:new Date().toISOString()}).eq('id',obra.id):conectar().from('obras').insert(campos);
      // Na criação, o vínculo de leitura só existe após o gatilho AFTER INSERT.
      return conferir(obra.id?q.select('id').single():q);
    },
    async salvarLocal(local) {
      const nome=local.nome.trim();
      if(!nome||!local.obra_id) throw Error('Informe o nome do local e sua obra.');
      const teorico=local.teorico??null;
      if(!local.id&&teorico!==null&&(!Number.isFinite(teorico)||teorico<=0))throw Error('O volume teórico deve ser maior que zero, ou ficar vazio.');
      const q=local.id?conectar().from('locais').update({nome,updated_at:new Date().toISOString()}).eq('id',local.id):conectar().from('locais').insert({nome,obra_id:local.obra_id,teorico});
      return conferir(q.select('id').single());
    }
  };
}
export const {excluirLocal,obterUltimoUploadLaudo,importarLaudo,listarRelatoriosDrive,baixarRelatorioDrive,importarEnsaios,listarObrasUsuarios,listarObrasUsuario,liberarObrasUsuario,excluirUsuario,importarNotas,listarMapas,obterMapa,salvarMapa,excluirMapa,entrar,sair,definirSenha,recuperarSenha,sessaoAtual,observarSessao,perfil,carregar,salvarNota,salvarEnsaios,excluirNota,excluirObra,salvarTeorico,salvarObra,salvarLocal,listarUsuarios,convidarUsuario,alterarUsuario,gerarLinkAcesso}=criarDados(supabase);
