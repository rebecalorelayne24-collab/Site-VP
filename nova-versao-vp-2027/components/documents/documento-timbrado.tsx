"use client";

import { ReactNode, useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";

type Props = { titulo: string; subtitulo: string; paisagem?: boolean; children?: ReactNode; copiarDe?: string };

export function Folha({ titulo, subtitulo, children, html }: Props & { html?: string }) {
  const departamento = <span>Departamento de Vice-Presidência<br /><b>Farmácia Jr. Consultoria</b></span>;
  return <div className="tb">
    <section className="tb-capa">
      <img className="tb-ondas" src="/timbrado/ondas.png" alt="" />
      <div className="tb-dep">{departamento}</div>
      <img className="tb-simbolo" src="/timbrado/simbolo.png" alt="" />
      <div className="tb-titulo"><b>{subtitulo}</b><h1>{titulo}</h1></div>
      <p className="tb-data">{new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}</p>
    </section>
    <img className="tb-marca" src="/timbrado/marca-dagua.png" alt="" />
    <div className="tb-cab">{departamento}<img src="/timbrado/logo.png" alt="Farmácia Jr." /></div>
    <table className="tb-moldura">
      <thead><tr><td><div className="tb-espaco-cab" /></td></tr></thead>
      <tfoot><tr><td><div className="tb-espaco-rod" /></td></tr></tfoot>
      <tbody><tr><td>{html !== undefined ? <div dangerouslySetInnerHTML={{ __html: html }} /> : children}</td></tr></tbody>
    </table>
    <div className="tb-rod">Farmácia Jr. Consultoria - Formulando soluções<br />Acesse nosso site em <b>farmaciajr.com</b><br />Entre em contato conosco através do telefone <b>(31) 97211-0517</b></div>
  </div>;
}

export function estiloTimbrado(paisagem = false) {
  const [w, h] = paisagem ? [297, 210] : [210, 297];
  return `
.tb{display:none}
@media print{
@page{size:A4 ${paisagem ? "landscape" : "portrait"};margin:0 0 12mm;@bottom-right{content:counter(page);font:10pt Arial;padding:0 20mm 4mm 0}}
@page:first{margin:0;counter-increment:page 0;@bottom-right{content:""}}
html,body{margin:0!important;padding:0!important;background:#fff!important;min-height:0!important}
body>*:not(.tb):not(style){display:none!important}
.tb{display:block;isolation:isolate;color:#000;font:11pt Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.tb .no-print{display:none!important}
.tb-capa{position:relative;z-index:5;width:${w}mm;height:${h}mm;overflow:hidden;background:#fff;text-align:center;break-after:page}
.tb-capa>*{position:absolute;left:10%;width:80%;margin:0}
.tb-capa .tb-ondas{left:auto;right:0;bottom:0;height:100%;width:auto}
.tb-dep{top:5%}
.tb-capa .tb-simbolo{top:19%;left:50%;height:17%;width:auto;transform:translateX(-50%)}
.tb-titulo{top:46%;padding:4mm 0;border-top:2px solid #000;border-bottom:2px solid #000}
.tb-titulo h1{margin:2mm 0 0;font-size:20pt}
.tb-data{bottom:6%;font-weight:700}
.tb-marca{position:fixed;z-index:-1;left:25%;top:12%;width:50%;height:75%;object-fit:contain}
.tb-cab{position:fixed;top:9mm;left:30mm;right:20mm;display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:3mm;border-bottom:1px solid #999}
.tb-cab img{width:28mm}
.tb-rod{position:fixed;bottom:8mm;left:30mm;right:20mm;height:19mm;overflow:hidden;padding-top:2mm;border-top:1px solid #999;text-align:center;font-size:9pt;line-height:1.35}
.tb-moldura{width:100%;border-collapse:collapse;table-layout:fixed}
.tb-moldura>*>tr>td{padding:0 20mm 0 30mm}
.tb-espaco-cab{height:30mm}.tb-espaco-rod{height:30mm}
.tb h2,.tb h3{font-size:14pt;color:#000;break-after:avoid}
.tb table:not(.tb-moldura){width:100%!important;min-width:0!important;border-collapse:collapse;font-size:${paisagem ? 7 : 9}pt}
.tb table:not(.tb-moldura) th,.tb table:not(.tb-moldura) td{border:1px solid #777;padding:1.5mm;text-align:left;color:#000;overflow-wrap:anywhere;white-space:normal}
.tb table:not(.tb-moldura) tr{break-inside:avoid}
.tb .cash-report-page{min-height:0!important}
.tb .statement-table-wrap{overflow:visible!important;max-height:none!important}
.tb .event-report-content{font:10pt Arial,sans-serif;line-height:1.4;color:#000}
.tb .event-report-content h2{font-size:13pt;margin:6mm 0 2mm;break-after:avoid}
.tb .event-report-content h3,.tb .event-report-content h4{font-size:11pt;margin:4mm 0 2mm;break-after:avoid}
.tb .event-report-content p{font-size:10pt;line-height:1.4;margin:2mm 0 3mm;text-align:justify}
.tb .event-report-highlight{padding:3mm;margin:3mm 0;border-left:1mm solid #c85c91;background:#fceef4;break-inside:avoid}
.tb .event-report-highlight span,.tb .event-report-highlight small{display:block;font-size:9pt;color:#555}
.tb .event-report-highlight strong{font-size:11pt}
.tb .event-report-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2mm;margin:3mm 0}
.tb .event-report-metrics>div{border:1px solid #bbb;padding:2.5mm;min-width:0;break-inside:avoid}
.tb .event-report-metrics small,.tb .event-report-metrics b{display:block;overflow-wrap:anywhere}
.tb .event-report-metrics small{font-size:8pt;color:#555}
.tb .event-report-metrics b{font-size:10pt;margin-top:1mm}
.tb .event-report-note{font-size:9pt!important;border-left:1mm solid #c85c91;padding-left:3mm}
.tb .event-report-prose{white-space:pre-wrap}
.tb .event-report-signature-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12mm 8mm;margin:15mm 0 3mm;break-inside:avoid}
.tb .event-report-signature-grid div{font-size:9pt;text-align:center}
.tb .event-report-signature-grid span{display:block;border-top:1px solid #333;margin-bottom:2mm;height:1px}
.tb .event-report-group{margin:3mm 0 4mm;break-inside:auto}
}`;
}

export default function DocumentoTimbrado(props: Props) {
  const [montado, setMontado] = useState(false), [html, setHtml] = useState<string | undefined>();
  useEffect(() => {
    setMontado(true);
    const copiar = () => {
      if (props.copiarDe) flushSync(() => setHtml(document.querySelector(props.copiarDe!)?.innerHTML || ""));
    };
    copiar();
    window.addEventListener("beforeprint", copiar);
    return () => window.removeEventListener("beforeprint", copiar);
  }, [props.copiarDe]);
  if (!montado) return null;
  return createPortal(<><style>{estiloTimbrado(props.paisagem)}</style><Folha {...props} html={html} /></>, document.body);
}
