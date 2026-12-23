"use client";

import { useState,type CSSProperties } from "react";
import { type Gift,type Wrap,paperColors,ribbonColors } from "@/lib/model";
import {ThreeView} from "./three-view";
import type {GiftPhase} from "@/lib/three-stage";

export function PaperGift({wrap,className=""}:{wrap:Wrap;className?:string}) {
  const [light,dark]=paperColors[wrap.paper];
  const ribbon=ribbonColors[wrap.ribbon];
  const left=wrap.shape==="wide"?4:wrap.shape==="tall"?14:9;
  const right=56-left;
  const top=wrap.shape==="wide"?22:wrap.shape==="tall"?8:14;
  const middle=28;
  return (
    <svg data-pin="paper-gift" className={className} viewBox="0 0 56 60" aria-hidden="true">
      <path data-pin="gift-left-fold" d={`M${left} ${top+8} L${middle} ${top+14} L${middle} 51 L${left} 45Z`} fill={light}/>
      <path data-pin="gift-right-fold" d={`M${middle} ${top+14} L${right} ${top+8} L${right} 45 L${middle} 51Z`} fill={dark}/>
      <path data-pin="gift-top-fold" d={`M${left} ${top+8} L28 ${top} L${right} ${top+8} L28 ${top+14}Z`} fill={light}/>
      <path data-pin="gift-top-shadow" d={`M28 ${top} L${right} ${top+8} L28 ${top+14}Z`} fill={dark} opacity=".55"/>
      <path data-pin="gift-ribbon" d={`M25 ${top+13} L29 ${top+14} L29 51 L25 50Z M${left+3} ${top+7} L28 ${top+1} L${right-3} ${top+7} L28 ${top+12}Z`} fill={ribbon}/>
      <path data-pin="gift-bow" d={`M28 ${top+3} Q12 ${top-8} 17 ${top-11} Q22 ${top-14} 28 ${top+3} Q34 ${top-14} 39 ${top-11} Q44 ${top-8} 28 ${top+3}`} fill="none" stroke={ribbon} strokeWidth="2.8" strokeLinejoin="round"/>
    </svg>
  );
}
const sample:Wrap[]=[
  {shape:"square",paper:"clay",ribbon:"cream"},
  {shape:"wide",paper:"gold",ribbon:"night"},
  {shape:"tall",paper:"blue",ribbon:"cream"},
  {shape:"square",paper:"rose",ribbon:"gold"},
];
const sampleGifts:Gift[]=sample.map((wrap,slot)=>({id:`sample-${slot}`,slot,wrap}));
export function GiftShowcase({wrap,phase="closed"}:{wrap:Wrap;phase?:GiftPhase}){
  return <ThreeView kind="gift" wrap={wrap} phase={phase} fallback={<PaperGift wrap={wrap}/>}/>;
}
export function LandingScene() {
  return <div data-pin="landing-scene" className="landing-scene">
    <ThreeView kind="tree" gifts={sampleGifts} controls fallback={<img data-pin="studio-still" className="studio-still" src="/tree-studio.png" alt=""/>}/>
  </div>;
}
export function TreeScene({gifts,onSelect,selected,revealed=false}:{gifts:Gift[];onSelect:(gift:Gift)=>void;selected?:string;revealed?:boolean}) {
  const [list,setList]=useState(false);
  const ordered=[...gifts].sort((a,b)=>a.slot-b.slot);
  return <section data-pin="tree-scene" className="tree-scene">
    <ThreeView kind="tree" gifts={ordered} selected={selected} controls onSelect={id=>{const gift=ordered.find(item=>item.id===id);if(gift)onSelect(gift);}} fallback={<img data-pin="studio-still" className="studio-still" src="/empty-studio.png" alt=""/>}/>
    {ordered.length>0?<div data-pin="gift-grid" className="gift-grid">
      {ordered.map((gift)=><button data-pin={`gift-${gift.slot}`} className={`gift-target ${selected===gift.id?"selected":""}`} key={gift.id} style={{"--column":gift.slot%8+1,"--row":Math.floor(gift.slot/8)+1,"--small-column":gift.slot%6+1,"--small-row":Math.floor(gift.slot/6)+1,"--gift-color":paperColors[gift.wrap.paper][0]} as CSSProperties} aria-label={`Gift ${gift.slot+1}`} onClick={()=>onSelect(gift)}><span data-pin="gift-number" className="gift-number">{gift.slot+1}</span></button>)}
    </div>:<p data-pin="empty-scene" className="scene-empty">A little room for good wishes.</p>}
    {ordered.length>0&&<div data-pin="gift-list-control" className="gift-list-control">
      <button type="button" data-pin="list-toggle" className="text-button" aria-expanded={list} onClick={()=>setList(!list)}>{list?"Hide list":"List view"}</button>
      {list&&<ul data-pin="gift-list" className="gift-list">{ordered.map(gift=><li data-pin={`gift-row-${gift.slot}`} key={gift.id}><button data-pin={`list-gift-${gift.slot}`} className="gift-row" onClick={()=>onSelect(gift)}><PaperGift wrap={gift.wrap}/><span data-pin="gift-row-label">Gift {gift.slot+1}</span><span data-pin="gift-row-state">{revealed?"Opened":"Sealed"}</span></button></li>)}</ul>}
    </div>}
  </section>;
}
