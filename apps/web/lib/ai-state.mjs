import {randomBytes} from 'node:crypto';
import {query,ensureAccount} from '@axiom/db';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const validId=id=>UUID.test(String(id));
const bad=message=>Object.assign(Error(message),{status:400});
export function validEngineUrl(raw){
 const u=new URL(raw),a=u.hostname.split('.').map(Number);
 const priv=a.length===4&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=255)&&
 (a[0]===10||a[0]===127||a[0]===192&&a[1]===168||a[0]===172&&a[1]>=16&&a[1]<=31);
 if(u.protocol!=='http:'||(!priv&&u.hostname!=='localhost')||u.username||u.password||u.search||u.hash||u.pathname!=='/')
 throw bad('AI server URL must be a private LAN HTTP endpoint');
 return u.origin;
}
export async function readSettings(){
 await ensureAccount();
 await query('INSERT INTO ai_settings(account_id) VALUES(1) ON CONFLICT DO NOTHING');
 const {rows}=await query('SELECT * FROM ai_settings WHERE account_id=1');
 const r=rows[0];
 return {engineUrl:r.engine_url||process.env.AI_ENGINE_URL||'',fastModel:r.fast_model,deepModel:r.deep_model,
 teachingLevel:r.teaching_level,knowledgeEnabled:r.knowledge_enabled,analyticsEnabled:r.analytics_enabled,
 updatedAt:r.updated_at,tokenConfigured:(process.env.AI_SHARED_TOKEN||'').length>=24};
}
export async function updateSettings(body){
 const old=await readSettings();
 const engineUrl=body.engineUrl===undefined?old.engineUrl:String(body.engineUrl).trim();
 if(engineUrl)validEngineUrl(engineUrl);
 const model=m=>typeof m==='string'&&/^[A-Za-z0-9_./:-]{1,128}$/.test(m);
 const fast=body.fastModel===undefined?old.fastModel:body.fastModel;
 const deep=body.deepModel===undefined?old.deepModel:body.deepModel;
 if(!model(fast)||!model(deep))throw bad('Invalid model');
 const level=body.teachingLevel===undefined?old.teachingLevel:body.teachingLevel;
 if(!['beginner','intermediate','advanced'].includes(level))throw bad('Invalid teaching level');
 const knowledge=body.knowledgeEnabled===undefined?old.knowledgeEnabled:body.knowledgeEnabled;
 const analytics=body.analyticsEnabled===undefined?old.analyticsEnabled:body.analyticsEnabled;
 if(typeof knowledge!=='boolean'||typeof analytics!=='boolean')throw bad('Invalid capability settings');
 await query('UPDATE ai_settings SET engine_url=$1,fast_model=$2,deep_model=$3,teaching_level=$4,knowledge_enabled=$5,analytics_enabled=$6,updated_at=now() WHERE account_id=1',
 [engineUrl,fast,deep,level,knowledge,analytics]);
 return readSettings();
}
export async function createConversation(title='New conversation'){
 await ensureAccount();
 const name=String(title).trim().slice(0,100)||'New conversation';
 const r=await query('INSERT INTO ai_conversations(account_id,title) VALUES(1,$1) RETURNING id,title,created_at',[name]);
 return r.rows[0];
}
export async function listConversations(){
 const {rows}=await query('SELECT id,title,updated_at FROM ai_conversations WHERE account_id=1 ORDER BY updated_at DESC LIMIT 60');
 return rows;
}
export async function conversationMessages(id){
 if(!validId(id))throw bad('Invalid conversation ID');
 const {rows}=await query('SELECT id FROM ai_conversations WHERE id=$1 AND account_id=1',[id]);
 if(!rows.length)throw Object.assign(Error('Conversation not found'),{status:404});
 const messages=await query('SELECT id,role,content,source_refs,render_payload,model,created_at FROM (SELECT * FROM ai_messages WHERE conversation_id=$1 ORDER BY id DESC LIMIT 60) s ORDER BY id ASC',[id]);
 return messages.rows;
}
export async function addMessage(id,role,content,model='',sources=[],renderPayload=null){
 if(!validId(id)||!['user','assistant'].includes(role)||typeof content!=='string'||!content.trim()||content.length>16000)
 throw bad('Invalid chat message');
 const r=await query('INSERT INTO ai_messages(conversation_id,role,content,model,source_refs,render_payload) SELECT id,$2,$3,$4,$5::jsonb,$6::jsonb FROM ai_conversations WHERE id=$1 AND account_id=1 RETURNING id',
 [id,role,content,model,JSON.stringify(sources),JSON.stringify(renderPayload)]);
 if(!r.rowCount)throw Object.assign(Error('Conversation not found'),{status:404});
 await query('UPDATE ai_conversations SET updated_at=now(),title=CASE WHEN title=$2 THEN left($3,80) ELSE title END WHERE id=$1 AND account_id=1',[id,'New conversation',content]);
 return r.rows[0].id;
}
export async function removeConversation(id){
 if(!validId(id))throw bad('Invalid conversation ID');
 const r=await query('DELETE FROM ai_conversations WHERE id=$1 AND account_id=1',[id]);
 return {deleted:r.rowCount===1};
}
export const newOrderKey=()=>randomBytes(24).toString('hex');
