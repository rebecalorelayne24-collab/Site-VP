"use client";
import {useEffect,useMemo,useState} from "react";
type Module={id:string;title:string;href:string};
type Step={title:string;description:string;target:string;kind?:string};
const explanations:Record<string,string>={
 painel_executivo:"Reúne indicadores e informações consolidadas para acompanhar a situação da Vice-Presidência e apoiar decisões. Consulte os dados e observe os períodos e critérios apresentados.",
 precificacao:"Área para estruturar a precificação dos serviços, analisar custos e parâmetros e preparar propostas comerciais. Confira os dados do serviço e revise os valores antes de utilizar os documentos gerados.",
 financeiro:"Centraliza o acompanhamento financeiro: contas, movimentações, fluxo de caixa, conciliações, reservas e planejamento. Confira os dados importados e confirme as informações antes de registrar movimentações.",
 eventos:"Permite planejar e acompanhar eventos, registrando informações, orçamento, despesas, vendas e resultados. Utilize o cadastro do evento para manter os dados organizados e acompanhar pendências.",
 reembolsos:"A assessora registra as solicitações recebidas dos membros e acompanha os documentos e comprovantes. A Vice-Presidente pode analisar cada pedido e autorizar ou recusar conforme o processo interno.",
 contratos:"Organiza o acompanhamento dos contratos, seus dados, prazos, parcelas e recebimentos. Mantenha os registros atualizados para facilitar o controle das obrigações.",
 documentos:"Centraliza a organização e consulta dos documentos da Vice-Presidência. Classifique os arquivos na área e no período adequados para facilitar a localização e preservar o histórico.",
 equipe:"Acompanha o desenvolvimento das integrantes por meio de avaliações, metas e registros de feedback. Utilize os registros para orientar o desenvolvimento e acompanhar a evolução individual.",
 processos:"Organiza tarefas, responsáveis, prazos e andamento das atividades. Atualize o status das entregas e registre informações para manter a continuidade dos processos.",
 academia:"Reúne trilhas de aprendizagem, materiais, vídeos, links e capacitações. Marque os conteúdos concluídos para acompanhar seu progresso individual.",
 auditoria:"Área destinada à consulta dos registros de atividades e alterações da plataforma, permitindo acompanhar ações e apoiar a transparência e a rastreabilidade."
};
export default function InteractiveGuide({userId,modules}:{userId:string;modules:Module[]}){
 const [open,setOpen]=useState(false),[step,setStep]=useState(0),[ready,setReady]=useState(false);
 const steps=useMemo<Step[]>(()=>[
  {title:"Bem-vinda à plataforma!",description:"Este guia vai apresentar a página inicial e percorrer os módulos disponíveis para o seu perfil. Avance no seu ritmo; você pode voltar, pular ou encerrar quando quiser.",target:""},
  {title:"Menu de navegação",description:"O menu lateral reúne os espaços de trabalho por área. Ao selecionar um módulo, você abre sua página e encontra as ferramentas correspondentes. Os itens exibidos respeitam suas permissões.",target:".sidebar"},
  {title:"Acesso rápido",description:"Os atalhos da página inicial levam diretamente a alguns dos módulos mais utilizados. Você também pode chegar a todos eles pelo menu lateral.",target:".shortcut-grid"},
  {title:"Seu perfil e opções de acesso",description:"Aqui você identifica a conta conectada e encontra as opções disponíveis para sua sessão. Mantenha seus dados de acesso protegidos.",target:".top-actions"},
  ...modules.filter(m=>m.id!=="home").map(m=>({title:m.title,description:explanations[m.id]||"Acesse este módulo pelo menu para consultar as ferramentas e informações disponibilizadas conforme suas permissões.",target:m.href&&m.href!=="#"?'.sidebar a[href="'+m.href+'"]':".sidebar",kind:m.id})),
  {title:"Pronto para começar!",description:"Este é o fim do tour geral. Você pode reabrir o guia pelo botão “Como usar o site” sempre que precisar. Para aprender os procedimentos com mais detalhes, consulte os materiais e trilhas da Academia da VP.",target:""}
 ],[modules]);
 useEffect(()=>{setReady(true);try{if(!localStorage.getItem("vp-tour-v2-"+userId)){setOpen(true);}}catch{}},[userId]);
 useEffect(()=>{if(!open)return;const selector=steps[step]?.target;const el=selector?document.querySelector(selector):null;document.querySelectorAll(".vp-tour-highlight").forEach(n=>n.classList.remove("vp-tour-highlight"));if(el){el.classList.add("vp-tour-highlight");el.scrollIntoView({behavior:"smooth",block:"center"});}return()=>{el?.classList.remove("vp-tour-highlight");};},[open,step,steps]);
 function close(){setOpen(false);try{localStorage.setItem("vp-tour-v2-"+userId,"done");}catch{}}
 if(!ready||!steps.length)return null;
 return <><button className="guide-launcher" onClick={()=>{setStep(0);setOpen(true);}}>ⓘ Como usar o site</button>{open&&<aside className="module-guide-panel" role="dialog" aria-modal="false" aria-labelledby="guide-title"><header><div><span>GUIA INTERATIVO · FARMÁCIA JR.</span><small>Conheça a plataforma</small></div><button onClick={close} aria-label="Fechar tutorial">×</button></header><div className="module-guide-progress"><i style={{width:((step+1)/steps.length*100)+"%"}}/></div><div className="module-guide-body"><span className="eyebrow">ETAPA {step+1} DE {steps.length}</span><h2 id="guide-title">{steps[step].title}</h2><p>{steps[step].description}</p>{steps[step].kind&&<aside>Dica: você pode abrir este módulo pelo menu lateral depois de concluir o tutorial.</aside>}<small className="module-guide-intro">Avance no seu ritmo. Você pode voltar, pular ou encerrar quando quiser.</small></div><footer><button className="secondary-button" onClick={close}>Pular tutorial</button><div><button className="secondary-button" disabled={step===0} onClick={()=>setStep(s=>Math.max(0,s-1))}>Voltar</button><button className="primary-button" onClick={()=>step===steps.length-1?close():setStep(s=>s+1)}>{step===steps.length-1?"Concluir":"Próximo"}</button></div></footer></aside>}</>;
}
