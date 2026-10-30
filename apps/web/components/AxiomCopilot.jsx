'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import AxiomRichContent from './AxiomRichContent.jsx';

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
 const abort=useRef(null),bottom=useRef(null),initialChatLoaded=useRef(false);
 useEffect(()=>{
  const auth=()=>fetch('/api/auth/me',{credentials:'same-origin'}).then(r=>r.json()).then(d=>setAuthorized(!!d.authenticated)).catch(()=>setAuthorized(false));
  auth();window.addEventListener('axiom:auth',auth);
  const onContext=e=>{const next=e.detail||{};setContext(next);if(next.marketId)setMarketId(next.marketId)};
  window.addEventListener('axiom:context',onContext);
  return()=>{window.removeEventListener('axiom:auth',auth);window.removeEventListener('axiom:context',onContext)};
 },[]);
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
 <button className="axiom-copilot-launch" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>{open?'Close AI':'✦ AI Copilot'}</button>
 {open&&<aside className="axiom-copilot" aria-label="Axiom AI Copilot">
  <header><strong>✦ Axiom AI</strong><small>Paper Mode</small><button onClick={()=>setTab('chat')}>Chat</button><button onClick={()=>setTab('insights')}>Tools</button><button onClick={()=>setTab('settings')}>⚙</button><button onClick={close}>✕</button></header>
  {error&&<p className="axiom-ai-error" role="alert">{error}</p>}
  {tab==='settings'&&<section className="axiom-copilot-settings">
   <h3>AI Adapter Settings</h3><label>AI Engine URL</label><input value={edit?.engineUrl||''} onChange={e=>setEdit({...edit,engineUrl:e.target.value})} placeholder="http://192.168.1.100:8765"/>
   <label>Fast model</label><select value={edit?.fastModel||''} onChange={e=>setEdit({...edit,fastModel:e.target.value})}>{[...new Set([edit?.fastModel,...models].filter(Boolean))].map(m=><option key={m}>{m}</option>)}</select>
   <label>Deep model</label><select value={edit?.deepModel||''} onChange={e=>setEdit({...edit,deepModel:e.target.value})}>{[...new Set([edit?.deepModel,...models].filter(Boolean))].map(m=><option key={m}>{m}</option>)}</select>
   <label>Teaching level</label><select value={edit?.teachingLevel||'beginner'} onChange={e=>setEdit({...edit,teachingLevel:e.target.value})}>{['beginner','intermediate','advanced'].map(x=><option key={x}>{x}</option>)}</select>
   <label><input type="checkbox" checked={edit?.knowledgeEnabled||false} onChange={e=>setEdit({...edit,knowledgeEnabled:e.target.checked})}/> Enable educational retrieval</label>
   <label><input type="checkbox" checked={edit?.analyticsEnabled||false} onChange={e=>setEdit({...edit,analyticsEnabled:e.target.checked})}/> Enable read-only analytics</label>
   <p>Authentication token remains server-side in AI_SHARED_TOKEN.</p>
   <button onClick={saveSettings}>Save Settings</button><button onClick={refresh}>Test connection / Discover models</button>
   <small>Installed: {models.join(', ')||'No models found'}</small>
  </section>}
  {tab==='insights'&&<section className="axiom-copilot-settings">
   <h3>Analytics & SQL Reports</h3><p>Reviewed SQL templates; no model-generated SQL runs on the database.</p>
   {ANALYTICS.map(([id,title])=><button disabled={busy} key={id} onClick={()=>analytics(id)}>{title}</button>)}
   <h3>Paper Trading Action Card</h3><p>Creates a preview and requires explicit approval. No AI-generated actions execute automatically.</p>
   <label>Market ID</label><input value={marketId} onChange={e=>setMarketId(e.target.value)} placeholder="Select a market in the scanner"/>
   <label>Action</label><select value={action} onChange={e=>setAction(e.target.value)}><option value="BUY">BUY</option><option value="CLOSE">CLOSE</option></select>
   <label>Side</label><select value={side} onChange={e=>setSide(e.target.value)}><option>YES</option><option>NO</option></select>
   {action==='BUY'&&<><label>Paper Stake USD</label><input type="number" value={stake} onChange={e=>setStake(e.target.value)} min="1" step=".01"/></>}
   <button disabled={busy||!marketId} onClick={prepare}>Prepare Paper Proposal</button>
   <h3>Research Models (Experimental)</h3>
   <button onClick={checkResearch}>Check Prediction Engine &amp; Monitoring</button>
   <p>LightGBM model ready: {researchStatus?.ready?'Yes — review its holdout metrics':'No trained artifact installed'}</p>
   <button disabled={busy||!marketId||!researchStatus?.ready} onClick={predictResearch}>Estimate Event Probability</button>
   <label>Chronos forecast horizon</label><input type="number" min="1" max="64" value={horizon} onChange={e=>setHorizon(e.target.value)}/>
   <button disabled={busy||!marketId} onClick={timeseriesResearch}>Forecast Contract Price (Chronos-2)</button>
   <h3>Advisory Monitoring</h3>
   {alerts.map((a,i)=><p key={i}>{a.message} · {new Date(a.created_at).toLocaleString()}</p>)}
   {!alerts.length&&<p>No monitoring alerts loaded.</p>}
  </section>}
  {tab==='chat'&&<>
   <div className="axiom-copilot-history"><select aria-label="Conversation" value={conversationId} onChange={e=>setConversationId(e.target.value)}><option value="">New conversation</option>{conversations.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select><button onClick={()=>{setConversationId('');setMessages([])}}>New</button><button onClick={deleteChat} disabled={!conversationId}>Delete</button></div>
   <section className="axiom-copilot-messages">{messages.map((item,i)=><ChatItem key={item.id||i} item={item} onDecision={decide} working={busy}/>)}
   {!messages.length&&<div className="axiom-copilot-starters">{(PROMPTS[context.tab]||PROMPTS.overview).map(p=><button key={p} onClick={()=>send(p)} disabled={busy}>{p}</button>)}</div>}
   <div ref={bottom}/></section>
   <footer><div><textarea aria-label="Chat message" rows={2} maxLength={8000} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}}} placeholder="Ask about Axiom, Polymarket or Trading concepts…"/><button onClick={()=>send()} disabled={busy||!draft.trim()}>{busy?'Working…':'Send'}</button></div><div className="axiom-ai-mode"><label>Model role: <select value={mode} onChange={e=>setMode(e.target.value)}><option value="fast">Fast · {settings?.fastModel||'Gemma'}</option><option value="deep">Deep · {settings?.deepModel||'Gemma'}</option></select></label>{busy&&<button onClick={()=>abort.current?.abort()}>Stop</button>}</div><small>AI can be wrong. No autonomous execution or guaranteed predictions.</small></footer>
  </>}
 </aside>}
 </>;
}
