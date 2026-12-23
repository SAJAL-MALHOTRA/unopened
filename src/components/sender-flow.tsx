"use client";
import { useEffect,useRef,useState,type FormEvent } from "react";
import { MessageFields,WrapPicker,Notice,LinkActions } from "./common";
import { GiftShowcase } from "./scene";
import { dateLabel,defaultWrap,type Tree,type Wrap } from "@/lib/model";
import { editLink,post,randomKey,saveEdit } from "@/lib/browser";

export function SenderFlow({slug,tree,onClose,onSent}:{slug:string;tree:Tree;onClose:()=>void;onSent:()=>void}) {
  const [step,setStep]=useState<"message"|"wrap"|"preview"|"sent">("message");
  const [name,setName]=useState("");const [message,setMessage]=useState("");const [wrap,setWrap]=useState<Wrap>(defaultWrap);
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [sealing,setSealing]=useState(false);
  const identity=useRef<{id:string;key:string}|null>(null);
  const panel=useRef<HTMLElement>(null);
  useEffect(()=>{
    const heading=panel.current?.querySelector("h1");
    if(heading){heading.tabIndex=-1;heading.focus();}
  },[step]);
  async function send(){
    if(busy||sealing)return;
    setBusy(true);setError("");
    if(!identity.current)identity.current={id:crypto.randomUUID(),key:randomKey()};
    const value=identity.current;saveEdit(value.id,value.key);
    try{
      await post(`/api/trees/${slug}/gifts`,{...value,senderName:name,message,wrap});
      setSealing(true);
      const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(()=>{setStep("sent");setSealing(false);onSent();},reduced?0:1150);
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  function next(event:FormEvent){event.preventDefault();setError("");setStep("wrap");}
  return <section data-pin="sender-flow" className="flow-panel sender-panel" ref={panel}>
    <div data-pin="sender-top" className="panel-top">
      {step!=="sent"&&<button data-pin="sender-back" className="text-button" onClick={()=>step==="message"?onClose():setStep(step==="preview"?"wrap":"message")}>← Back</button>}
      <button data-pin="close-sender" className="text-button close" onClick={onClose} aria-label="Close gift form">×</button>
    </div>
    {step==="message"&&<>
      <span data-pin="message-step" className="section-kicker">1 / 3</span>
      <h1 data-pin="sender-title">A gift for {tree.ownerName}.</h1><p data-pin="sender-intro" className="muted">Your name and message stay sealed until opening day. Keep your edit link private.</p>
      <form data-pin="sender-form" onSubmit={next}><MessageFields name={name} message={message} onName={setName} onMessage={setMessage}/><button data-pin="next-wrap" className="primary full">Choose wrapping</button></form>
    </>}
    {step==="wrap"&&<>
      <span data-pin="wrap-step" className="section-kicker">2 / 3</span><h1 data-pin="wrap-title">Wrap your gift.</h1>
      <WrapPicker wrap={wrap} onChange={setWrap}/><button data-pin="next-preview" className="primary full" onClick={()=>setStep("preview")}>Preview gift</button>
    </>}
    {step==="preview"&&<>
      <span data-pin="preview-step" className="section-kicker">3 / 3</span><h1 data-pin="preview-title">Ready to seal?</h1>
      <div data-pin="seal-preview" className={`message-preview ${sealing?"sealing":""}`}><GiftShowcase wrap={wrap} phase={sealing?"wrapping":"unwrapped"}/><div data-pin="preview-letter" className="letter"><p data-pin="preview-text">{message}</p><span data-pin="preview-signature">— {name}</span></div></div>
      <p data-pin="preview-note" className="muted">Only you can read it until {dateLabel(tree.revealAt,tree.timezone)}.</p>
      <Notice error={error}/><button data-pin="seal-send" className="primary full" disabled={busy||sealing} onClick={send}>{busy?"Sealing…":"Seal and send"}</button>
    </>}
    {step==="sent"&&identity.current&&<>
      <div data-pin="sent-gift" className="sent-gift"><GiftShowcase wrap={wrap}/></div>
      <h1 data-pin="sent-title">Sealed.</h1><p data-pin="sent-confirmation">{tree.ownerName} can open it on {dateLabel(tree.revealAt,tree.timezone)}.</p>
      <p data-pin="edit-note" className="muted">Keep your edit link to change or remove your gift before it opens.</p>
      <LinkActions url={editLink(identity.current.id,identity.current.key)} title="My sealed gift" privateLink/>
      <button data-pin="sent-done" className="primary full" onClick={onClose}>Back to the tree</button>
    </>}
  </section>;
}

