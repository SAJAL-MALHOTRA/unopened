"use client";

import Link from "next/link";
import { useId,useState,useRef,useEffect,type ReactNode } from "react";
import { shareLink,useOnline } from "@/lib/browser";
import { type Wrap,shapes,papers,ribbons,paperColors,ribbonColors } from "@/lib/model";
import {PaperGift,GiftShowcase} from "./scene";

export function BrandMark() {
  const clipId=useId();
  return (
    <svg data-pin="wordmark-mark" className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <defs data-pin="wordmark-defs">
        <clipPath data-pin="wordmark-clip" id={clipId}>
          <rect data-pin="wordmark-clip-rect" x="2" y="2" width="28" height="28" rx="7.5"/>
        </clipPath>
      </defs>
      <g data-pin="wordmark-group" clipPath={`url(#${clipId})`}>
        <rect data-pin="wordmark-body" x="2" y="2" width="28" height="28" fill="#213D31"/>
        <path data-pin="wordmark-flap" d="M2 2 H30 V10.8 L16 19.2 L2 10.8 Z" fill="#2E5443"/>
        <path data-pin="wordmark-base" d="M2 30 L16 19.2 L30 30 Z" fill="#193026"/>
        <path data-pin="wordmark-crease" d="M2 10.8 L16 19.2 L30 10.8" fill="none" stroke="#FAFBF9" strokeWidth="1.75" strokeLinejoin="round"/>
        <circle data-pin="wordmark-ring" cx="16" cy="18.7" r="5" fill="#FAFBF9"/>
        <circle data-pin="wordmark-seal" cx="16" cy="18.7" r="3.5" fill="#D45D44"/>
      </g>
    </svg>
  );
}
export function Header() {
  return <header data-pin="header" className="header"><Link href="/" data-pin="wordmark" className="wordmark"><BrandMark/><span data-pin="wordmark-text">Unopened</span></Link></header>;
}
export function Notice({error}:{error?:string}) {
  const online=useOnline();
  const text=!online?"You're offline. Reconnect to continue.":error;
  return text?<div data-pin="status-notice" role="alert" className="notice">{text}</div>:null;
}
export function Overlay({pin,label,onClose,children,top=false}:{pin:string;label:string;onClose:()=>void;children:ReactNode;top?:boolean}) {
  const dialog=useRef<HTMLDivElement>(null);
  const closeRef=useRef(onClose);
  closeRef.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const element=dialog.current;
    const focusable=()=>Array.from(element?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]')||[]);
    focusable()[0]?.focus();
    function keydown(event:KeyboardEvent){
      if(event.key==="Escape"){event.stopPropagation();closeRef.current();return;}
      if(event.key!=="Tab")return;
      const items=focusable();
      if(!items.length)return;
      const first=items[0],last=items[items.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
    element?.addEventListener("keydown",keydown);
    return()=>{element?.removeEventListener("keydown",keydown);document.body.style.overflow=previousOverflow;previous?.focus();};
  },[]);
  return <div data-pin={pin} className={`overlay ${top?"top-overlay":""}`} role="dialog" aria-modal="true" aria-label={label} ref={dialog}>{children}</div>;
}
export function LinkActions({url,title,privateLink=false}:{url:string;title:string;privateLink?:boolean}) {
  const [notice,setNotice]=useState("");
  const id=useId();
  async function copy() { try{await navigator.clipboard.writeText(url);setNotice("Link copied.");}catch{setNotice("Select the link and copy it.");} }
  async function share() { try{setNotice(await shareLink(url,title));}catch{setNotice("Select the link and copy it.");} }
  return <div data-pin={privateLink?"private-link-actions":"link-actions"} className="link-actions">
    <label data-pin="link-label" htmlFor={id} className="form-label">{privateLink?"Private link":"Tree link"}</label>
    <input data-pin="shareable-link" id={id} className="link-field" readOnly value={url} onFocus={e=>e.currentTarget.select()}/>
    <div data-pin="link-buttons" className="button-row">
      <button data-pin="copy-link" className="secondary" onClick={copy}>Copy link</button>
      <button data-pin="share-link" className="secondary" onClick={share}>Share link</button>
    </div>
    {notice&&<p data-pin="link-status" role="status" className="muted">{notice}</p>}
  </div>;
}
export function WrapPicker({wrap,onChange}:{wrap:Wrap;onChange:(wrap:Wrap)=>void}) {
  return <div data-pin="wrap-picker" className="wrap-picker">
    <div data-pin="wrap-preview" className="wrap-preview"><GiftShowcase wrap={wrap}/></div>
    <fieldset data-pin="shape-field" className="option-field"><legend data-pin="shape-label">Shape</legend><div data-pin="shape-options" className="shape-options">{shapes.map(shape=><button data-pin={`shape-${shape}`} type="button" aria-pressed={wrap.shape===shape} key={shape} className="shape-choice" onClick={()=>onChange({...wrap,shape})}><PaperGift wrap={{...wrap,shape}}/><span data-pin="shape-name">{shape}</span></button>)}</div></fieldset>
    <fieldset data-pin="paper-field" className="option-field"><legend data-pin="paper-label">Paper</legend><div data-pin="paper-options" className="swatch-options">{papers.map(paper=><button data-pin={`paper-${paper}`} type="button" key={paper} title={paper} aria-label={paper} aria-pressed={wrap.paper===paper} className="swatch" style={{backgroundColor:paperColors[paper][0]}} onClick={()=>onChange({...wrap,paper})}/>)}</div></fieldset>
    <fieldset data-pin="ribbon-field" className="option-field"><legend data-pin="ribbon-label">Ribbon</legend><div data-pin="ribbon-options" className="swatch-options">{ribbons.map(ribbon=><button data-pin={`ribbon-${ribbon}`} type="button" key={ribbon} title={ribbon} aria-label={ribbon} aria-pressed={wrap.ribbon===ribbon} className="swatch" style={{backgroundColor:ribbonColors[ribbon]}} onClick={()=>onChange({...wrap,ribbon})}/>)}</div></fieldset>
  </div>;
}
export function Field({label,htmlFor,children}:{label:string;htmlFor:string;children:ReactNode}) {
  return <div data-pin={`${htmlFor}-field`} className="field"><label data-pin={`${htmlFor}-label`} htmlFor={htmlFor}>{label}</label>{children}</div>;
}
export function MessageFields({name,message,onName,onMessage}:{name:string;message:string;onName:(v:string)=>void;onMessage:(v:string)=>void}) {
  return <>
    <Field label="Your name" htmlFor="sender-name"><input data-pin="sender-name" id="sender-name" value={name} onChange={e=>onName(e.target.value)} required maxLength={30} autoComplete="given-name" placeholder="Your name"/></Field>
    <Field label="Your message" htmlFor="gift-message"><textarea data-pin="gift-message" value={message} id="gift-message" onChange={e=>onMessage(e.target.value)} required maxLength={400} placeholder="What would you like to tell them?" rows={5}/><span data-pin="message-count" className="counter">{message.length}/400</span></Field>
  </>;
}
