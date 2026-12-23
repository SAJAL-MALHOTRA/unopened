"use client";

import { useEffect,useRef,useState,type ReactNode } from "react";
import type { Gift,Wrap } from "@/lib/model";
import type { Stage,GiftPhase } from "@/lib/three-stage";

type Props={
  kind:"tree"|"gift";
  gifts?:Gift[];
  selected?:string;
  onSelect?:(id:string)=>void;
  wrap?:Wrap;
  phase?:GiftPhase;
  controls?:boolean;
  fallback:ReactNode;
};
export function ThreeView(props:Props){
  const host=useRef<HTMLDivElement>(null),engine=useRef<Stage|null>(null);
  const [manual,setManual]=useState(false),[activated,setActivated]=useState(false);
  const latest=useRef(props);latest.current=props;
  useEffect(()=>{
    let cancelled=false;
    const element=host.current;
    if(!element)return;
    let stage:Stage|null=null;
    if(props.kind==="tree"&&!activated){
      let wants3D=false;
      try{wants3D=sessionStorage.getItem("unopened-studio-active")==="1";}catch{}
      if(!wants3D&&window.matchMedia("(max-width:760px)").matches){
        setManual(true);element.dataset.renderer="standby";return;
      }
      const probe=document.createElement("canvas").getContext("webgl2");
      if(!probe){element.dataset.renderer="fallback";return;}
      const info=probe.getExtension("WEBGL_debug_renderer_info");
      const renderer=info?String(probe.getParameter(info.UNMASKED_RENDERER_WEBGL)):"";
      probe.getExtension("WEBGL_lose_context")?.loseContext();
      if(!wants3D&&/swiftshader|llvmpipe|software rasterizer|basic render driver/i.test(renderer)){
        setManual(true);element.dataset.renderer="software";return;
      }
    }
    let started=false;
    function start(){
      if(cancelled||started||!element||!element.clientWidth||!element.clientHeight)return;
      started=true;setManual(false);
      import("@/lib/three-stage").then(({Stage})=>{
        if(cancelled)return;
        try{
          stage=new Stage(element,latest.current.kind);engine.current=stage;
          stage.onSelect=id=>latest.current.onSelect?.(id);
          if(latest.current.kind==="tree")stage.setGifts(latest.current.gifts||[],latest.current.selected);
          else if(latest.current.wrap)stage.setShowcase(latest.current.wrap,latest.current.phase||"closed");
        }catch{element.dataset.renderer="fallback";}
      }).catch(()=>{if(!cancelled)element.dataset.renderer="fallback";});
    }
    const observer=new ResizeObserver(start);
    observer.observe(element);
    start();
    return()=>{cancelled=true;observer.disconnect();stage?.dispose();engine.current=null;};
  },[props.kind,activated]);
  useEffect(()=>{
    if(props.kind==="tree")engine.current?.setGifts(props.gifts||[],props.selected);
    else if(props.wrap)engine.current?.setShowcase(props.wrap,props.phase||"closed");
  },[props.kind,props.gifts,props.selected,props.wrap,props.phase]);
  return <div data-pin={`three-${props.kind}`} className={`three-view three-${props.kind}`}>
    <div data-pin="three-render-surface" data-renderer="loading" className="three-render-surface" ref={host}>
      <div data-pin="three-render-fallback" className="three-render-fallback">{props.fallback}</div>
    </div>
    {manual&&<button data-pin="activate-3d" type="button" className="activate-3d" onClick={()=>{try{sessionStorage.setItem("unopened-studio-active","1");}catch{}setManual(false);setActivated(true);}}>Explore in 3D</button>}
    {props.controls&&<div data-pin="scene-rotation" className="scene-rotation">
      <button data-pin="rotate-left" type="button" onClick={()=>engine.current?.rotate(-.42)} aria-label="Rotate left" title="Rotate left">↶</button>
      <button data-pin="rotate-right" type="button" onClick={()=>engine.current?.rotate(.42)} aria-label="Rotate right" title="Rotate right">↷</button>
    </div>}
  </div>;
}
