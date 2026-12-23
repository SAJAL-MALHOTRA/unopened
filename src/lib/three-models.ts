import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { paperColors,ribbonColors,type Wrap } from "./model";

export function random(seed:number) {
  return () => {
    seed=(seed*1664525+1013904223)>>>0;
    return seed/4294967296;
  };
}
export const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export const ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const UP=new T.Vector3(0,1,0);

export function grain(kind:"paper"|"linen"|"wood"|"stone") {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext("2d")!;
  const pixels=ctx.createImageData(256,256);
  const rng=random(9021);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    let value=209+(rng()-.5)*31;
    if(kind==="wood")value=185+20*Math.sin(x*.23+Math.sin(y*.018)*2)+9*Math.sin(x*.91)+rng()*22;
    if(kind==="linen")value+=10*Math.sin(x*Math.PI/2)+10*Math.sin(y*Math.PI/2);
    if(kind==="stone")value+=9*Math.sin(x*.035+y*.061)+6*Math.cos(x*.12-y*.044)+(rng()<.04?-30:0);
    const i=(y*256+x)*4;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
}
function material(color:T.ColorRepresentation,texture:T.Texture,roughness=.78,metalness=0) {
  return new T.MeshStandardMaterial({color,map:texture,bumpMap:texture,bumpScale:.022,roughness,metalness});
}
function mesh(geometry:T.BufferGeometry,mat:T.Material) {
  const item=new T.Mesh(geometry,mat);
  item.castShadow=true;item.receiveShadow=true;
  return item;
}
function box(w:number,h:number,d:number,mat:T.Material,r=.02) {
  return mesh(new RoundedBoxGeometry(w,h,d,2,r),mat);
}
function ribbonStrip(points:T.Vector3[],width:number,mat:T.Material) {
  const curve=new T.CatmullRomCurve3(points);
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  for(let i=0;i<=28;i++){
    const p=curve.getPoint(i/28);
    const tangent=curve.getTangent(i/28);
    const side=new T.Vector3().crossVectors(tangent,new T.Vector3(0,0,1)).normalize().multiplyScalar(width/2);
    for(const sign of [-1,1]){
      const v=p.clone().addScaledVector(side,sign);
      vertices.push(v.x,v.y,v.z);uv.push(sign===-1?0:1,i/28);
    }
    if(i<28){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return mesh(geometry,mat);
}

export type GiftModel={root:T.Group; pose:(closed:number)=>void; dispose:()=>void};
export function giftModel(wrap:Wrap,animated=false):GiftModel {
  const root=new T.Group();
  const dimensions=wrap.shape==="tall"?[.42,.68,.42]:wrap.shape==="wide"?[.72,.29,.51]:[.53,.48,.52];
  const [w,h,d]=dimensions;
  const paper=grain("paper"),cloth=grain("linen");
  const paperMat=material(paperColors[wrap.paper][0],paper,.77);
  const insideMat=material("#c6aa87",paper,.92);
  const ribbonMat=new T.MeshPhysicalMaterial({color:ribbonColors[wrap.ribbon],map:cloth,roughness:.36,metalness:.15,sheen:1,sheenColor:new T.Color("#f9e0ac"),sheenRoughness:.4,side:T.DoubleSide});
  if(animated){
    const wall=.026;
    const bottom=box(w,wall,d,insideMat,.006);
    bottom.position.y=wall/2;root.add(bottom);
    for(const sign of [-1,1]){
      const front=box(w,h,wall,insideMat,.006);
      front.position.set(0,h/2,sign*(d/2-wall/2));root.add(front);
      const side=box(wall,h,d-wall*2,insideMat,.006);
      side.position.set(sign*(w/2-wall/2),h/2,0);root.add(side);
    }
  }else{
    const body=box(w,h,d,paperMat);
    body.position.y=h/2;root.add(body);
  }
  const lid=new T.Group();
  const lidTop=box(w+.045,.085,d+.045,paperMat,.018);
  lidTop.position.y=.022;lid.add(lidTop);
  const bandWidth=Math.min(w,d)*.17;
  const lidBandX=box(w+.047,.014,bandWidth,ribbonMat,.003);
  lidBandX.position.y=.071;lid.add(lidBandX);
  const lidBandZ=box(bandWidth,.015,d+.047,ribbonMat,.003);
  lidBandZ.position.y=.073;lid.add(lidBandZ);
  const bow=new T.Group();bow.position.y=.093;
  for(const sign of [-1,1]){
    const points=[new T.Vector3(0,0,0),new T.Vector3(sign*w*.15,.11,-.015),new T.Vector3(sign*w*.43,.135,.018),new T.Vector3(sign*w*.34,.027,.04),new T.Vector3(0,0,0)];
    bow.add(ribbonStrip(points,bandWidth*.78,ribbonMat));
    const tail=ribbonStrip([new T.Vector3(0,0,.015),new T.Vector3(sign*w*.16,.015,.07),new T.Vector3(sign*w*.37,-.015,.11)],bandWidth*.65,ribbonMat);
    bow.add(tail);
  }
  const knot=box(bandWidth,.065,bandWidth*.85,ribbonMat,.015);
  knot.position.y=.015;bow.add(knot);lid.add(bow);root.add(lid);
  const bands=new T.Group();
  for(const sign of [-1,1]){
    const front=box(bandWidth,h,.014,ribbonMat,.003);front.position.set(0,h/2,sign*(d/2+.006));bands.add(front);
    const side=box(.014,h,bandWidth,ribbonMat,.003);side.position.set(sign*(w/2+.006),h/2,0);bands.add(side);
  }
  root.add(bands);
  const flaps:T.Group[]=[];
  if(animated){
    for(const [axis,sign] of [["x",1],["x",-1],["z",1],["z",-1]] as const){
      const flap=new T.Group();
      if(axis==="x"){
        flap.position.z=sign*(d/2+.009);
        const part=box(w+.02,h,.014,paperMat,.003);part.position.y=h/2;flap.add(part);
      }else{
        flap.position.x=sign*(w/2+.009);
        const part=box(.014,h,d+.02,paperMat,.003);part.position.y=h/2;flap.add(part);
      }
      const fold=new T.Group();fold.position.y=h;
      if(axis==="x"){
        const part=box(w,.012,d/2+.01,paperMat,.002);part.position.z=-sign*d/4;fold.add(part);
      }else{
        const part=box(w/2+.01,.012,d,paperMat,.002);part.position.x=-sign*w/4;fold.add(part);
      }
      flap.add(fold);root.add(flap);flaps.push(flap);
      flap.userData={axis,sign,fold};
    }
  }
  const card=animated?box(w*.76,.012,d*.74,material("#f4ead4",paper,.9),.006):null;
  if(card)root.add(card);
  function pose(closed:number){
    const paperFold=ease(closed/.55), topFold=ease((closed-.40)/.28), lidClose=ease((closed-.60)/.26), ribbonClose=ease((closed-.78)/.22);
    for(const flap of flaps){
      const {axis,sign,fold}=flap.userData;
      flap.rotation[axis as "x"|"z"]=(axis==="x"?sign:-sign)*(1-paperFold)*Math.PI*.49;
      fold.rotation[axis as "x"|"z"]=(axis==="x"?-sign:sign)*(1-topFold)*Math.PI*.9;
    }
    const lift=1-lidClose;
    // The lid clears the box in a lifting arc, then rests beside it.
    lid.position.set(lift*w*1.34,h*(1-lift)+Math.sin(lift*Math.PI)*h*.83+lift*.105,-lift*d*.88);
    lid.rotation.set(-Math.sin(lift*Math.PI)*.36-lift*.08,0,Math.sin(lift*Math.PI)*.22);
    bow.scale.set(.58+.42*ribbonClose,.06+.94*ribbonClose,.7+.3*ribbonClose);
    bow.position.y=.093+(1-ribbonClose)*.06;
    bow.rotation.z=(1-ribbonClose)*.72;
    bow.rotation.y=(1-ribbonClose)*1.1;
    bands.scale.set(1+(.11*(1-ribbonClose)),Math.max(.01,ribbonClose),1+(.11*(1-ribbonClose)));
    bands.position.y=h*(1-ribbonClose)*.02;
    if(card){card.position.y=h*.72+(1-ease(closed/.36))*h*.38;card.rotation.x=(1-ease(closed/.36))*-.58;}
  }
  pose(1);
  return {root,pose,dispose:()=>disposeObject(root)};
}

function instances(geometry:T.BufferGeometry,mat:T.Material,values:{matrix:T.Matrix4;color?:T.Color}[]) {
  const result=new T.InstancedMesh(geometry,mat,values.length);
  values.forEach((value,index)=>{result.setMatrixAt(index,value.matrix);if(value.color)result.setColorAt(index,value.color);});
  result.castShadow=true;result.receiveShadow=true;
  result.instanceMatrix.needsUpdate=true;
  if(result.instanceColor)result.instanceColor.needsUpdate=true;
  return result;
}
function needleGeometry(){
  const g=new T.BufferGeometry();
  const v=[0,0,0,-.45,.32,0,0,.29,.19,.45,.32,0,0,1,0,0,.29,-.19];
  g.setAttribute("position",new T.Float32BufferAttribute(v,3));
  g.setIndex([0,1,2,0,2,3,0,3,5,0,5,1,1,4,2,2,4,3,3,4,5,5,4,1]);g.computeVertexNormals();
  return g;
}
export function christmasTree(ornaments=true,small=false) {
  const root=new T.Group(),rng=random(8002);
  const foliage:{matrix:T.Matrix4;color:T.Color}[]=[],stems:{matrix:T.Matrix4}[]=[];
  const stemMat=material("#775342",grain("wood"),.9);
  const leafMat=new T.MeshStandardMaterial({color:"#ffffff",roughness:.87,metalness:0});
  const trunk=mesh(new T.CylinderGeometry(.045,.15,4.05,12),stemMat);
  trunk.position.y=2.025;root.add(trunk);
  const colors=["#153c2b","#22573a","#37694a","#50815a","#749667"].map(c=>new T.Color(c));
  const dummy=new T.Object3D();
  function stem(a:T.Vector3,b:T.Vector3,r:number){
    const delta=b.clone().sub(a);
    dummy.position.copy(a).addScaledVector(delta,.5);
    dummy.quaternion.setFromUnitVectors(UP,delta.clone().normalize());
    dummy.scale.set(r,delta.length(),r);dummy.updateMatrix();
    stems.push({matrix:dummy.matrix.clone()});
  }
  function needles(a:T.Vector3,b:T.Vector3,steps:number,density:number,tint:number){
    const dir=b.clone().sub(a).normalize();
    const normal=new T.Vector3().crossVectors(dir,UP).normalize();
    if(normal.lengthSq()<.01)normal.set(1,0,0);
    const other=new T.Vector3().crossVectors(dir,normal).normalize();
    for(let i=0;i<steps;i++)for(let n=0;n<density;n++){
      const t=(i+rng()*.8)/steps;
      const angle=n/density*Math.PI*2+i*1.3+rng()*.55;
      const direction=dir.clone().multiplyScalar(.26+rng()*.38).addScaledVector(normal,Math.cos(angle)).addScaledVector(other,Math.sin(angle)).normalize();
      dummy.position.copy(a).lerp(b,t);
      dummy.quaternion.setFromUnitVectors(UP,direction);
      const l=(.082+rng()*.115)*(1-.35*t);
      dummy.scale.set(.015+rng()*.011,l,.016);
      dummy.updateMatrix();
      const ci=Math.min(colors.length-1,Math.floor(rng()*3.7+tint));
      foliage.push({matrix:dummy.matrix.clone(),color:colors[ci].clone().multiplyScalar(.83+rng()*.3)});
    }
  }
  const tiers=12;
  for(let tier=0;tier<tiers;tier++){
    const y=.47+tier*.288;
    const radius=1.68*Math.pow(1-tier/tiers,.78);
    const branchCount=Math.max(5,Math.round(14-tier*.73));
    for(let branch=0;branch<branchCount;branch++){
      const az=branch/branchCount*Math.PI*2+tier*2.21+(rng()-.5)*.13;
      const dir=new T.Vector3(Math.cos(az),0,Math.sin(az)),side=new T.Vector3(-dir.z,0,dir.x);
      const length=radius*(.84+rng()*.18);
      const start=new T.Vector3(0,y+rng()*.12,0);
      const end=start.clone().addScaledVector(dir,length).add(new T.Vector3(0,.02+rng()*.16,0));
      const middle=start.clone().lerp(end,.53).add(new T.Vector3(0,-.13*(1-tier/tiers),0));
      stem(start,middle,.03*(1-tier/16));stem(middle,end,.018);
      needles(start,middle,7,4,0);needles(middle,end,small?8:11,6,.6);
      for(let twig=0;twig<7;twig++){
        const f=.18+twig*.105;
        const from=f<.53?start.clone().lerp(middle,f/.53):middle.clone().lerp(end,(f-.53)/.47);
        const sign=twig%2?1:-1;
        const to=from.clone().addScaledVector(dir,length*(.22+rng()*.12)*(1-f*.5)).addScaledVector(side,sign*length*(.22+rng()*.12)*(1-f*.65)).add(new T.Vector3(0,.08+rng()*.19,0));
        stem(from,to,.009);
        needles(from,to,small?7:12,small?6:7,.65);
        const p=from.clone().lerp(to,.5);
        const tip=p.clone().addScaledVector(dir,length*.16).add(new T.Vector3(0,.15,0));
        needles(p,tip,small?5:7,small?4:5,1);
      }
    }
  }
  const tipBase=new T.Vector3(0,3.56,0),tipTop=new T.Vector3(0,4.14,0);
  needles(tipBase,tipTop,20,12,1);
  root.add(instances(needleGeometry(),leafMat,foliage));
  root.add(instances(new T.CylinderGeometry(.55,1,1,5),stemMat,stems));
  if(ornaments){
    const gold=new T.MeshPhysicalMaterial({color:"#d5ad63",metalness:.85,roughness:.22,clearcoat:.45});
    const red=new T.MeshPhysicalMaterial({color:"#962d24",metalness:.39,roughness:.24,clearcoat:1,clearcoatRoughness:.15});
    const pearl=new T.MeshPhysicalMaterial({color:"#f2debd",metalness:.18,roughness:.38,clearcoat:.6});
    const sphere=new T.SphereGeometry(1,16,12);
    for(let i=0;i<29;i++){
      const f=(i+.5)/29, y=.55+f*3.13;
      const a=i*2.39996;
      const r=1.58*Math.pow(1-f,.78)*(.91+rng()*.10);
      const size=.075+rng()*.055;
      const item=mesh(sphere,[gold,red,pearl][i%3]);
      item.scale.setScalar(size);item.position.set(Math.cos(a)*r,y,Math.sin(a)*r);
      root.add(item);
      const cap=mesh(new T.CylinderGeometry(size*.24,size*.28,.035,8),gold);
      cap.position.copy(item.position);cap.position.y+=size+.01;root.add(cap);
    }
    const lightMat=new T.MeshStandardMaterial({color:"#ffebba",emissive:"#ffc56a",emissiveIntensity:1.1,roughness:.35});
    const bulbs:{matrix:T.Matrix4}[]=[];
    const wirePoints:T.Vector3[]=[];
    for(let i=0;i<124;i++){
      const f=i/123,y=.57+f*3.38;
      const r=1.53*Math.pow(1-f,.8)+.04;
      const a=f*Math.PI*2*8.4+.5;
      const p=new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
      wirePoints.push(p);
      dummy.position.copy(p);dummy.quaternion.identity();dummy.scale.set(.031,.041,.031);dummy.updateMatrix();bulbs.push({matrix:dummy.matrix.clone()});
    }
    const wire=mesh(new T.TubeGeometry(new T.CatmullRomCurve3(wirePoints),190,.008,4,false),new T.MeshStandardMaterial({color:"#233e2d",roughness:.9}));
    wire.castShadow=false;root.add(wire);
    const lights=instances(new T.SphereGeometry(1,8,6),lightMat,bulbs);lights.castShadow=false;root.add(lights);
    const star=new T.Shape();
    for(let i=0;i<10;i++){
      const a=Math.PI/2+i*Math.PI/5,r=i%2?.13:.29;
      if(i===0)star.moveTo(Math.cos(a)*r,Math.sin(a)*r);else star.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    star.closePath();
    const topper=mesh(new T.ExtrudeGeometry(star,{depth:.055,bevelEnabled:true,bevelSegments:2,bevelSize:.025,bevelThickness:.025,steps:1}),gold);
    topper.position.set(0,4.23,0);root.add(topper);
  }
  return root;
}

export function disposeObject(root:T.Object3D){
  const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();
  root.traverse(obj=>{
    if(obj instanceof T.Mesh){
      geometries.add(obj.geometry);
      (Array.isArray(obj.material)?obj.material:[obj.material]).forEach(mat=>{
        materials.add(mat);
        for(const value of Object.values(mat))if(value instanceof T.Texture)textures.add(value);
      });
    }
  });
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
}
