"use client";
import { download } from "./browser";
import { type Message,type Tree,dateLabel } from "./model";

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
