import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { christmasTree,disposeObject,ease,giftModel,grain,type GiftModel } from "./three-models";
import type { Gift,Wrap } from "./model";

export type GiftPhase="closed"|"unwrapped"|"wrapping"|"opening";
type Item={gift:Gift;model:GiftModel;restY:number;velocity:number;arrival:number};

function studioRadiance(){
  const width=128,height=64,values=new Float32Array(width*height*4);
  const key=new T.Vector3(-.62,.72,.34).normalize();
  const rim=new T.Vector3(.59,.51,-.62).normalize();
  const fill=new T.Vector3(.51,.3,.8).normalize();
  const direction=new T.Vector3();
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const phi=(x+.5)/width*Math.PI*2,theta=(y+.5)/height*Math.PI;
    direction.set(Math.cos(phi)*Math.sin(theta),Math.cos(theta),Math.sin(phi)*Math.sin(theta));
    const a=4.1*Math.pow(Math.max(0,direction.dot(key)),28);
    const b=2.3*Math.pow(Math.max(0,direction.dot(rim)),18);
    const c=.85*Math.pow(Math.max(0,direction.dot(fill)),6);
    const i=(y*width+x)*4;
    values[i]=.11+a+b*.53+c;
    values[i+1]=.13+a*.82+b*.79+c*.87;
    values[i+2]=.17+a*.56+b+c*.71;
    values[i+3]=1;
  }
  const texture=new T.DataTexture(values,width,height,T.RGBAFormat,T.FloatType);
  texture.mapping=T.EquirectangularReflectionMapping;
  texture.colorSpace=T.LinearSRGBColorSpace;texture.needsUpdate=true;
  return texture;
}

export class Stage {
  private renderer:T.WebGLRenderer;
  private scene=new T.Scene();
  private camera=new T.PerspectiveCamera(34,1,.1,40);
  private composer:EffectComposer|null=null;
  private ao:SSAOPass|null=null;
  private output:OutputPass|null=null;
  private environment:T.WebGLRenderTarget;
  private content=new T.Group();
  private items=new Map<string,Item>();
  private initialized=false;
  private showcase:GiftModel|null=null;
  private wrapKey="";
  private phase:GiftPhase="closed";
  private phaseStart=0;
  private yaw=.19;
  private targetYaw=.19;
  private yawVelocity=0;
  private hover:string|null=null;
  private selected:string|null=null;
  private pointer:{x:number;y:number;at:number;id:number}|null=null;
  private moved=false;
  private raf=0;
  private last=0;
  private resizeObserver:ResizeObserver;
  private reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private small=window.matchMedia("(max-width:760px)").matches;
  private raycaster=new T.Raycaster();
  private disposed=false;
  onSelect:(id:string)=>void=()=>{};

  constructor(private host:HTMLElement,private kind:"tree"|"gift") {
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:kind==="tree",powerPreference:"high-performance"});
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,this.small?1.25:1.5));
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    const canvas=this.renderer.domElement;
    canvas.setAttribute("data-pin","three-canvas");canvas.setAttribute("aria-hidden","true");
    this.host.appendChild(canvas);
    if(kind==="tree")this.renderer.setClearColor(0x000000,0);
    else this.scene.background=new T.Color("#ecefe9");
    const pmrem=new T.PMREMGenerator(this.renderer);
    const radiance=studioRadiance();
    this.environment=pmrem.fromEquirectangular(radiance);
    radiance.dispose();pmrem.dispose();
    this.scene.environment=this.environment.texture;
    this.scene.environmentIntensity=kind==="tree"?.58:.76;
    const fill=new T.HemisphereLight("#dce7ff","#574334",.88);
    this.scene.add(fill);
    const key=new T.DirectionalLight("#fff0d6",2.5);
    key.position.set(-4,8,5);key.castShadow=true;
    key.shadow.mapSize.set(this.small?1024:2048,this.small?1024:2048);
    key.shadow.camera.left=-5;key.shadow.camera.right=5;
    key.shadow.camera.top=6;key.shadow.camera.bottom=-4;
    key.shadow.camera.near=.2;key.shadow.camera.far=20;
    key.shadow.normalBias=.028;key.shadow.bias=-.0003;key.shadow.radius=4;
    this.scene.add(key);
    const rim=new T.DirectionalLight("#8bbfdd",1.3);
    rim.position.set(4,5,-6);this.scene.add(rim);
    const warm=new T.DirectionalLight("#ffc28a",.48);
    warm.position.set(2,2,5);this.scene.add(warm);
    this.scene.add(this.content);
    if(kind==="tree"){
      const floor=new T.Mesh(new T.PlaneGeometry(20,20),new T.ShadowMaterial({color:"#1d2822",opacity:.16}));
      floor.rotation.x=-Math.PI/2;floor.position.y=-.23;floor.receiveShadow=true;this.scene.add(floor);
      const wood=grain("wood");
      const base=new T.Mesh(new T.CylinderGeometry(3.16,3.19,.23,96),new T.MeshStandardMaterial({color:"#635042",map:wood,bumpMap:wood,bumpScale:.035,roughness:.56}));
      base.position.y=-.095;base.castShadow=true;base.receiveShadow=true;this.content.add(base);
      const trim=new T.Mesh(new T.CylinderGeometry(3.18,3.18,.032,96),new T.MeshStandardMaterial({color:"#aa8650",metalness:.73,roughness:.37}));
      trim.position.y=.015;this.content.add(trim);
      const stone=grain("stone");stone.repeat.set(4,4);
      const surface=new T.Mesh(new T.CylinderGeometry(3.145,3.145,.085,96),new T.MeshStandardMaterial({color:"#d7cfbc",map:stone,bumpMap:stone,bumpScale:.045,roughness:.88}));
      surface.position.y=.054;surface.receiveShadow=true;surface.castShadow=true;this.content.add(surface);
      const tree=christmasTree(true,this.small);
      tree.position.set(0,.10,-.59);this.content.add(tree);
    }else{
      const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({color:"#ecefe9",roughness:.88}));
      floor.rotation.x=-Math.PI/2;floor.position.y=-.02;floor.receiveShadow=true;this.scene.add(floor);
      key.shadow.camera.left=-2;key.shadow.camera.right=2;key.shadow.camera.top=2;key.shadow.camera.bottom=-2;
    }
    if(this.renderer.extensions.has("EXT_color_buffer_float")){
      this.composer=new EffectComposer(this.renderer);
      this.ao=new SSAOPass(this.scene,this.camera,256,256,this.small?8:16);
      this.ao.kernelRadius=kind==="tree"?9:5;
      this.ao.minDistance=.005;this.ao.maxDistance=.10;
      this.output=new OutputPass();
      this.composer.addPass(new RenderPass(this.scene,this.camera));
      this.composer.addPass(this.ao);this.composer.addPass(this.output);
    }
    this.resizeObserver=new ResizeObserver(()=>this.resize());
    this.resizeObserver.observe(host);
    canvas.addEventListener("pointerdown",this.pointerDown);
    canvas.addEventListener("pointermove",this.pointerMove);
    canvas.addEventListener("pointerup",this.pointerUp);
    canvas.addEventListener("pointercancel",this.pointerCancel);
    canvas.addEventListener("pointerleave",this.pointerLeave);
    this.resize();
  }
  private resize(){
    if(this.disposed)return;
    const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);
    this.renderer.setSize(w,h,false);
    if(this.composer){this.composer.setPixelRatio(1);this.composer.setSize(w,h);}
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.updateCamera();this.invalidate();
  }
  private updateCamera(){
    const aspect=this.camera.aspect;
    if(this.kind==="tree"){
      const distance=11.8*Math.max(1,1/aspect);
      this.camera.position.set(Math.sin(this.yaw)*distance,6.8,Math.cos(this.yaw)*distance);
      this.camera.lookAt(0,1.73,-.12);
    }else{
      const distance=2.55*Math.max(1,.95/aspect);
      this.camera.position.set(Math.sin(this.yaw+.38)*distance,1.65,Math.cos(this.yaw+.38)*distance);
      this.camera.lookAt(0,.38,0);
      const zoom=this.phase==="closed"?1.4:1;
      if(this.camera.zoom!==zoom){this.camera.zoom=zoom;this.camera.updateProjectionMatrix();}
    }
    this.camera.updateMatrixWorld();
  }
  setGifts(gifts:Gift[],selected?:string){
    const ids=new Set(gifts.map(g=>g.id));
    for(const [id,item] of this.items)if(!ids.has(id)){
      this.content.remove(item.model.root);item.model.dispose();this.items.delete(id);
    }
    for(const gift of gifts){
      let item=this.items.get(gift.id);
      if(item&&JSON.stringify(item.gift.wrap)!==JSON.stringify(gift.wrap)){
        this.content.remove(item.model.root);item.model.dispose();this.items.delete(gift.id);item=undefined;
      }
      if(!item){
        const model=giftModel(gift.wrap);
        const row=Math.floor(gift.slot/10),column=gift.slot%10;
        const offset=column===0?0:Math.ceil(column/2)*(column%2===1?-1:1);
        const angle=offset*.295;
        const radius=1.66+row*.43;
        const root=model.root;
        root.position.set(Math.sin(angle)*radius,.10,Math.cos(angle)*radius-.38);
        root.rotation.y=-angle*.35+(gift.slot%3-1)*.15;
        root.scale.setScalar(.88);
        root.userData.giftId=gift.id;
        this.content.add(root);
        item={gift,model,restY:.10,velocity:0,arrival:!this.initialized||this.reduced?0:performance.now()};
        this.items.set(gift.id,item);
      }
    }
    this.initialized=true;this.selected=selected||null;this.invalidate();
  }
  setShowcase(wrap:Wrap,phase:GiftPhase){
    const key=JSON.stringify(wrap);
    if(!this.showcase||key!==this.wrapKey){
      if(this.showcase){this.content.remove(this.showcase.root);this.showcase.dispose();}
      this.showcase=giftModel(wrap,true);
      this.content.add(this.showcase.root);
      this.wrapKey=key;
    }
    if(this.phase!==phase||this.phaseStart===0){this.phase=phase;this.phaseStart=performance.now();}
    this.invalidate();
  }
  rotate(delta:number){this.targetYaw+=delta;this.invalidate();}
  private pick(event:PointerEvent){
    const rect=this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new T.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),this.camera);
    const hits=this.raycaster.intersectObjects([...this.items.values()].map(item=>item.model.root),true);
    for(const hit of hits){
      let object:T.Object3D|null=hit.object;
      while(object){if(object.userData.giftId)return object.userData.giftId as string;object=object.parent;}
    }
    return null;
  }
  private pointerDown=(event:PointerEvent)=>{
    if(event.button!==0)return;
    this.pointer={x:event.clientX,y:event.clientY,at:this.targetYaw,id:event.pointerId};this.moved=false;
    this.renderer.domElement.setPointerCapture(event.pointerId);
  };
  private pointerMove=(event:PointerEvent)=>{
    if(this.pointer&&this.pointer.id===event.pointerId){
      const dx=event.clientX-this.pointer.x;
      if(Math.abs(dx)>6)this.moved=true;
      if(this.moved){this.targetYaw=this.pointer.at-dx*.008;this.hover=null;this.invalidate();}
    }else if(event.pointerType==="mouse"){
      const id=this.pick(event);
      if(id!==this.hover){this.hover=id;this.renderer.domElement.style.cursor=id?"pointer":"grab";this.invalidate();}
    }
  };
  private pointerUp=(event:PointerEvent)=>{
    if(this.pointer&&!this.moved&&Math.abs(event.clientY-this.pointer.y)<12){
      const id=this.pick(event);if(id)this.onSelect(id);
    }
    this.pointer=null;
    if(this.renderer.domElement.hasPointerCapture(event.pointerId))this.renderer.domElement.releasePointerCapture(event.pointerId);
  };
  private pointerCancel=()=>{this.pointer=null;};
  private pointerLeave=()=>{this.hover=null;this.invalidate();};
  private invalidate(){
    if(!this.raf&&!this.disposed)this.raf=requestAnimationFrame(this.frame);
  }
  private frame=(now:number)=>{
    this.raf=0;
    const dt=Math.min(.04,Math.max(.008,(now-(this.last||now-16))/1000));
    this.last=now;
    let moving=false;
    if(this.reduced){this.yaw=this.targetYaw;this.yawVelocity=0;}
    else{
      this.yawVelocity+=(this.targetYaw-this.yaw)*65*dt;
      this.yawVelocity*=Math.exp(-12*dt);this.yaw+=this.yawVelocity*dt;
      moving=Math.abs(this.targetYaw-this.yaw)>.001||Math.abs(this.yawVelocity)>.001;
    }
    this.updateCamera();
    for(const item of this.items.values()){
      const focused=item.gift.id===this.hover||item.gift.id===this.selected;
      const arrival=item.arrival?1-ease((now-item.arrival)/650):0;
      const target=item.restY+(focused?.13:0)+arrival*.5;
      if(this.reduced){item.model.root.position.y=target;item.velocity=0;}
      else {
        item.velocity+=(target-item.model.root.position.y)*120*dt;
        item.velocity*=Math.exp(-14*dt);item.model.root.position.y+=item.velocity*dt;
        moving||=arrival>0||Math.abs(item.velocity)>.002||Math.abs(target-item.model.root.position.y)>.002;
      }
    }
    if(this.showcase){
      const elapsed=(now-this.phaseStart)/1100;
      const progress=this.reduced?1:Math.min(1,elapsed);
      const closed=this.phase==="wrapping"?progress:this.phase==="opening"?1-progress:this.phase==="unwrapped"?0:1;
      this.showcase.pose(closed);
      this.host.dataset.giftPhase=this.phase;
      this.host.dataset.wrapClosed=closed.toFixed(2);
      moving||=(this.phase==="wrapping"||this.phase==="opening")&&progress<1;
    }
    if(this.composer&&!moving){
      this.composer.render();
      this.host.dataset.ambientOcclusion="ssao";
    }else this.renderer.render(this.scene,this.camera);
    this.host.dataset.renderer="webgl";
    this.host.dataset.viewAngle=this.yaw.toFixed(3);
    this.host.dataset.motion=moving?"moving":"settled";
    if(moving)this.invalidate();
  };
  dispose(){
    this.disposed=true;cancelAnimationFrame(this.raf);this.resizeObserver.disconnect();
    const canvas=this.renderer.domElement;
    canvas.removeEventListener("pointerdown",this.pointerDown);canvas.removeEventListener("pointermove",this.pointerMove);
    canvas.removeEventListener("pointerup",this.pointerUp);canvas.removeEventListener("pointercancel",this.pointerCancel);canvas.removeEventListener("pointerleave",this.pointerLeave);
    disposeObject(this.scene);this.environment.dispose();
    this.ao?.dispose();this.output?.dispose();this.composer?.dispose();
    this.renderer.dispose();this.renderer.forceContextLoss();canvas.remove();
  }
}
