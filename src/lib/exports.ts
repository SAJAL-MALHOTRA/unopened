"use client";
import { download } from "./browser";
import { type Message,type Tree,dateLabel } from "./model";
import { type StoryCardData,storyFilename } from "./story";

function escapeHtml(value:string){return value.replace(/[&<>"']/g,(char)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]!));}
function escapeIcs(value:string){return value.replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");}
export function reminder(tree:Tree,slug:string){
  const utc=(value:string)=>new Date(value).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const opening=utc(tree.revealAt);
  const text=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Unopened//Reminder//EN","BEGIN:VEVENT",`UID:${slug}@unopened`,`DTSTAMP:${utc(new Date().toISOString())}`,`DTSTART:${opening}`,`DTEND:${utc(new Date(Date.parse(tree.revealAt)+1800000).toISOString())}`,`SUMMARY:${escapeIcs("Open your Unopened tree")}`,`DESCRIPTION:${escapeIcs(`Your gifts are ready at ${tree.timezone} opening time.`)}`,"BEGIN:VALARM","TRIGGER:-PT0M","ACTION:DISPLAY","DESCRIPTION:Open your gifts","END:VALARM","END:VEVENT","END:VCALENDAR",""].join("\r\n");
  download(new Blob([text],{type:"text/calendar;charset=utf-8"}),"unopened-reminder.ics");
}
export function keepsake(tree:Tree,messages:Message[]){
  const title=`${tree.ownerName}'s tree`;
  const cards=messages.map(gift=>`<article><h2>${escapeHtml(gift.senderName)}</h2><p>${escapeHtml(gift.message)}</p></article>`).join("");
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>body{font-family:Georgia,serif;background:#eef1f4;color:#15233b;max-width:680px;margin:0 auto;padding:32px;line-height:1.6}h1{font-size:2.6rem}article{border-top:1px solid #9aa6bc;padding:20px 0}article p{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><p>Unopened</p><h1>${escapeHtml(title)}</h1><p>Opened ${escapeHtml(dateLabel(tree.revealAt,tree.timezone))}</p>${cards}</body></html>`;
  download(new Blob([html],{type:"text/html;charset=utf-8"}),"unopened-keepsake.html");
}
export async function replyCard(name:string,text:string,downloadOnly=false) {
  const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Couldn't create the card.");
  await document.fonts.ready;
  ctx.fillStyle="#15233B";ctx.fillRect(0,0,1080,1350);
  ctx.fillStyle="#EEF1F4";ctx.fillRect(95,105,890,1140);
  ctx.fillStyle="#FF6B4A";ctx.fillRect(155,180,90,12);
  ctx.fillStyle="#15233B";ctx.font='64px "Young Serif", Georgia';ctx.fillText("Thank you.",155,290);
  ctx.font='43px "Atkinson Hyperlegible", Arial';
  const words=text.split(/\s+/);let line="",y=410;
  const maxWidth=760;
  for(const word of words){
    const chunks=word.match(/.{1,22}/gu)||[""];
    for(const chunk of chunks){
      const test=line?line+" "+chunk:chunk;
      if(ctx.measureText(test).width>maxWidth&&line){ctx.fillText(line,155,y);y+=58;line=chunk;}else line=test;
    }
  }
  if(line)ctx.fillText(line,155,y);
  ctx.font='36px "Atkinson Hyperlegible", Arial';ctx.fillText(`— ${name}`,155,1130,maxWidth);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("Couldn't create the card.")),"image/png"));
  const file=new File([blob],"unopened-thank-you.png",{type:"image/png"});
  if(!downloadOnly&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:"Thank you"});return;}catch(error){if((error as Error).name==="AbortError")return;}}
  download(blob,file.name);
}

function roundedRect(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number) {
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();
}

function wrapCenteredLines(ctx:CanvasRenderingContext2D,text:string,maxWidth:number,maxLines:number):string[] {
  const words=text.trim().split(/\s+/).filter(Boolean);
  const lines:string[]=[];
  let current="";
  for(const word of words){
    const test=current?`${current} ${word}`:word;
    if(ctx.measureText(test).width<=maxWidth){
      current=test;
      continue;
    }
    if(current){
      lines.push(current);
      if(lines.length>=maxLines)return lines;
      current="";
    }
    if(ctx.measureText(word).width<=maxWidth){
      current=word;
    }else{
      let chunk="";
      for(const char of Array.from(word)){
        if(ctx.measureText(chunk+char).width>maxWidth&&chunk){
          lines.push(chunk);
          if(lines.length>=maxLines)return lines;
          chunk=char;
        }else{
          chunk+=char;
        }
      }
      current=chunk;
    }
  }
  if(current&&lines.length<maxLines)lines.push(current);
  return lines;
}

function drawSpacedCenteredText(ctx:CanvasRenderingContext2D,text:string,cx:number,y:number,letterSpacing:number) {
  const chars=Array.from(text);
  const widths=chars.map(ch=>ctx.measureText(ch).width);
  const total=widths.reduce((sum,w)=>sum+w,0)+Math.max(0,chars.length-1)*letterSpacing;
  let x=cx-total/2;
  ctx.save();
  ctx.textAlign="left";
  for(let i=0;i<chars.length;i++){
    ctx.fillText(chars[i],x,y);
    x+=widths[i]+letterSpacing;
  }
  ctx.restore();
}

function loadStudioImage(src:string):Promise<HTMLImageElement|null> {
  return new Promise(resolve=>{
    const img=new Image();
    img.decoding="async";
    img.onload=()=>resolve(img);
    img.onerror=()=>resolve(null);
    img.src=src;
  });
}

function drawFallbackTree(ctx:CanvasRenderingContext2D,cx:number,cy:number) {
  ctx.save();
  ctx.fillStyle="rgba(238,241,244,0.14)";
  ctx.beginPath();ctx.ellipse(cx,cy+225,220,46,0,0,Math.PI*2);ctx.fill();
  const tiers=[
    {y:cy-220,w:125,h:150,c:"#1E4A39"},
    {y:cy-120,w:185,h:170,c:"#194031"},
    {y:cy-5,w:240,h:195,c:"#153629"},
  ];
  for(const tier of tiers){
    ctx.fillStyle=tier.c;
    ctx.beginPath();
    ctx.moveTo(cx,tier.y);
    ctx.lineTo(cx+tier.w,tier.y+tier.h);
    ctx.lineTo(cx-tier.w,tier.y+tier.h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle="#D8A756";
  ctx.beginPath();ctx.arc(cx,cy-232,18,0,Math.PI*2);ctx.fill();
  ctx.restore();
}

export async function renderStoryCard(data:StoryCardData):Promise<Blob> {
  const width=1080,height=1920;
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d");
  if(!ctx)throw new Error("Couldn't create the Story preview.");
  await document.fonts.ready;

  // Deep night base + soft radial studio ambiance
  ctx.fillStyle="#15233B";
  ctx.fillRect(0,0,width,height);

  const glow=ctx.createRadialGradient(width/2,920,60,width/2,920,680);
  glow.addColorStop(0,"rgba(48,79,124,0.52)");
  glow.addColorStop(0.55,"rgba(28,47,78,0.28)");
  glow.addColorStop(1,"rgba(21,35,59,0)");
  ctx.fillStyle=glow;
  ctx.fillRect(0,0,width,height);

  const starGlow=ctx.createRadialGradient(width/2,700,10,width/2,700,260);
  starGlow.addColorStop(0,"rgba(255,224,168,0.12)");
  starGlow.addColorStop(1,"rgba(255,224,168,0)");
  ctx.fillStyle=starGlow;
  ctx.fillRect(0,0,width,height);

  // Architectural orbit ring echoing the landing studio
  ctx.save();
  ctx.strokeStyle="rgba(154,166,188,0.16)";
  ctx.lineWidth=2;
  ctx.beginPath();
  ctx.arc(width/2,915,356,0,Math.PI*2);
  ctx.stroke();
  ctx.restore();

  // Subtle stationery border frame
  ctx.save();
  roundedRect(ctx,46,46,width-92,height-92,36);
  ctx.strokeStyle="rgba(154,166,188,0.18)";
  ctx.lineWidth=2;
  ctx.stroke();
  ctx.restore();

  // Top brand lockup (within Instagram Story safe zone)
  ctx.save();
  ctx.font='34px "Young Serif", Georgia, serif';
  const wordmark="Unopened";
  const wordWidth=ctx.measureText(wordmark).width;
  const markSize=22;
  const lockupWidth=markSize+18+wordWidth;
  const startX=(width-lockupWidth)/2;
  const markCenterX=startX+markSize/2;
  const markCenterY=196;
  ctx.save();
  ctx.translate(markCenterX,markCenterY);
  ctx.rotate(Math.PI/4);
  ctx.fillStyle="#FF6B4A";
  ctx.fillRect(-markSize/2,-markSize/2,markSize,markSize);
  ctx.fillStyle="#B84D36";
  ctx.fillRect(0,-markSize/2,markSize/2,markSize);
  ctx.restore();
  ctx.fillStyle="#EEF1F4";
  ctx.textAlign="left";
  ctx.textBaseline="middle";
  ctx.fillText(wordmark,startX+markSize+18,markCenterY+2);
  ctx.restore();

  // Accent rule + Occasion kicker
  ctx.fillStyle="#FF6B4A";
  ctx.fillRect(width/2-28,246,56,5);
  ctx.fillStyle="#9AA6BC";
  ctx.font='700 22px "Atkinson Hyperlegible", Arial, sans-serif';
  ctx.textBaseline="alphabetic";
  drawSpacedCenteredText(ctx,data.occasionLabel.toUpperCase(),width/2,298,4.5);

  // Personalized owner headline with adaptive sizing
  let titleSize=84;
  let titleLines:string[]=[];
  for(const size of [84,72,60]){
    titleSize=size;
    ctx.font=`${size}px "Young Serif", Georgia, serif`;
    titleLines=wrapCenteredLines(ctx,data.headline,880,2);
    const fits=titleLines.every(line=>ctx.measureText(line).width<=880);
    if(fits&&(titleLines.length===1||size<=72))break;
  }
  ctx.fillStyle="#EEF1F4";
  ctx.textAlign="center";
  const lineHeight=Math.round(titleSize*1.12);
  let titleY=titleLines.length===1?408:384;
  for(const line of titleLines){
    ctx.fillText(line,width/2,titleY,880);
    titleY+=lineHeight;
  }

  // Subtitle
  ctx.fillStyle="#9AA6BC";
  ctx.font='31px "Atkinson Hyperlegible", Arial, sans-serif';
  const subLines=wrapCenteredLines(ctx,data.subtitle,820,2);
  let subY=titleLines.length===1?476:titleY+6;
  for(const line of subLines){
    ctx.fillText(line,width/2,subY,820);
    subY+=42;
  }

  // Hero 3D studio tree render
  const treeCenterY=925;
  const img=await loadStudioImage(data.imagePath)||await loadStudioImage("/empty-studio.png");
  if(img&&img.naturalWidth>0){
    const drawW=670;
    const drawH=Math.round(drawW*(img.naturalHeight/img.naturalWidth));
    const drawX=Math.round((width-drawW)/2);
    const drawY=Math.round(treeCenterY-drawH/2);
    // Soft grounding shadow under plinth
    ctx.save();
    const shadow=ctx.createRadialGradient(width/2,drawY+drawH-76,40,width/2,drawY+drawH-76,270);
    shadow.addColorStop(0,"rgba(7,13,24,0.52)");
    shadow.addColorStop(1,"rgba(7,13,24,0)");
    ctx.fillStyle=shadow;
    ctx.beginPath();
    ctx.ellipse(width/2,drawY+drawH-76,275,70,0,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
    ctx.drawImage(img,drawX,drawY,drawW,drawH);
  }else{
    drawFallbackTree(ctx,width/2,treeCenterY);
  }

  // Opening date stationery card
  const cardX=120,cardY=1286,cardW=840,cardH=166;
  ctx.save();
  roundedRect(ctx,cardX,cardY,cardW,cardH,26);
  ctx.fillStyle="rgba(238,241,244,0.065)";
  ctx.fill();
  ctx.strokeStyle="rgba(154,166,188,0.25)";
  ctx.lineWidth=2;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle="#FF6B4A";
  ctx.font='700 20px "Atkinson Hyperlegible", Arial, sans-serif';
  drawSpacedCenteredText(ctx,"OPENS",width/2,cardY+42,4);

  ctx.fillStyle="#EEF1F4";
  ctx.font='42px "Young Serif", Georgia, serif';
  ctx.textAlign="center";
  ctx.fillText(data.openingDateLabel,width/2,cardY+96,cardW-64);

  ctx.fillStyle="#9AA6BC";
  ctx.font='25px "Atkinson Hyperlegible", Arial, sans-serif';
  ctx.fillText(data.openingDetail,width/2,cardY+136,cardW-64);

  // Instagram Link Sticker drop zone (above Instagram bottom reply safe zone)
  const stickerX=160,stickerY=1488,stickerW=760,stickerH=134;
  ctx.save();
  roundedRect(ctx,stickerX,stickerY,stickerW,stickerH,24);
  ctx.fillStyle="rgba(255,107,74,0.08)";
  ctx.fill();
  ctx.setLineDash([12,10]);
  ctx.strokeStyle="rgba(238,241,244,0.34)";
  ctx.lineWidth=2.5;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle="#FF6B4A";
  ctx.font='700 20px "Atkinson Hyperlegible", Arial, sans-serif';
  drawSpacedCenteredText(ctx,data.stickerPrompt.toUpperCase(),width/2,stickerY+48,3.2);

  ctx.fillStyle="#EEF1F4";
  ctx.font='700 27px "Atkinson Hyperlegible", Arial, sans-serif';
  ctx.textAlign="center";
  ctx.fillText(data.displayUrl,width/2,stickerY+98,stickerW-56);

  return await new Promise<Blob>((resolve,reject)=>
    canvas.toBlob(value=>value?resolve(value):reject(new Error("Couldn't create the Story image.")),"image/png"),
  );
}

export async function shareStoryCard(
  data:StoryCardData,
  existingBlob?:Blob|null,
  downloadOnly=false,
):Promise<"shared"|"downloaded"|"cancelled"> {
  const blob=existingBlob||await renderStoryCard(data);
  const filename=storyFilename(data);
  const file=new File([blob],filename,{type:"image/png"});
  if(!downloadOnly&&navigator.canShare?.({files:[file]})){
    try{
      await navigator.share({files:[file],title:`${data.ownerName}'s tree on Unopened`});
      return "shared";
    }catch(error){
      if((error as Error).name==="AbortError")return "cancelled";
    }
  }
  download(blob,filename);
  return "downloaded";
}
