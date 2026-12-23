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

function paintPaperGrain(ctx:CanvasRenderingContext2D,width:number,height:number) {
  const tile=document.createElement("canvas");
  tile.width=128;tile.height=128;
  const tctx=tile.getContext("2d");
  if(!tctx)return;
  const imgData=tctx.createImageData(128,128);
  let seed=2463534242;
  for(let i=0;i<imgData.data.length;i+=4){
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    const v=seed&255;
    imgData.data[i]=v;imgData.data[i+1]=v;imgData.data[i+2]=v;
    imgData.data[i+3]=7;
  }
  tctx.putImageData(imgData,0,0);
  const pattern=ctx.createPattern(tile,"repeat");
  if(!pattern)return;
  ctx.save();
  ctx.fillStyle=pattern;
  ctx.fillRect(0,0,width,height);
  ctx.restore();
}

function drawBrandMark(ctx:CanvasRenderingContext2D,x:number,y:number,size:number) {
  const s=size/32;
  ctx.save();
  ctx.translate(x,y);
  roundedRect(ctx,2*s,2*s,28*s,28*s,7.5*s);
  ctx.clip();

  ctx.fillStyle="#213D31";
  ctx.fillRect(2*s,2*s,28*s,28*s);

  ctx.fillStyle="#2E5443";
  ctx.beginPath();
  ctx.moveTo(2*s,2*s);
  ctx.lineTo(30*s,2*s);
  ctx.lineTo(30*s,10.8*s);
  ctx.lineTo(16*s,19.2*s);
  ctx.lineTo(2*s,10.8*s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle="#193026";
  ctx.beginPath();
  ctx.moveTo(2*s,30*s);
  ctx.lineTo(16*s,19.2*s);
  ctx.lineTo(30*s,30*s);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle="#FAFBF9";
  ctx.lineWidth=1.75*s;
  ctx.lineJoin="round";
  ctx.beginPath();
  ctx.moveTo(2*s,10.8*s);
  ctx.lineTo(16*s,19.2*s);
  ctx.lineTo(30*s,10.8*s);
  ctx.stroke();

  ctx.fillStyle="#FAFBF9";
  ctx.beginPath();
  ctx.arc(16*s,18.7*s,5*s,0,Math.PI*2);
  ctx.fill();

  ctx.fillStyle="#D45D44";
  ctx.beginPath();
  ctx.arc(16*s,18.7*s,3.5*s,0,Math.PI*2);
  ctx.fill();

  ctx.restore();
}

export async function renderStoryCard(data:StoryCardData):Promise<Blob> {
  const width=1080,height=1920;
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d");
  if(!ctx)throw new Error("Couldn't create the Story preview.");
  await document.fonts.ready;
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality="high";

  // Luminous light studio paper canvas
  const base=ctx.createLinearGradient(0,0,0,height);
  base.addColorStop(0,"#F4F5F0");
  base.addColorStop(0.52,"#ECEFE9");
  base.addColorStop(1,"#E3E7DF");
  ctx.fillStyle=base;
  ctx.fillRect(0,0,width,height);

  // Soft studio daylight bloom behind the tree
  const bloom=ctx.createRadialGradient(width/2,950,60,width/2,950,620);
  bloom.addColorStop(0,"rgba(255,255,255,0.68)");
  bloom.addColorStop(0.6,"rgba(255,255,255,0.18)");
  bloom.addColorStop(1,"rgba(255,255,255,0)");
  ctx.fillStyle=bloom;
  ctx.fillRect(0,0,width,height);

  // Subtle cotton-paper grain for tactile print feel
  paintPaperGrain(ctx,width,height);

  // Quiet top editorial masthead (safely below IG username bar)
  ctx.save();
  ctx.font='30px "Young Serif", Georgia, serif';
  const wordmark="Unopened";
  const wordWidth=ctx.measureText(wordmark).width;
  const markSize=38;
  const lockupWidth=markSize+12+wordWidth;
  const startX=(width-lockupWidth)/2;
  const lockupCenterY=212;
  drawBrandMark(ctx,startX,lockupCenterY-markSize/2,markSize);
  ctx.fillStyle="#1C2A22";
  ctx.textAlign="left";
  ctx.textBaseline="middle";
  ctx.fillText(wordmark,startX+markSize+12,lockupCenterY+1);
  ctx.restore();

  // Occasion eyebrow
  ctx.fillStyle="#637067";
  ctx.font='700 19px "Atkinson Hyperlegible", Arial, sans-serif';
  ctx.textBaseline="alphabetic";
  drawSpacedCenteredText(ctx,data.occasionLabel.toUpperCase(),width/2,318,5);

  // Large confident serif headline with adaptive sizing
  let titleSize=94;
  let titleLines:string[]=[];
  for(const size of [94,80,66]){
    titleSize=size;
    ctx.font=`${size}px "Young Serif", Georgia, serif`;
    titleLines=wrapCenteredLines(ctx,data.headline,880,2);
    const fits=titleLines.every(line=>ctx.measureText(line).width<=880);
    if(fits&&(titleLines.length===1||size<=80))break;
  }
  ctx.fillStyle="#1C2A22";
  ctx.textAlign="center";
  const lineHeight=Math.round(titleSize*1.1);
  let titleY=titleLines.length===1?426:402;
  for(const line of titleLines){
    ctx.fillText(line,width/2,titleY,880);
    titleY+=lineHeight;
  }

  // Calm subtitle
  ctx.fillStyle="#5D6B62";
  ctx.font='30px "Atkinson Hyperlegible", Arial, sans-serif';
  const subLines=wrapCenteredLines(ctx,data.subtitle,820,2);
  let subY=titleLines.length===1?490:titleY+6;
  for(const line of subLines){
    ctx.fillText(line,width/2,subY,820);
    subY+=40;
  }

  // Sculptural 3D studio tree centerpiece
  const treeCenterY=965;
  const img=await loadStudioImage(data.imagePath)||await loadStudioImage("/empty-studio.png");
  if(img&&img.naturalWidth>0){
    const drawW=828;
    const drawH=Math.round(drawW*(img.naturalHeight/img.naturalWidth));
    const drawX=Math.round((width-drawW)/2);
    const drawY=Math.round(treeCenterY-drawH/2);

    // Feathery natural daylight shadow under plinth
    ctx.save();
    const shadow=ctx.createRadialGradient(width/2,drawY+drawH-92,30,width/2,drawY+drawH-92,360);
    shadow.addColorStop(0,"rgba(28,42,34,0.18)");
    shadow.addColorStop(0.55,"rgba(28,42,34,0.08)");
    shadow.addColorStop(1,"rgba(28,42,34,0)");
    ctx.fillStyle=shadow;
    ctx.beginPath();
    ctx.ellipse(width/2,drawY+drawH-92,370,84,0,0,Math.PI*2);
    ctx.fill();
    ctx.restore();

    ctx.drawImage(img,drawX,drawY,drawW,drawH);
  }else{
    drawFallbackTree(ctx,width/2,treeCenterY);
  }

  // Minimalist bottom editorial anchor (safely above IG bottom reply bar)
  ctx.fillStyle="rgba(28,42,34,0.16)";
  ctx.fillRect(width/2-48,1424,96,2);

  ctx.fillStyle="#4F5D54";
  ctx.font='27px "Atkinson Hyperlegible", Arial, sans-serif';
  ctx.textAlign="center";
  ctx.fillText(data.openingDetail,width/2,1478,860);

  // Sleek evergreen link pill
  ctx.font='700 25px "Atkinson Hyperlegible", Arial, sans-serif';
  const urlWidth=Math.min(ctx.measureText(data.displayUrl).width,680);
  const pillW=Math.max(460,Math.min(820,Math.round(urlWidth+96)));
  const pillH=78;
  const pillX=Math.round((width-pillW)/2);
  const pillY=1516;

  ctx.save();
  ctx.shadowColor="rgba(28,54,42,0.18)";
  ctx.shadowBlur=28;
  ctx.shadowOffsetY=10;
  roundedRect(ctx,pillX,pillY,pillW,pillH,pillH/2);
  ctx.fillStyle="#213D31";
  ctx.fill();
  ctx.restore();

  ctx.fillStyle="#FAFBF9";
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.fillText(data.displayUrl,width/2,pillY+pillH/2+1,pillW-64);

  ctx.fillStyle="#738077";
  ctx.font='21px "Atkinson Hyperlegible", Arial, sans-serif';
  ctx.textBaseline="alphabetic";
  ctx.fillText(data.stickerPrompt,width/2,1638,820);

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
