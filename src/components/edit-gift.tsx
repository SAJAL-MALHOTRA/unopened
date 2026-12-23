"use client";
import Link from "next/link";
import { useEffect,useState,type FormEvent } from "react";
import {Header,MessageFields,WrapPicker,Notice} from "./common";
import {api,saveEdit,storedEdit} from "@/lib/browser";
import {defaultWrap,type Wrap} from "@/lib/model";
type Editable={senderName:string;message:string;wrap:Wrap;slug:string;ownerName:string};
export function EditGift({id}:{id:string}) {
  const [key,setKey]=useState("");const [gift,setGift]=useState<Editable|null>(null);
  const [name,setName]=useState("");const [message,setMessage]=useState("");const [wrap,setWrap]=useState<Wrap>(defaultWrap);
  const [error,setError]=useState("");const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");const [confirm,setConfirm]=useState(false);const [removed,setRemoved]=useState(false);
  useEffect(()=>{
    const value=location.hash.slice(1)||storedEdit(id);setKey(value);
    if(!value){setLoading(false);setError("Open the edit link you saved.");return;}
    api<Editable>(`/api/gifts/${id}`,{headers:{Authorization:`Bearer ${value}`}}).then(data=>{
      setGift(data);setName(data.senderName);setMessage(data.message);setWrap(data.wrap);saveEdit(id,value);
      history.replaceState(null,"",location.pathname+location.search);
    }).catch(e=>setError(e.message)).finally(()=>setLoading(false));
  },[id]);
  async function save(event:FormEvent){
    event.preventDefault();setBusy(true);setError("");setStatus("");
    try{await api(`/api/gifts/${id}`,{method:"PATCH",headers:{Authorization:`Bearer ${key}`},body:JSON.stringify({senderName:name,message,wrap})});setStatus("Changes saved.");}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  async function remove(){
    setBusy(true);setError("");
    try{await api(`/api/gifts/${id}`,{method:"DELETE",headers:{Authorization:`Bearer ${key}`}});setRemoved(true);try{localStorage.removeItem(`unopened-gift-${id}`);}catch{}}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <><Header/><main data-pin="edit-page" className="edit-page"><section data-pin="edit-panel" className="flow-panel">
    <h1 data-pin="edit-title">{removed?"Gift removed.":loading?"Loading your gift…":"Edit your gift."}</h1><Notice error={error}/>
    {gift&&removed&&<Link data-pin="back-tree-removed" className="primary full" href={`/t/${gift.slug}`}>Back to the tree</Link>}
    {gift&&!removed&&<><p data-pin="edit-recipient" className="muted">For {gift.ownerName}</p><form data-pin="edit-form" onSubmit={save}><MessageFields name={name} message={message} onName={setName} onMessage={setMessage}/><WrapPicker wrap={wrap} onChange={setWrap}/>{status&&<p data-pin="edit-status" role="status">{status}</p>}<button data-pin="save-edit" className="primary full" disabled={busy}>Save changes</button></form>
      {confirm?<div data-pin="delete-gift-confirmation" className="confirmation"><p data-pin="delete-gift-warning">Permanently remove your gift?</p><button data-pin="confirm-delete-gift" className="secondary" disabled={busy} onClick={remove}>Remove gift</button><button data-pin="cancel-delete-gift" className="text-button" onClick={()=>setConfirm(false)}>Cancel</button></div>:<button data-pin="delete-gift" className="text-button danger" onClick={()=>setConfirm(true)}>Remove gift</button>}
      <Link data-pin="back-tree" className="text-button" href={`/t/${gift.slug}`}>Back to the tree</Link>
    </>}
  </section></main></>;
}
