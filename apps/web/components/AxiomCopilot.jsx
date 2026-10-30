'use client';
import {useEffect,useRef,useState} from 'react';
const starter=['Explain Bid, Ask and Spread.','How does Polymarket YES/NO work?','Explain Position Sizing with an example.','What is the Edge after fees?'];
const api=async (route,opts={})=>{const r=await fetch('/api/ai/'+route,{credentials:'same-origin',cache:'no-store',...opts});if(!r.ok){let d={};try{d=await r.json()}catch{}throw Error(d.error||'AI request failed')}return r};
function TextView({text}){return <div className="axiom-ai-text">{text}</div>}
export default function AxiomCopilot(){
 const [open,setOpen]=useState(false),[settings,setSettings]=useState(false),[models,setModels]=useState([]),[model,setModel]=useState(''),[config,setConfig]=useState(null);
 const [messages,setMessages]=useState([{role:'assistant',content:'Welcome to Axiom AI. Ask about Trading concepts or using Axiom. This initial Copilot is educational and cannot execute trades.'}]),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const abort=useRef(null),bottom=useRef(null);
 useEffect(()=>{if(!open)return;refresh()},[open]);
 useEffect(()=>{bottom.current?.scrollIntoView({block:'end'})},[messages]);
 async function refresh(){try{const [a,b]=await Promise.all([api('models'),api('config')]);const data=await a.json();setConfig(await b.json());const list=data.models||[];setModels(list);setModel(old=>list.includes(old)?old:list.find(x=>x.includes('e4b'))||list[0]||'');setError('')}catch(e){setError(e.message)}}
 async function send(value=draft){
  const content=String(value).trim();if(!content||busy||!model)return;
  const history=[...messages.filter(m=>m.content&&m.role!=='system').slice(-19),{role:'user',content}];
  setDraft('');setBusy(true);setError('');setMessages(old=>[...old,{role:'user',content},{role:'assistant',content:''}]);
  const controller=new AbortController();abort.current=controller;
  let output='';
  try{
   const response=await api('chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,messages:history}),signal:controller.signal});
   const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
   while(true){const {value:chunk,done}=await reader.read();if(done)break;buffer+=decoder.decode(chunk,{stream:true});let newline;
    while((newline=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,newline);buffer=buffer.slice(newline+1);if(!line.trim())continue;let event;try{event=JSON.parse(line)}catch{continue}
     if(event.type==='error')throw Error(event.message||'AI inference failed');
     if(event.type==='delta'){output+=event.text||'';setMessages(old=>old.map((m,i)=>i===old.length-1?{...m,content:output}:m))}
    }
   }
  }catch(e){if(e.name!=='AbortError')setError(e.message)}finally{setBusy(false);abort.current=null}
 }
 return <>
  <button className="axiom-copilot-launch" onClick={()=>setOpen(x=>!x)} aria-expanded={open}>{open?'Close AI':'✦ AI Copilot'}</button>
  {open&&<aside className="axiom-copilot" aria-label="Axiom AI Copilot">
   <header><strong>✦ Axiom AI</strong><small>Paper Trading · Educational</small><button onClick={()=>setSettings(x=>!x)}>⚙ Settings</button><button onClick={()=>{abort.current?.abort();setOpen(false)}}>✕</button></header>
   {settings?<section className="axiom-copilot-settings"><h3>AI Adapter Settings</h3><p>Connection secrets and URL are configured on the Axiom server, not in the browser.</p><label>Provider: Ollama</label><label>AI Engine: {config?.engineUrl||'Disconnected'}</label><label htmlFor="axiom-model">Selected Model</label><select id="axiom-model" value={model} onChange={e=>setModel(e.target.value)}>{models.length?models.map(x=><option key={x}>{x}</option>):<option value="">No models discovered</option>}</select><button onClick={refresh}>Test connection / Refresh models</button><p>Model training, SQL Agent and Action Cards will be added in later phases.</p></section>
   :<><section className="axiom-copilot-messages">{messages.map((m,i)=><article key={i} className={'axiom-copilot-message '+m.role}><strong>{m.role==='user'?'You':'Axiom AI'}</strong><TextView text={m.content||'Thinking…'}/></article>)}{messages.length===1&&<div className="axiom-copilot-starters">{starter.map(p=><button key={p} onClick={()=>send(p)} disabled={!model||busy}>{p}</button>)}</div>}<div ref={bottom}/></section><footer>{error&&<p role="alert">{error}</p>}<div><textarea aria-label="Chat message" value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}}} placeholder={model?'Ask Axiom…':'Connect your Ollama server first'} rows={2}/><button onClick={()=>send()} disabled={!model||busy||!draft.trim()}>{busy?'Thinking…':'Send'}</button></div><small>{model||'No model'} · AI output may be incorrect. No execution privileges.</small></footer></>}
  </aside>}
 </>;
}
