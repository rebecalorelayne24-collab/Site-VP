"use client";
import {useEffect,useState} from "react";
type Step={title:string;description:string;target:string};
export default function InteractiveGuide({userId,modules}:{userId:string;modules:string[]}){
 const [open,setOpen]=useState(false),[step,setStep]=useState(0),[ready,setReady]=useState(false);
 const steps:Step[]=[
  {title:"Bem-vinda à plataforma!",description:"Este guia apresenta a organização do espaço da Vice-Presidência. Você pode avançar, voltar ou encerrar quando quiser.",target:""},
  {title:"Menu de navegação",description:"Aqui ficam os módulos da plataforma, organizados por área. Os itens exibidos respeitam suas permissões individuais.",target:".sidebar"},
  {title:"Acesso rápido",description:"Estes atalhos levam diretamente às áreas de trabalho mais utilizadas. Selecione um módulo para abrir suas ferramentas.",target:".shortcut-grid"},
  {title:"Seu perfil",description:"Confira sua identificação e utilize as opções disponíveis na sua conta.",target:".top-actions"},
  {title:"Aprenda a usar cada módulo",description:"Cada área possui seus próprios processos. A Academia da VP reúne materiais e capacitações para aprofundar o aprendizado.",target:""}
 ];
 const visible=steps.filter((s,i)=>i!==2||modules.length>0);
 useEffect(()=>{setReady(true);try{if(!localStorage.getItem("vp-tour-v1-"+userId)){setOpen(true);}}catch{}},[userId]);
 useEffect(()=>{if(!open)return;const selector=visible[step]?.target;const el=selector?document.querySelector(selector):null;document.querySelectorAll(".vp-tour-highlight").forEach(n=>n.classList.remove("vp-tour-highlight"));if(el)el.classList.add("vp-tour-highlight");return()=>{el?.classList.remove("vp-tour-highlight");};},[open,step]);
 function close(){setOpen(false);try{localStorage.setItem("vp-tour-v1-"+userId,"done");}catch{}}
 if(!ready)return null;
 return <><button className="guide-launcher" onClick={()=>{setStep(0);setOpen(true);}}>ⓘ Como usar o site</button>{open&&<div className="guide-backdrop"><section className="guide-dialog" role="dialog" aria-modal="true" aria-labelledby="guide-title"><div className="guide-top"><span>GUIA INTERATIVO · FARMÁCIA JR.</span><button onClick={close} aria-label="Fechar tutorial">×</button></div><div className="guide-progress">{visible.map((_,i)=><i key={i} className={i<=step?"active":""}/>)}</div><span className="eyebrow">PASSO {step+1} DE {visible.length}</span><h2 id="guide-title">{visible[step].title}</h2><p>{visible[step].description}</p>{step===visible.length-1&&<div className="guide-modules">{modules.slice(0,8).map(m=><span key={m}>{m}</span>)}</div>}<div className="guide-actions"><button className="secondary-button" onClick={close}>Pular tutorial</button><div><button className="secondary-button" disabled={step===0} onClick={()=>setStep(s=>Math.max(0,s-1))}>Voltar</button><button className="primary-button" onClick={()=>step===visible.length-1?close():setStep(s=>s+1)}>{step===visible.length-1?"Concluir":"Próximo"}</button></div></div></section></div>}</>;
}
