'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import AxiomRichContent from './AxiomRichContent.jsx';
import {Sparkles,X,MessageCircle,LayoutGrid,Settings2,Plus,Trash2,Send,ArrowUpRight,ArrowRight,BookOpen,ShieldCheck,Database,FlaskConical,Activity,Square,RefreshCw,GripVertical,ChevronDown} from 'lucide-react';

async function call(path, options={}){
 const res=await fetch('/api/ai/'+path,{cache:'no-store',credentials:'same-origin',...options});
 if(!res.ok){let message='Request failed ('+res.status+')';try{const body=await res.json();message=body.error||message}catch{}throw Error(message)}
 return res;
}
const jsonBody=value=>({headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
const PROMPTS={
 overview:['Explain my current Paper Equity','What does Drawdown mean?','Teach me Risk Management'],
 markets:['What is Bid/Ask Spread?','Explain how a YES/NO market resolves','What is a good way to estimate Fair Probability?'],
 positions:['Explain Unrealized P&L','When does closing a Position make sense?','What is Position Sizing?'],
 risk:['Explain Axiom risk settings','What does Emergency Stop do?','What is maximum Exposure?'],
 orders:['How do Fees affect P&L?','How can I learn from my past trades?'],
 performance:['Explain realized versus unrealized P&L','What is Sharpe Ratio?']
};
const ANALYTICS=[
 ['overview','Portfolio Summary'],['pnl_by_category','P&L by Category'],['daily_pnl','Daily P&L'],
 ['open_positions','Open Positions'],['recent_orders','Recent Orders'],['risk','Risk Status']
];

function DataCard({value}){
 const rows=value?.rows||[];
 const columns=rows.length?Object.keys(rows[0]):[];
 return <div className="axiom-report">
  <strong>{value?.description||'Analytics'}</strong><p>As of {value?.asOf?new Date(value.asOf).toLocaleString():'—'} · Read-only Paper data</p>
  {rows.length?<div className="axiom-report-scroller"><table><thead><tr>{columns.map(c=><th key={c}>{c.replaceAll('_',' ')}</th>)}</tr></thead>
   <tbody>{rows.map((r,i)=><tr key={i}>{columns.map(c=><td key={c}>{typeof r[c]==='object'?JSON.stringify(r[c]):String(r[c]??'—')}</td>)}</tr>)}</tbody></table></div>:<p>No records in the selected period.</p>}
  <details><summary>View verified SQL</summary><pre>{value?.sql}</pre></details>
  <small>{value?.note}</small>
 </div>;
}
function ActionCard({item,onDecision,working}){
 const [status,setStatus]=useState(item.status||'PENDING');
 const preview=item.preview||{};
 async function decide(decision){try{const result=await onDecision(item.id,decision);setStatus(result.status||'REJECTED')}catch(e){setStatus(e.message)}}
 return <div className="axiom-action-card">
  <strong>{preview.action||'Paper'} {preview.side||''} · {preview.marketTitle||item.marketId||''}</strong>
  <p>{preview.stake?'Stake: $'+preview.stake+' · ':''}Mode: Paper only</p>
  {preview.estimatedFill&&<p>Estimated: {JSON.stringify(preview.estimatedFill)}</p>}
  <p>{preview.warning||'Live data and risk rules are checked again on approval.'}</p>
  <small>Expires: {item.expiresAt?new Date(item.expiresAt).toLocaleTimeString():'—'}</small>
  <p className="axiom-action-status">{status}</p>
  {status==='PENDING'&&<div><button disabled={working} onClick={()=>decide('APPROVE')}>Approve Paper Action</button><button disabled={working} onClick={()=>decide('REJECT')}>Reject</button></div>}
 </div>;
}
function ChatItem({item,onDecision,working}){
 return <article className={'axiom-copilot-message '+item.role}>
  <strong>{item.role==='user'?'You':'Axiom AI'}</strong>
  <AxiomRichContent text={item.content||'Thinking…'}/>
  {item.render_payload?.type==='analytics'&&<DataCard value={item.render_payload.data}/>}
  {item.render_payload?.type==='action_proposal'&&<ActionCard item={item.render_payload.proposal} onDecision={onDecision} working={working}/>}
  {item.render_payload?.type==='prediction'&&<div className="axiom-report">
   <strong>Experimental LightGBM event forecast</strong>
   <p>Estimated Fair YES: {Number.isFinite(item.render_payload.data.prediction?.fairYes)?(item.render_payload.data.prediction.fairYes*100).toFixed(1)+'%':'Unavailable'}</p>
   <p>Model: {item.render_payload.data.prediction?.modelVersion||'Unknown'}</p>
   <p>Snapshot: {String(item.render_payload.data.snapshotAt||'')}</p>
   <p>Research only — never automatically traded.</p>
   <details><summary>Inputs and evaluation</summary><pre>{JSON.stringify(item.render_payload.data,null,2)}</pre></details>
  </div>}
  {Array.isArray(item.source_refs)&&item.source_refs.length>0&&<small>Sources: {item.source_refs.join(', ')}</small>}
 </article>;
}
export default function AxiomCopilot(){
 const [authorized,setAuthorized]=useState(false),[open,setOpen]=useState(false),[tab,setTab]=useState('chat');
 const [context,setContext]=useState({tab:'overview',marketId:'',marketTitle:''});
 const [settings,setSettings]=useState(null),[edit,setEdit]=useState(null),[models,setModels]=useState([]);
 const [mode,setMode]=useState('fast'),[conversations,setConversations]=useState([]),[conversationId,setConversationId]=useState('');
 const [messages,setMessages]=useState([]),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [action,setAction]=useState('BUY'),[side,setSide]=useState('YES'),[marketId,setMarketId]=useState(''),[stake,setStake]=useState('25');
 const [researchStatus,setResearchStatus]=useState(null),[alerts,setAlerts]=useState([]),[horizon,setHorizon]=useState('8');
 const [toolSection,setToolSection]=useState('analytics');
 const [panelWidth,setPanelWidth]=useState(420);
 const abort=useRef(null),bottom=useRef(null),initialChatLoaded=useRef(false);
 useEffect(()=>{
  const auth=()=>fetch('/api/auth/me',{credentials:'same-origin'}).then(r=>r.json()).then(d=>setAuthorized(!!d.authenticated)).catch(()=>setAuthorized(false));
  auth();window.addEventListener('axiom:auth',auth);
  const onContext=e=>{const next=e.detail||{};setContext(next);if(next.marketId)setMarketId(next.marketId)};
  window.addEventListener('axiom:context',onContext);
  return()=>{window.removeEventListener('axiom:auth',auth);window.removeEventListener('axiom:context',onContext)};
 },[]);
 useEffect(()=>{
  try{
   const stored=Number(localStorage.getItem('axiom.ai.panelWidth'));
   if(Number.isFinite(stored)&&stored>=350&&stored<=600)setPanelWidth(stored);
  }catch{}
 },[]);
 useEffect(()=>{
  document.documentElement.style.setProperty('--axiom-copilot-width',panelWidth+'px');
 },[panelWidth]);
 useEffect(()=>{
  document.documentElement.classList.toggle('axiom-ai-open',authorized&&open);
  return()=>document.documentElement.classList.remove('axiom-ai-open');
 },[authorized,open]);
 useEffect(()=>{
  const toggle=()=>setOpen(current=>!current);
  const onKeyDown=e=>{if(e.key==='Escape')setOpen(false)};
  window.addEventListener('axiom:toggle-ai',toggle);
  window.addEventListener('keydown',onKeyDown);
  return()=>{
   window.removeEventListener('axiom:toggle-ai',toggle);
   window.removeEventListener('keydown',onKeyDown);
  };
 },[]);
 const changePanelWidth=(width,persist=false)=>{
  const next=Math.max(350,Math.min(600,Math.round(width)));
  setPanelWidth(next);
  if(persist){try{localStorage.setItem('axiom.ai.panelWidth',String(next))}catch{}}
 };
 function beginResize(event){
  if(window.innerWidth<1480)return;
  event.preventDefault();
  const onMove=e=>changePanelWidth(window.innerWidth-e.clientX);
  const cleanup=()=>{
   window.removeEventListener('pointermove',onMove);
   window.removeEventListener('pointerup',onUp);
   window.removeEventListener('pointercancel',cleanup);
  };
  const onUp=e=>{changePanelWidth(window.innerWidth-e.clientX,true);cleanup()};
  window.addEventListener('pointermove',onMove);
  window.addEventListener('pointerup',onUp,{once:true});
  window.addEventListener('pointercancel',cleanup,{once:true});
 }
 const refresh=useCallback(async()=>{
  const requests=await Promise.allSettled([call('config').then(r=>r.json()),call('models').then(r=>r.json()),call('conversations').then(r=>r.json())]);
  if(requests[0].status==='fulfilled'){setSettings(requests[0].value);setEdit(requests[0].value)}
  if(requests[1].status==='fulfilled')setModels(requests[1].value.models||[]);
  if(requests[2].status==='fulfilled'){
   const cs=requests[2].value.conversations||[];setConversations(cs);
   if(!initialChatLoaded.current){initialChatLoaded.current=true;if(!conversationId&&cs[0])setConversationId(cs[0].id)}
  }
  const failure=requests.find(x=>x.status==='rejected');
  setError(failure?failure.reason.message:'');
 },[conversationId]);
 useEffect(()=>{if(authorized&&open)refresh()},[authorized,open,refresh]);
 useEffect(()=>{if(authorized&&open&&conversationId&&!busy)loadChat(conversationId)},[authorized,open,conversationId,busy]);
 useEffect(()=>{if(tab==='chat')bottom.current?.scrollIntoView({block:'end'})},[messages,tab]);
 async function loadChat(id){
  try{const r=await call('conversations/'+id);setMessages((await r.json()).messages||[])}catch(e){setError(e.message)}
 }
 async function newConversation(){
  const r=await call('conversations',{method:'POST',...jsonBody({title:'New conversation'})});const c=await r.json();
  setConversations(old=>[c,...old]);setConversationId(c.id);setMessages([]);return c.id;
 }
 async function send(value=draft){
  const question=String(value).trim();if(!question||busy)return;
  if(/^(show|list|summarize|analyze|calculate|which|how much|what are my|what is my)/i.test(question)&&/(my|portfolio|p&l|orders|positions|fees|risk|exposure|categories|trades|losses)/i.test(question))return askAnalytics(question);
  setBusy(true);setError('');setDraft('');let id=conversationId;
  try{
   if(!id)id=await newConversation();
   setMessages(old=>[...old,{role:'user',content:question},{role:'assistant',content:''}]);
   const controller=new AbortController();abort.current=controller;
   const response=await call('chat',{method:'POST',...jsonBody({conversationId:id,question,model:mode,marketId:context.marketId||''}),signal:controller.signal});
   const reader=response.body.getReader(),decoder=new TextDecoder();let pending='',text='';
   while(true){
    const {value:chunk,done}=await reader.read();if(done)break;
    pending+=decoder.decode(chunk,{stream:true});
    let pos;while((pos=pending.indexOf('\n'))>=0){
     const line=pending.slice(0,pos);pending=pending.slice(pos+1);if(!line.trim())continue;
     let event;try{event=JSON.parse(line)}catch{continue}
     if(event.type==='delta'){text+=event.text||'';setMessages(old=>old.map((m,i)=>i===old.length-1?{...m,content:text}:m))}
     if(event.type==='error')throw Error(event.message);
    }
   }
   await loadChat(id);
  }catch(e){if(e.name!=='AbortError')setError(e.message)}
  finally{setBusy(false);abort.current=null;refresh()}
 }
 async function askAnalytics(question){
  setError('');setBusy(true);let id=conversationId;
  try{
   if(!id)id=await newConversation();
   const r=await call('analytics/ask',{method:'POST',...jsonBody({question,conversationId:id})});
   const data=await r.json();
   setMessages(old=>[...old,{role:'user',content:question},{role:'assistant',content:data.explanation||data.description,render_payload:{type:'analytics',data}}]);
   setTab('chat');refresh();
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function checkResearch(){
  setError('');
  try{const [a,b]=await Promise.all([call('predictions/health'),call('monitor/alerts')]);setResearchStatus(await a.json());setAlerts((await b.json()).alerts||[])}
  catch(e){setError(e.message)}
 }
 async function predictResearch(){
  setBusy(true);setError('');
  try{const r=await call('predictions/evaluate',{method:'POST',...jsonBody({marketId})});
   const data=await r.json();setMessages(old=>[...old,{role:'assistant',content:'Experimental event forecast. Not a trading signal.',render_payload:{type:'prediction',data}}]);setTab('chat')}
  catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function timeseriesResearch(){
  setBusy(true);setError('');
  try{const r=await call('forecasts/timeseries',{method:'POST',...jsonBody({marketId,horizon:Number(horizon)})});
   const data=await r.json();setMessages(old=>[...old,{role:'assistant',content:'Chronos-2 contract-price research forecast (not YES resolution probability):\n'+JSON.stringify(data,null,2)}]);setTab('chat')}
  catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function analytics(report){
  setError('');setBusy(true);
  const name=ANALYTICS.find(x=>x[0]===report)?.[1]||report;
  let id=conversationId;
  try{
   if(!id)id=await newConversation();
   const r=await call('analytics/ask',{method:'POST',...jsonBody({report,question:'Show '+name,conversationId:id})});
   const data=await r.json();
   setMessages(old=>[...old,{role:'user',content:'Show '+name},{role:'assistant',content:data.explanation||data.description,render_payload:{type:'analytics',data}}]);
   setTab('chat');refresh();
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function prepare(){
  setError('');setBusy(true);
  try{
   const r=await call('actions/prepare',{method:'POST',...jsonBody({marketId,action,side,stake:Number(stake),conversationId})});
   const proposal=await r.json();
   setMessages(old=>[...old,{role:'assistant',content:'Review this time-limited Paper Trading proposal:',render_payload:{type:'action_proposal',proposal}}]);
   setTab('chat');
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function decide(id,decision){
  const r=await call('actions/resolve',{method:'POST',...jsonBody({id,decision})});
  const result=await r.json();setError('');
  if(result.status==='EXECUTED')setMessages(old=>[...old,{role:'assistant',content:'Paper order executed through Axiom Risk Engine. Check Orders for the recorded result.'}]);
  return result;
 }
 async function saveSettings(){
  try{
   const response=await call('config',{method:'PUT',...jsonBody(edit)});
   const result=await response.json();setSettings(result);setEdit(result);setError('');
   await refresh();
  }catch(e){setError(e.message)}
 }
 async function deleteChat(){
  if(!conversationId||!window.confirm('Delete this conversation and its messages?'))return;
  try{
   await call('conversations/'+conversationId,{method:'DELETE'});setConversationId('');setMessages([]);
   const list=await call('conversations');setConversations((await list.json()).conversations||[]);
  }catch(e){setError(e.message)}
 }
 function close(){abort.current?.abort();setOpen(false)}
 if(!authorized)return null;
 return <>
  {!open&&<button className="axiom-copilot-launch" type="button" onClick={()=>setOpen(true)} aria-label="Open Axiom AI Copilot"><Sparkles size={17}/><span>Ask AI</span></button>}
  {open&&<button className="axiom-ai-scrim" type="button" aria-label="Close AI panel" onClick={close}/>}
  {open&&<aside className="axiom-copilot" aria-label="Axiom AI Copilot">
   <div className="axiom-ai-resizer" role="separator" aria-orientation="vertical" aria-label="Resize AI panel" aria-valuenow={panelWidth} aria-valuemin={350} aria-valuemax={600} tabIndex={0} onPointerDown={beginResize} onKeyDown={e=>{if(e.key==="ArrowLeft"){e.preventDefault();changePanelWidth(panelWidth+20,true)}else if(e.key==="ArrowRight"){e.preventDefault();changePanelWidth(panelWidth-20,true)}}}><GripVertical size={13}/></div>
   <header className="axiom-copilot-header">
    <div className="axiom-ai-brand-icon"><Sparkles size={18}/></div>
    <div className="axiom-ai-brand-copy"><strong>Axiom Copilot</strong><span>Learn · Analyze · Paper trade</span></div>
    <button type="button" className="axiom-ai-icon-button" aria-label="Close Copilot" title="Close panel" onClick={close}><X size={18}/></button>
   </header>
   <nav className="axiom-ai-tabs" aria-label="Copilot sections">
    <button type="button" className={tab==='chat'?'active':''} onClick={()=>setTab('chat')} aria-current={tab==='chat'?'page':undefined}><MessageCircle size={16}/> Chat</button>
    <button type="button" className={tab==='insights'?'active':''} onClick={()=>setTab('insights')} aria-current={tab==='insights'?'page':undefined}><LayoutGrid size={16}/> Tools</button>
    <button type="button" className={tab==='settings'?'active':''} onClick={()=>setTab('settings')} aria-current={tab==='settings'?'page':undefined}><Settings2 size={16}/> Settings</button>
   </nav>
   {error&&<div className="axiom-ai-error" role="alert"><span>{error}</span><button type="button" onClick={()=>setError('')} aria-label="Dismiss error"><X size={15}/></button></div>}
   {tab==='chat'&&<>
     <div className="axiom-copilot-history">
       <div className="axiom-ai-conversation-field"><span>CONVERSATION</span><select aria-label="Conversation" value={conversationId} onChange={e=>{setConversationId(e.target.value);if(!e.target.value)setMessages([])}}><option value="">New conversation</option>{conversations.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></div>
       <button className="axiom-ai-icon-button" type="button" title="New conversation" aria-label="New conversation" onClick={()=>{setConversationId('');setMessages([])}}><Plus size={18}/></button>
       <button className="axiom-ai-icon-button danger" type="button" title="Delete conversation" aria-label="Delete conversation" onClick={deleteChat} disabled={!conversationId}><Trash2 size={16}/></button>
     </div>
     <section className="axiom-copilot-messages" aria-label="Chat messages" aria-live="polite">
       {!messages.length&&<div className="axiom-ai-welcome">
         <div className="axiom-ai-welcome-mark"><Sparkles size={23}/></div>
         <div className="axiom-ai-welcome-label">YOUR TRADING COMPANION</div>
         <h2>What can I help you understand?</h2>
         <p>Learn Trading concepts, explore your Paper Trading data, or get help using Axiom.</p>
         <div className="axiom-ai-suggestion-title">SUGGESTED QUESTIONS <span>· {context.tab||'overview'}</span></div>
         <div className="axiom-copilot-starters">{(PROMPTS[context.tab]||PROMPTS.overview).map(p=><button type="button" key={p} onClick={()=>send(p)} disabled={busy}><BookOpen size={15}/><span>{p}</span><ArrowUpRight size={14}/></button>)}</div>
       </div>}
       {messages.map((item,i)=><ChatItem key={item.id||i} item={item} onDecision={decide} working={busy}/>)}
       <div ref={bottom}/>
     </section>
     <footer className="axiom-ai-composer">
       <div className="axiom-ai-compose-field">
         <textarea aria-label="Chat message" rows={2} maxLength={8000} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}}} placeholder="Ask anything about Trading or Axiom…"/>
         <button className="axiom-ai-send-button" type="button" aria-label="Send question" onClick={()=>send()} disabled={busy||!draft.trim()}><Send size={17}/></button>
       </div>
       <div className="axiom-ai-compose-meta">
         <label><span>MODEL</span><select value={mode} onChange={e=>setMode(e.target.value)} aria-label="Choose AI model"><option value="fast">Fast · {settings?.fastModel||'Gemma'}</option><option value="deep">Deep · {settings?.deepModel||'Gemma'}</option></select><ChevronDown size={13}/></label>
         {busy?<button type="button" className="axiom-ai-stop" onClick={()=>abort.current?.abort()}><Square size={11}/> Stop</button>:<span>Enter to send · Shift + Enter for new line</span>}
       </div>
       <div className="axiom-ai-disclaimer"><ShieldCheck size={12}/> Educational · Paper only · AI may make mistakes</div>
     </footer>
   </>}
   {tab==='insights'&&<section className="axiom-ai-scroll-view" aria-label="AI tools">
     <div className="axiom-ai-view-title"><span>TOOLS &amp; ACTIONS</span><h2>Your trading toolkit</h2><p>Explore your data, prepare Paper Actions, and run local research.</p></div>
     <div className="axiom-ai-tool-switcher" role="group" aria-label="Tool category">
       <button type="button" className={toolSection==='analytics'?'active':''} onClick={()=>setToolSection('analytics')}><Database size={14}/> Analytics</button>
       <button type="button" className={toolSection==='actions'?'active':''} onClick={()=>setToolSection('actions')}><ShieldCheck size={14}/> Actions</button>
       <button type="button" className={toolSection==='research'?'active':''} onClick={()=>setToolSection('research')}><FlaskConical size={14}/> Research</button>
     </div>
     {toolSection==='analytics'&&<div className="axiom-ai-tool-content">
       <div className="axiom-ai-section-heading"><h3>Quick reports</h3><span>SQL · READ ONLY</span></div>
       <p className="axiom-ai-section-desc">Generate verified reports from your Paper Trading account. Every result includes the SQL used.</p>
       <div className="axiom-ai-report-list">{ANALYTICS.map(([id,title])=><button type="button" key={id} disabled={busy} onClick={()=>analytics(id)}><span className="axiom-ai-tool-icon"><Database size={16}/></span><span>{title}<small>View verified account data</small></span><ArrowRight size={15}/></button>)}</div>
       <div className="axiom-ai-inline-note"><ShieldCheck size={15}/><span>The AI can select an approved report, but cannot run arbitrary SQL.</span></div>
     </div>}
     {toolSection==='actions'&&<div className="axiom-ai-tool-content">
       <div className="axiom-ai-section-heading"><h3>Paper trade proposal</h3><span>APPROVAL REQUIRED</span></div>
       <p className="axiom-ai-section-desc">Prepare an Order preview. Axiom rechecks live quotes and Risk Controls when you approve.</p>
       <div className="axiom-ai-form"><label className="axiom-ai-field"><span>Market ID</span><input value={marketId} onChange={e=>setMarketId(e.target.value)} placeholder="Select a market in the scanner"/></label>
        {context.marketTitle&&context.marketId===marketId&&<div className="axiom-ai-selected-market"><Activity size={14}/><span>{context.marketTitle}</span></div>}
        <div className="axiom-ai-form-row"><label className="axiom-ai-field"><span>Action</span><select value={action} onChange={e=>setAction(e.target.value)}><option value="BUY">Buy</option><option value="CLOSE">Close</option></select></label><label className="axiom-ai-field"><span>Side</span><select value={side} onChange={e=>setSide(e.target.value)}><option value="YES">YES</option><option value="NO">NO</option></select></label></div>
        {action==='BUY'&&<label className="axiom-ai-field"><span>Paper stake (USD)</span><input type="number" value={stake} onChange={e=>setStake(e.target.value)} min="1" max="10000" step=".01"/></label>}
        <button type="button" className="axiom-ai-btn axiom-ai-btn-primary axiom-ai-btn-wide" disabled={busy||!marketId} onClick={prepare}>Prepare Proposal <ArrowRight size={16}/></button>
       </div>
       <div className="axiom-ai-inline-note"><ShieldCheck size={15}/><span>No live-money execution. Every proposed trade expires and requires confirmation.</span></div>
     </div>}
     {toolSection==='research'&&<div className="axiom-ai-tool-content">
       <div className="axiom-ai-section-heading"><h3>Local research lab</h3><span>EXPERIMENTAL</span></div>
       <p className="axiom-ai-section-desc">Model outputs are research estimates. A trained predictor is required for event probabilities.</p>
       <button type="button" className="axiom-ai-btn axiom-ai-btn-secondary axiom-ai-btn-wide" onClick={checkResearch} disabled={busy}><RefreshCw size={15}/> Check models &amp; alerts</button>
       <div className="axiom-ai-research-status"><span>LightGBM model</span><strong>{researchStatus?.ready?'Artifact available':researchStatus?'Not trained yet':'Status not checked'}</strong></div>
       <div className="axiom-ai-form"><label className="axiom-ai-field"><span>Market ID</span><input value={marketId} onChange={e=>setMarketId(e.target.value)} placeholder="Numeric Polymarket market ID"/></label>
        <button type="button" className="axiom-ai-btn axiom-ai-btn-secondary axiom-ai-btn-wide" disabled={busy||!marketId||!researchStatus?.ready} onClick={predictResearch}>Estimate Event Probability <ArrowRight size={14}/></button>
        <label className="axiom-ai-field"><span>Chronos forecast horizon</span><input type="number" min="1" max="64" value={horizon} onChange={e=>setHorizon(e.target.value)}/></label>
        <button type="button" className="axiom-ai-btn axiom-ai-btn-secondary axiom-ai-btn-wide" disabled={busy||!marketId} onClick={timeseriesResearch}>Forecast Contract Price <ArrowRight size={14}/></button>
       </div>
       <div className="axiom-ai-section-heading"><h3>Recent monitoring</h3><span>ADVISORY</span></div>
       <div className="axiom-ai-alert-list">{alerts.length?alerts.map((item,i)=><div key={i}><Activity size={14}/><span>{item.message}<small>{new Date(item.created_at).toLocaleString()}</small></span></div>):<div className="axiom-ai-empty-small">No alerts loaded. Select “Check models &amp; alerts” to refresh.</div>}</div>
     </div>}
   </section>}
   {tab==='settings'&&<section className="axiom-ai-scroll-view" aria-label="AI adapter settings">
     <div className="axiom-ai-view-title"><span>CONFIGURATION</span><h2>AI adapter settings</h2><p>Choose how Axiom connects to your private LAN AI Engine and Ollama models.</p></div>
     <div className="axiom-ai-settings-group">
       <div className="axiom-ai-section-heading"><h3>Connection</h3><span>LOCAL NETWORK</span></div>
       <label className="axiom-ai-field"><span>AI Engine URL</span><input value={edit?.engineUrl||''} onChange={e=>setEdit(old=>({...old,engineUrl:e.target.value}))} placeholder="http://192.168.1.100:8765"/><small>Private LAN HTTP only. Shared token stays on the Axiom server.</small></label>
       <button type="button" className="axiom-ai-btn axiom-ai-btn-secondary" onClick={refresh} disabled={busy}><RefreshCw size={15}/> Test connection &amp; discover models</button>
       <div className="axiom-ai-connection-state"><span className={'axiom-ai-connection-dot '+(models.length?'ready':'')}/><span>{models.length?models.length+' Ollama model(s) available':'No models detected yet'}</span></div>
     </div>
     <div className="axiom-ai-settings-group">
       <div className="axiom-ai-section-heading"><h3>Models</h3><span>OLLAMA</span></div>
       <label className="axiom-ai-field"><span>Fast model</span><select value={edit?.fastModel||''} onChange={e=>setEdit(old=>({...old,fastModel:e.target.value}))}>{[...new Set([edit?.fastModel,...models].filter(Boolean))].map(m=><option key={m}>{m}</option>)}</select><small>Everyday Chat, definitions, and quick summaries</small></label>
       <label className="axiom-ai-field"><span>Deep analysis model</span><select value={edit?.deepModel||''} onChange={e=>setEdit(old=>({...old,deepModel:e.target.value}))}>{[...new Set([edit?.deepModel,...models].filter(Boolean))].map(m=><option key={m}>{m}</option>)}</select><small>Detailed explanations and research</small></label>
     </div>
     <div className="axiom-ai-settings-group">
       <div className="axiom-ai-section-heading"><h3>Assistant behavior</h3></div>
       <label className="axiom-ai-field"><span>Teaching level</span><select value={edit?.teachingLevel||'beginner'} onChange={e=>setEdit(old=>({...old,teachingLevel:e.target.value}))}>{['beginner','intermediate','advanced'].map(level=><option key={level}>{level[0].toUpperCase()+level.slice(1)}</option>)}</select></label>
       <label className="axiom-ai-toggle"><span><strong>Knowledge retrieval</strong><small>Use local educational Markdown sources</small></span><input type="checkbox" checked={edit?.knowledgeEnabled||false} onChange={e=>setEdit(old=>({...old,knowledgeEnabled:e.target.checked}))}/></label>
       <label className="axiom-ai-toggle"><span><strong>Account analytics</strong><small>Allow vetted read-only reports</small></span><input type="checkbox" checked={edit?.analyticsEnabled||false} onChange={e=>setEdit(old=>({...old,analyticsEnabled:e.target.checked}))}/></label>
     </div>
     <div className="axiom-ai-settings-footer"><button type="button" className="axiom-ai-btn axiom-ai-btn-primary axiom-ai-btn-wide" onClick={saveSettings} disabled={busy}>Save AI Settings <ArrowRight size={16}/></button><p>AI cannot directly execute orders. Paper Actions still require your approval.</p></div>
   </section>}
  </aside>}
 </>;
}
