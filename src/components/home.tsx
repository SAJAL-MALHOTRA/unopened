"use client";

import { useEffect,useState,useRef,type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Header,Field,LinkActions,Notice } from "@/components/common";
import { LandingScene } from "@/components/scene";
import { StoryShare } from "@/components/story-share";
import { ownerLink,post } from "@/lib/browser";
import { type Occasion,occasions,occasionNames } from "@/lib/model";

function inputDate(date:Date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
function limits() { const start=new Date();start.setDate(start.getDate()+1);const end=new Date();end.setDate(end.getDate()+365);return {min:inputDate(start),max:inputDate(end)}; }
function suggested(occasion:Occasion) {
  const {min,max}=limits();
  if(occasion!=="christmas"&&occasion!=="new-year")return min;
  const now=new Date(); const month=occasion==="christmas"?11:0;const day=occasion==="christmas"?25:1;
  let next=inputDate(new Date(now.getFullYear(),month,day));
  if(next<min)next=inputDate(new Date(now.getFullYear()+1,month,day));
  return next>max?min:next;
}
export default function Home() {
  const router=useRouter();
  const [screen,setScreen]=useState<"landing"|"create"|"save"|"share">("landing");
  const [name,setName]=useState("");const [occasion,setOccasion]=useState<Occasion>("christmas");
  const [date,setDate]=useState("");const [timezone,setTimezone]=useState("UTC");const [range,setRange]=useState({min:"",max:""});
  const [error,setError]=useState("");const [busy,setBusy]=useState(false);
  const [created,setCreated]=useState<{slug:string;key:string}|null>(null);
  const flowPanel=useRef<HTMLElement>(null);
  useEffect(()=>{setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);setRange(limits());setDate(suggested("christmas"));},[]);
  useEffect(()=>{
    if(screen!=="landing"){
      const heading=flowPanel.current?.querySelector("h1");
      if(heading){heading.tabIndex=-1;heading.focus();}
    }
  },[screen]);
  async function create(event:FormEvent) {
    event.preventDefault();setBusy(true);setError("");
    try {
      const value=await post<{slug:string;key:string}>("/api/trees",{ownerName:name,occasion,date,timezone});
      setCreated(value);setScreen("save");
    } catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  function changeOccasion(value:Occasion){setOccasion(value);setDate(suggested(value));}
  return <>
    <Header/>
    {screen==="landing"?<><main data-pin="landing" className="landing">
      <div data-pin="landing-copy" className="hero-copy">
        <div data-pin="landing-rule" className="small-rule"/>
        <h1 data-pin="landing-title">Sealed until<br data-pin="title-break"/> the day.</h1>
        <p data-pin="landing-description">Make a tree for a day worth waiting for. Friends leave little messages, wrapped and waiting, until it’s time.</p>
        <button data-pin="start-tree" className="primary hero-button" onClick={()=>setScreen("create")}>Start a tree <span data-pin="start-arrow" aria-hidden="true">↗</span></button>
        <p data-pin="landing-detail" className="hero-detail">Free. No sign-up needed.</p>
      </div>
      <LandingScene/>
    </main>
    <footer className="creator" data-pin="creator">
      <span data-pin="creator-credit">Made by Sajal Malhotra</span>
      <nav aria-label="Developer links" data-pin="creator-links">
        <a data-pin="support-dev" href="https://www.buymeachai.in/sajalmalhotra" target="_blank" rel="noopener noreferrer">
          <span aria-hidden="true" data-pin="support-heart">♥</span> Support me as a dev
        </a>
        <a data-pin="reach-out" href="https://sajal-malhotra.github.io/sajalm/" target="_blank" rel="noopener noreferrer">
          Reach out <span aria-hidden="true" data-pin="reach-arrow">↗</span>
        </a>
      </nav>
    </footer></>:<main data-pin="owner-flow" className="flow-shell">
      <div data-pin="flow-illustration" className="flow-illustration"><LandingScene/></div>
      <section data-pin="flow-panel" className={`flow-panel ${screen==="share"?"wide-panel":""}`} ref={flowPanel}>
        {screen==="create"&&<>
          <button data-pin="back-to-home" className="text-button back" onClick={()=>setScreen("landing")}>← Back</button>
          <h1 data-pin="create-title">Make your tree.</h1>
          <p data-pin="create-description" className="muted">Set a day to open your gifts.</p>
          <form data-pin="create-form" onSubmit={create}>
            <Field label="Your name" htmlFor="owner-name"><input data-pin="owner-name" id="owner-name" required maxLength={30} autoComplete="given-name" placeholder="Your name" value={name} onChange={e=>setName(e.target.value)}/></Field>
            <fieldset data-pin="occasion-field" className="option-field"><legend data-pin="occasion-label">Occasion</legend><div data-pin="occasion-options" className="occasion-options">{occasions.map(value=><button data-pin={`occasion-${value}`} type="button" key={value} className="occasion-option" aria-pressed={occasion===value} onClick={()=>changeOccasion(value)}>{occasionNames[value]}</button>)}</div></fieldset>
            <Field label="Opening date" htmlFor="opening-date"><input data-pin="opening-date" id="opening-date" type="date" required min={range.min||undefined} max={range.max||undefined} value={date} onChange={e=>setDate(e.target.value)}/></Field>
            <p data-pin="timezone-note" className="muted form-note">Anyone with your public link can see your name, time zone and opening date. Opens at 00:00 ({timezone}). Deleted one year after it opens.</p>
            <Notice error={error}/>
            <button data-pin="create-tree" className="primary full" disabled={busy}>{busy?"Creating…":"Create my tree"}</button>
          </form>
        </>}
        {screen==="save"&&created&&<>
          <span data-pin="private-marker" className="section-kicker">Private owner link</span>
          <h1 data-pin="save-title">Keep your key.</h1>
          <p data-pin="save-instruction">This link is your only key. Send it to yourself. We can't recover it.</p>
          <LinkActions url={ownerLink(created.slug,created.key)} title="My private Unopened link" privateLink/>
          <button data-pin="saved-key" className="primary full" onClick={()=>setScreen("share")}>I saved my link</button>
        </>}
        {screen==="share"&&created&&<>
          <span data-pin="public-marker" className="section-kicker">Share with friends</span>
          <h1 data-pin="share-title">Your tree is ready.</h1>
          <p data-pin="share-instruction">Send this link or share a Story card so friends can leave you a sealed gift.</p>
          <StoryShare slug={created.slug} ownerName={name} occasion={occasion} openingDate={date} timezone={timezone} giftCount={0}/>
          <button data-pin="open-own-tree" className="secondary full" onClick={()=>router.push(`/t/${created.slug}/open#${created.key}`)}>Open my tree</button>
        </>}
      </section>
    </main>}
  </>;
}

