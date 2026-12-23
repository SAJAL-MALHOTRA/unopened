"use client";
import Link from "next/link";
import { useCallback,useEffect,useState } from "react";
import { Header,Notice,Field,Overlay } from "./common";
import { PaperGift,TreeScene,GiftShowcase } from "./scene";
import { SenderFlow } from "./sender-flow";
import { StoryShare } from "./story-share";
import { api,post } from "@/lib/browser";
import { revealLabel,occasionNames,type Tree,type Gift,type Message } from "@/lib/model";
import { reminder,keepsake,replyCard } from "@/lib/exports";

function GiftGlyph() {
  return (
    <svg data-pin="gift-glyph" className="button-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect data-pin="gift-glyph-lid" x="3" y="7" width="14" height="3.5" rx="1"/>
      <path data-pin="gift-glyph-box" d="M4.5 10.5v6a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-6"/>
      <path data-pin="gift-glyph-ribbon" d="M10 7v10.5"/>
      <path data-pin="gift-glyph-bow" d="M10 7H7.4a1.65 1.65 0 1 1 0-3.3C9.2 3.7 10 7 10 7Zm0 0h2.6a1.65 1.65 0 1 0 0-3.3C10.8 3.7 10 7 10 7Z"/>
    </svg>
  );
}
function timeLeft(tree:Tree) {
  const seconds=Math.max(0,Math.floor((Date.parse(tree.revealAt)-Date.parse(tree.serverNow))/1000));
  const days=Math.floor(seconds/86400);const hours=Math.floor(seconds%86400/3600);const mins=Math.floor(seconds%3600/60);
  return days?`${days}d ${hours}h`:hours?`${hours}h ${mins}m`:seconds>59?`${mins}m`:`${seconds}s`;
}
export function TreeExperience({slug,ownerRoute=false}:{slug:string;ownerRoute?:boolean}) {
  const [tree,setTree]=useState<Tree|null>(null);const [error,setError]=useState("");const [loading,setLoading]=useState(true);
  const [sender,setSender]=useState(false);const [selected,setSelected]=useState<Gift|null>(null);
  const [messages,setMessages]=useState<Message[]|null>(null);const [messageIndex,setMessageIndex]=useState(0);
  const [panel,setPanel]=useState<"share"|"delete"|"report"|"reply"|"hide"|null>(null);
  const [reason,setReason]=useState("");const [thanks,setThanks]=useState("");const [busy,setBusy]=useState(false);
  const [opened,setOpened]=useState(false);
  const refresh=useCallback(async()=>{
    try{const value=await api<Tree>(`/api/trees/${slug}`);setTree(value);setError("");return value;}
    catch(e){setError((e as Error).message);return null;}
  },[slug]);
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      if(ownerRoute&&location.hash){
        const key=location.hash.slice(1);
        await post("/api/session",{slug,key});
        history.replaceState(null,"",location.pathname+location.search);
      }
      await refresh();
    }catch(e){setError((e as Error).message);}finally{setLoading(false);}
  },[ownerRoute,slug,refresh]);
  useEffect(()=>{void load();},[load]);
  useEffect(()=>{
    if(!tree||tree.revealed)return;
    const delay=Math.max(1000,Math.min(15000,Date.parse(tree.revealAt)-Date.parse(tree.serverNow)+100));
    let stopped=false;
    let timer:ReturnType<typeof setTimeout>;
    async function update(){
      clearTimeout(timer);
      if (document.hidden || !navigator.onLine || stopped) return;
      if (!await refresh() && !stopped) timer=setTimeout(update,30000);
    }
    timer=setTimeout(update,delay);
    document.addEventListener("visibilitychange",update);
    window.addEventListener("online",update);
    return()=>{
      stopped=true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange",update);
      window.removeEventListener("online",update);
    };
  },[tree,refresh]);
  const loadMessages=useCallback(async()=>{
    try{const result=await api<{gifts:Message[]}>(`/api/trees/${slug}/messages`);setMessages(result.gifts);setMessageIndex(index=>Math.max(0,Math.min(index,result.gifts.length-1)));return result.gifts;}
    catch(e){setError((e as Error).message);return [];}
  },[slug]);
  const hasOwnerSession=Boolean(tree?.isOwner);
  const canManage=ownerRoute&&hasOwnerSession;
  useEffect(()=>{if(tree?.revealed&&canManage)void loadMessages();},[tree?.revealed,canManage,loadMessages]);
  function pick(gift:Gift){setSelected(gift);if(canManage&&tree?.revealed&&messages){const index=messages.findIndex(item=>item.id===gift.id);if(index>=0){setMessageIndex(index);setOpened(true);}}}
  async function action(kind:"hide"|"report"|"delete"){
    if(!canManage)return;
    setBusy(true);setError("");
    try{
      if(kind==="delete"){await api(`/api/trees/${slug}`,{method:"DELETE",body:JSON.stringify({confirm:true})});location.assign("/");return;}
      if(!selected)return;
      await post(`/api/gifts/${selected.id}/${kind}`,kind==="report"?{reason}:{});
      setSelected(null);setPanel(null);setReason("");await refresh();if(tree?.revealed)await loadMessages();
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  const current=messages?.[messageIndex];
  async function exportReply(downloadOnly=false) {
    if(!tree||!canManage)return;
    setBusy(true);setError("");
    try{await replyCard(tree.ownerName,thanks,downloadOnly);setPanel(null);}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  if(!tree)return <><Header/><main data-pin="tree-loading" className="center-state"><h1 data-pin="tree-loading-title">{loading?"Opening the link…":"Tree unavailable"}</h1><Notice error={error}/>{!loading&&<button data-pin="retry-tree" className="primary" onClick={load}>Try again</button>}</main></>;
  if(ownerRoute&&!hasOwnerSession)return <><Header/><main data-pin="owner-access-error" className="center-state"><h1 data-pin="access-title">Your private link is needed.</h1><p data-pin="access-note">Open the link you saved when you made your tree.</p><Link data-pin="visit-public-tree" href={`/t/${slug}`} className="secondary">View public tree</Link></main></>;
  return <><Header/><main data-pin="tree-page" className={`tree-page ${tree.gifts.length>=40?"full-tree":""} ${sender?"with-sender":""}`}>
    <div data-pin="tree-information" className="tree-information">
      <span data-pin="occasion-name" className="section-kicker">{occasionNames[tree.occasion]}</span>
      <h1 data-pin="tree-title">{tree.ownerName}’s tree.</h1>
      <div data-pin="tree-opening" className="tree-opening"><span data-pin="opening-label">{tree.revealed?"Opened":"Opens"}</span><strong data-pin="opening-time">{revealLabel(tree.revealAt,tree.timezone)}</strong><span data-pin="opening-zone">({tree.timezone})</span></div>
      <div data-pin="tree-meta" className="tree-meta">
        <p data-pin="tree-count" className="tree-count">{tree.gifts.length} {tree.gifts.length===1?"gift":"gifts"} under the tree</p>
        {!tree.revealed&&<p data-pin="countdown" className="tree-countdown"><strong data-pin="countdown-value">{timeLeft(tree)}</strong> left before it opens.</p>}
      </div>
      <Notice error={error}/>
      <div data-pin="tree-actions" className="tree-actions">
        {!tree.revealed&&!canManage&&!sender&&<button data-pin="wrap-gift" className="primary tree-cta" disabled={tree.gifts.length>=40} onClick={()=>setSender(true)}><GiftGlyph/>{tree.gifts.length>=40?"Tree is full":"Wrap a gift"}</button>}
        {!tree.revealed&&!canManage&&!sender&&<button data-pin="public-share-story" className="text-button tree-link" onClick={()=>setPanel("share")}>Share to Story</button>}
        {!canManage&&tree.revealed&&<p data-pin="tree-opened-public" className="opened-note">This tree has been opened.</p>}
        {canManage&&!tree.revealed&&<div data-pin="owner-locked-actions" className="owner-actions">
          <button data-pin="share-tree" className="primary tree-cta" onClick={()=>setPanel("share")}>Share tree</button>
          {!sender&&<button data-pin="wrap-gift" className="text-button tree-link" disabled={tree.gifts.length>=40} onClick={()=>setSender(true)}>{tree.gifts.length>=40?"Tree is full":"Wrap a gift"}</button>}
          <button data-pin="download-reminder" className="text-button tree-link" onClick={()=>reminder(tree,slug)}>Add opening reminder</button>
        </div>}
        {canManage&&tree.revealed&&<div data-pin="reveal-actions" className="owner-actions">
          <button data-pin="open-gifts" className="primary tree-cta" disabled={!messages?.length} onClick={()=>{setOpened(true);setSelected(messages?.[messageIndex]||null);}}>{messages?.length?"Open gifts":"No gifts to open"}</button>
          <button data-pin="reply-card" className="text-button tree-link" onClick={()=>setPanel("reply")}>Make a thank-you card</button>
          <button data-pin="keepsake" className="text-button tree-link" disabled={!messages} onClick={()=>keepsake(tree,messages||[])}>Download keepsake</button>
        </div>}
        {canManage&&<button data-pin="delete-tree" className="text-button tree-link danger" onClick={()=>setPanel("delete")}>Delete tree</button>}
        {!canManage&&hasOwnerSession&&<Link data-pin="open-owner-view" className="text-button tree-link" href={`/t/${slug}/open`}>Open owner view</Link>}
        {!canManage&&!hasOwnerSession&&<Link data-pin="make-own-tree" className="text-button tree-link" href="/">Make your own tree</Link>}
      </div>
    </div>
    <TreeScene gifts={tree.gifts} onSelect={pick} selected={selected?.id} revealed={tree.revealed}/>
    {selected&&!opened&&!sender&&<section data-pin="gift-selection" className="selection-panel"><PaperGift wrap={selected.wrap}/><p data-pin="gift-selection-label">Gift {selected.slot+1} · {tree.revealed?"Opened":"Sealed"}</p>{canManage&&<button data-pin="hide-gift" className="secondary" onClick={()=>setPanel("hide")}>Hide gift</button>}<button data-pin="dismiss-selection" className="text-button" onClick={()=>setSelected(null)}>Close</button></section>}
    {sender&&<Overlay pin="sender-overlay" label="Wrap a gift" onClose={()=>setSender(false)}><SenderFlow slug={slug} tree={tree} onClose={()=>setSender(false)} onSent={()=>void refresh()}/></Overlay>}
    {canManage&&opened&&current&&<Overlay pin="reveal-overlay" label="Open gifts" onClose={()=>setOpened(false)}><section data-pin="reveal-panel" className="flow-panel reveal-panel">
      <button data-pin="close-reveal" className="text-button close" aria-label="Close gift" onClick={()=>{setOpened(false);setSelected(null);}}>×</button>
      <p data-pin="reveal-progress" className="section-kicker">Gift {messageIndex+1} of {messages?.length}</p>
      <div data-pin="unfolded-letter" className="letter unfolded" key={current.id}><GiftShowcase wrap={current.wrap} phase="opening"/><h2 data-pin="message-sender">From {current.senderName}</h2><p data-pin="revealed-message">{current.message}</p></div>
      <div data-pin="reveal-navigation" className="button-row"><button data-pin="previous-gift" className="secondary" disabled={messageIndex===0} onClick={()=>setMessageIndex(i=>i-1)}>Previous</button><button data-pin="next-gift" className="primary" onClick={()=>messageIndex+1<(messages?.length||0)?setMessageIndex(i=>i+1):setOpened(false)}>{messageIndex+1<(messages?.length||0)?"Next gift":"Done"}</button></div>
      <button data-pin="report-gift" className="text-button danger" onClick={()=>{setSelected(current);setPanel("report");}}>Report gift</button>
      <button data-pin="hide-revealed-gift" className="text-button" onClick={()=>{setSelected(current);setPanel("hide");}}>Hide gift</button>
    </section></Overlay>}
    {panel&&(panel==="share"||canManage)&&<Overlay pin="owner-overlay" label={panel==="report"?"Report gift":panel==="delete"?"Delete tree":panel==="hide"?"Hide gift":panel==="share"?"Share tree":"Thank-you card"} top onClose={()=>setPanel(null)}><section data-pin="owner-panel" className={`flow-panel ${panel==="share"?"wide-panel":"small-panel"}`}>
      <button data-pin="close-owner-panel" className="text-button close" aria-label="Close panel" onClick={()=>setPanel(null)}>×</button>
      {panel==="share"&&<><h2 data-pin="share-panel-title">Share your tree.</h2><StoryShare slug={slug} ownerName={tree.ownerName} occasion={tree.occasion} revealAt={tree.revealAt} timezone={tree.timezone} giftCount={tree.gifts.length}/></>}
      {canManage&&panel==="delete"&&<><h2 data-pin="delete-panel-title">Delete this tree?</h2><p data-pin="delete-warning">All gifts and messages will be permanently deleted.</p><button data-pin="confirm-delete-tree" className="primary full" disabled={busy} onClick={()=>action("delete")}>Delete tree</button><button data-pin="cancel-delete-tree" className="secondary full" onClick={()=>setPanel(null)}>Cancel</button></>}
      {canManage&&panel==="hide"&&<><h2 data-pin="hide-panel-title">Hide this gift?</h2><p data-pin="hide-warning">It will be removed from the tree.</p><button data-pin="confirm-hide-gift" className="primary full" disabled={busy} onClick={()=>{setOpened(false);void action("hide");}}>Hide gift</button></>}
      {canManage&&panel==="report"&&<><h2 data-pin="report-panel-title">Report this gift.</h2><p data-pin="report-note">The gift will be hidden. Tell us what happened.</p><Field label="Reason" htmlFor="report-reason"><textarea data-pin="report-reason" id="report-reason" value={reason} maxLength={400} onChange={e=>setReason(e.target.value)} rows={4}/></Field><button data-pin="confirm-report" className="primary full" disabled={busy||!reason.trim()} onClick={()=>{setOpened(false);void action("report");}}>Report and hide</button></>}
      {canManage&&panel==="reply"&&<><h2 data-pin="reply-panel-title">A thank-you card.</h2><Field label="Your thank-you message" htmlFor="thanks"><textarea data-pin="thanks" id="thanks" maxLength={400} value={thanks} onChange={e=>setThanks(e.target.value)} rows={4}/></Field><button data-pin="share-reply-card" className="primary full" disabled={!thanks.trim()||busy} onClick={()=>exportReply()}>Share card</button><button data-pin="download-reply-card" className="secondary full" disabled={!thanks.trim()||busy} onClick={()=>exportReply(true)}>Download PNG</button></>}
      <Notice error={error}/>
    </section></Overlay>}
  </main></>;
}

