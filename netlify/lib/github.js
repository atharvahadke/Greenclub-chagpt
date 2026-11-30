import {fail,phone,settings} from './validate.js';
const files={students:'studentdata',sessions:'switchoff',settings:'settings'};
export function validateDoc(kind,doc){
 try{
 if(!doc||typeof doc!=='object'||Array.isArray(doc))throw Error();
 if(doc.receipts!=null&&(!Array.isArray(doc.receipts)||doc.receipts.some(r=>!r||typeof r.key!=='string'||typeof r.digest!=='string')))throw Error();
 if(kind==='settings'){settings(doc);return}
 const rows=doc[kind];if(!Array.isArray(rows)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error();
 for(const r of rows){if(!r||typeof r.id!=='string'||!Number.isFinite(Date.parse(r.createdAt)))throw Error();
 if(kind==='students'){if(typeof r.name!=='string'||!r.name.trim()||!Number.isFinite(Date.parse(r.updatedAt))||!/^([a-f0-9]{128})$/.test(r.passwordHash)||!/^([a-f0-9]{32})$/.test(r.salt))throw Error();phone(r.phone)}
 else {phone(r.phoneSnapshot);if(typeof r.notes!=='string'||!Number.isFinite(Date.parse(r.updatedAt))||!r.studentId||!(Date.parse(r.endTime)>Date.parse(r.startTime))||!['estimated','theoretical'].includes(r.calculationMode)||![r.batteryWh,r.fullChargeWh,r.averageChargingW,r.drain,r.off,r.durationMinutes,r.cycles,r.electricityRate,r.defaultBatteryDrainPerHourPercent,...(r.calculationMode==='estimated'?[r.energySavedWh,r.energySavedKwh,r.moneySavedINR]:[r.theoreticalWh,r.theoreticalKwh,r.theoreticalINR])].every(x=>Number.isFinite(x)&&x>=0))throw Error()}
 }
 }catch{fail('Repository data failed validation. Restore the affected JSON from a known good commit.',503)}
}
export function repository(env,fetcher=fetch){
 const {GITHUB_OWNER:o,GITHUB_REPO:r,GITHUB_BRANCH:b='main',GITHUB_TOKEN:t}=env;
 if(!o||!r||!t)fail('GitHub connection needs configuration in Netlify.',503);
 const base='https://api.github.com/repos/'+encodeURIComponent(o)+'/'+encodeURIComponent(r);
 const headers={Authorization:'Bearer '+t,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'GreenClub','Content-Type':'application/json'};
 async function call(path,options){let res;try{res=await fetcher(base+path,{headers,signal:AbortSignal.timeout(6000),...options})}catch{throw Object.assign(new Error('GitHub connection interrupted. Retry your request.'),{transient:true,status:503})}
 if(!res.ok){const limit=res.status===429||res.headers.get('x-ratelimit-remaining')==='0'||res.headers.has('retry-after');
 throw Object.assign(new Error(limit?'GitHub rate limit reached. Retry later.':'GitHub could not complete the request. Check the branch, token and repository files.'),{status:limit?429:503,transient:!limit&&([409,422].includes(res.status)||res.status>=500),delay:res.headers.get('retry-after')})}
 return res.json()}
 const path=k=>{if(!Object.hasOwn(files,k))fail('Unknown collection.');return '/contents/data/'+files[k]+'.json'};
 async function read(k){const file=await call(path(k)+'?ref='+encodeURIComponent(b));const blob=file.encoding==='base64'?file:await call('/git/blobs/'+encodeURIComponent(file.sha));let doc;try{doc=JSON.parse(Buffer.from(blob.content,'base64').toString())}catch{fail('Unreadable repository JSON. Restore a valid version.',503)}validateDoc(k,doc);return {doc,sha:file.sha}}
 async function modify(k,key,digest,message,apply){
 for(let attempt=0;attempt<4;attempt++){
 try{const {doc,sha}=await read(k);
 const prior=(doc.receipts??[]).find(r=>r.key===key);
 if(prior){if(prior.digest!==digest)fail('This retry key belongs to different input.',409);return {id:prior.id,confirmed:true,recovered:true,fileSha:sha}}
 const id=await apply(doc);(doc.receipts??=[]).push({key,digest,id});validateDoc(k,doc);
 const result=await call(path(k),{method:'PUT',body:JSON.stringify({message:message+' [skip ci]',branch:b,sha,content:Buffer.from(JSON.stringify(doc,null,2)+'\n').toString('base64')})});
 if(!result.commit?.sha)fail('Commit confirmation missing. Retry to check the record.',503);
 return {id,confirmed:true,commit:result.commit.sha,fileSha:result.content?.sha}
 }catch(e){if(!e.transient||attempt===3)throw e;await new Promise(r=>setTimeout(r,90*2**attempt+Math.random()*80))}
 }}
 return {read,modify}
}
