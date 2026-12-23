"use client";

import { useEffect,useState } from "react";

const errors: Record<string,string> = {
  invalid_date:"Choose a date between tomorrow and one year from today.",invalid_request:"Check the fields and try again.",
  forbidden:"This link does not have access.",locked:"The reveal time has passed or the gifts are still sealed.",
  not_found:"This tree or gift could not be found.",conflict:"This gift already exists.",full:"This tree is full.",
  rate_limited:"Too many requests. Try again later.",server_error:"Something went wrong. Try again.",
};
export async function api<T>(path:string,options?:RequestInit):Promise<T> {
  let response:Response;
  try { response = await fetch(path,{...options,headers:{...(options?.body?{"Content-Type":"application/json"}:{}),...options?.headers},cache:"no-store"}); }
  catch { throw new Error("You're offline. Reconnect and try again."); }
  const data = await response.json().catch(()=>({error:"server_error"}));
  if (!response.ok) throw new Error(errors[data.error]||errors.server_error);
  return data;
}
export function post<T>(path:string,data:unknown) { return api<T>(path,{method:"POST",body:JSON.stringify(data)}); }
export function randomKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
export function publicLink(slug:string) { return `${location.origin}/t/${slug}`; }
export function ownerLink(slug:string,key:string) { return `${publicLink(slug)}/open#${key}`; }
export function editLink(id:string,key:string) { return `${location.origin}/g/${id}#${key}`; }
export function saveEdit(id:string,key:string) {
  try { localStorage.setItem(`unopened-gift-${id}`,key); } catch { /* Link can still be copied. */ }
}
export function storedEdit(id:string) {
  try { return localStorage.getItem(`unopened-gift-${id}`)||""; } catch { return ""; }
}
export async function shareLink(url:string,title:string) {
  if (navigator.share) { try { await navigator.share({title,url}); return "Shared."; } catch (error) { if ((error as Error).name==="AbortError") return ""; } }
  await navigator.clipboard.writeText(url); return "Link copied.";
}
export function download(blob:Blob,filename:string) {
  const url=URL.createObjectURL(blob); const link=document.createElement("a");
  link.href=url; link.download=filename; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function useOnline() {
  const [online,setOnline]=useState(true);
  useEffect(()=>{ const update=()=>setOnline(navigator.onLine);update();window.addEventListener("online",update);window.addEventListener("offline",update);return()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update);}; },[]);
  return online;
}
