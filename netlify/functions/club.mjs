import {randomUUID} from 'node:crypto';
import {repository} from '../lib/github.js';
import {str,fail,settings,phone,session} from '../lib/validate.js';
import {cookie,login,identity,sign,hashPassword} from '../lib/auth.js';
export const config={path:'/api/club',rateLimit:{windowSize:60,windowLimit:90,aggregateBy:['ip','domain']}};
const limits=new Map();
function throttle(ip){const now=Date.now();for(const [k,v] of limits)if(v.until<now)limits.delete(k);const entry=limits.get(ip)??{count:0,until:now+60000};limits.set(ip,entry);if(++entry.count>8)fail('Too many sign-in attempts. Try again in one minute.',429)}
const ops={register:['students','register new student'],studentUpdate:['students','update student configuration'],add:['sessions','add mobile fasting session'],edit:['sessions','update fasting record'],remove:['sessions','delete fasting record'],settings:['settings','update club settings']};
function cleanStudent({passwordHash,salt,...rest}){return rest}
function publicData(k,doc){if(k==='students')return doc.students.map(cleanStudent);if(k==='sessions')return doc.sessions;const {receipts,...s}=doc;return s}
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
export default async function handler(req,ctx={}){
 try{
 const env=process.env;if((env.SESSION_SECRET??'').length<32)fail('Set SESSION_SECRET in Netlify before signing in.',503);
 const repo=repository(env),account=identity(req,env);
 if(req.method==='GET'){if(!account)fail('Sign in to access club data.',401);
 const keys=['students','sessions','settings'];const data=await Promise.all(keys.map(async k=>publicData(k,(await repo.read(k)).doc)));return reply({account,...Object.fromEntries(keys.map((k,i)=>[k,data[i]]))})}
 if(req.method!=='POST')fail('Unsupported method.',405);
 if(req.headers.get('origin')!==new URL(req.url).origin||!req.headers.get('content-type')?.startsWith('application/json'))fail('Invalid request origin or content type.',403);
 const raw=await req.text();if(raw.length>32000)fail('Request too large.',413);
 let input;try{input=JSON.parse(raw)}catch{fail('Invalid JSON.')};const {op,key,payload:p={}}=input;
 if(op==='login'){throttle(ctx.ip??'local');return reply({ok:true},200,{'Set-Cookie':await login(p,repo,env)})}
 if(op==='logout')return reply({ok:true},200,{'Set-Cookie':cookie('',0)});
 if(!account)fail('Sign in to save changes.',401);if(!Object.hasOwn(ops,op))fail('Unknown operation.');
 const [k,msg]=ops[op];if(k!=='sessions'&&account!=='admin')fail('Administrator access required.',403);
 if(typeof key!=='string'||!/^[-a-f0-9]{36}$/i.test(key))fail('Invalid request ID.');
 const digest=sign(JSON.stringify([account,op,p]),env.SESSION_SECRET);
 const result=await repo.modify(k,key,digest,'data: '+msg,async doc=>{
 const now=new Date().toISOString(),id=randomUUID();
 function unchanged(record){if(!record)fail('Record no longer exists.',404);if(record.updatedAt!==p.version)fail('This record changed. Reopen it to review the latest version.',409)}
 if(k==='settings'){if((doc.updatedAt??null)!==(p.version??null))fail('Settings changed. Reopen Settings.',409);Object.assign(doc,settings(p),{updatedAt:now});return 'settings'}
 if(k==='students'){const old=op==='studentUpdate'?doc.students.find(s=>s.id===p.id):null;if(op==='studentUpdate')unchanged(old);
 const name=str(p.name,'student name',1,70),avatar=str(p.avatar??'','avatar initials',0,4);
 const avatarImage=str(p.avatarImage??'','profile photo',0,20000);
 if(avatarImage&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(avatarImage))fail('Invalid profile photo.');
 const details={name,avatar,avatarImage,phone:phone(p.phone),updatedAt:now};
 if(!old||p.password)Object.assign(details,await hashPassword(p.password));
 if(old)Object.assign(old,details);else doc.students.push({id:'student_'+id,createdAt:now,...details});return old?.id??'student_'+id}
 const old=op==='add'?null:doc.sessions.find(r=>r.id===p.id);if(op!=='add')unchanged(old);
 const studentId=old?.studentId??p.studentId;if(account!=='admin'&&account!==studentId)fail('You can only change your own sessions.',403);
 if(op==='remove'){doc.sessions=doc.sessions.filter(r=>r.id!==old.id);return old.id}
 const [{doc:sd},{doc:cfg}]=await Promise.all([repo.read('students'),repo.read('settings')]);
 const student=sd.students.find(s=>s.id===studentId);if(!student)fail('Select a registered student.');
 if(!old && (('phoneVersion' in p && p.phoneVersion!==student.updatedAt)||('settingsVersion' in p && p.settingsVersion!==(cfg.updatedAt??null))))fail('The phone or tariff changed. Refresh the preview before saving.',412);
 const data=session(p,student,cfg,doc.sessions,old);
 const record={id:old?.id??'session_'+id,createdAt:old?.createdAt??now,updatedAt:now,...data};
 if(old)doc.sessions[doc.sessions.indexOf(old)]=record;else doc.sessions.push(record);return record.id
 });
 const latest=await repo.read(k);return reply({...result,[k]:publicData(k,latest.doc)})
 }catch(e){return reply({error:e.status?e.message:'Unable to complete the request. Retry when connected.'},e.status??500,e.delay?{'Retry-After':e.delay}:{})}
}
