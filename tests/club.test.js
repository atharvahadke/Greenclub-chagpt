import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import handler from '../netlify/functions/club.mjs';
import {calculate} from '../src/utils/engine.js';
import {defaults} from '../src/config/defaults.js';
import {clipped,series} from '../src/utils/stats.js';
import {session} from '../netlify/lib/validate.js';
const phone={brand:'Test',model:'Fixture',batteryCapacityMah:5000,batteryVoltage:3.85,chargerWatt:33,fullChargeMinutes:60,chargingEfficiency:.85,batteryDrainPerHourPercent:10};
const interval={startTime:'2025-03-01T17:30:00.000Z',endTime:'2025-03-01T20:30:00.000Z',calculationMode:'estimated',notes:'Overnight'};
test('Estimated and theoretical modes preserve independent totals',()=>{
 const r=calculate(phone,defaults,180);assert.ok(Math.abs(r.energySavedWh-6.794117647)<1e-8);assert.ok(Math.abs(r.moneySavedINR-.033970588)<1e-8);
 const t=calculate(phone,defaults,180,'theoretical');assert.equal(t.cycles,3);assert.equal(t.energySavedWh,undefined);
 assert.equal(calculate({...phone,poweredOffDrainPercent:5},defaults,180).cycles,.15);
 assert.equal(calculate({...phone,measuredAverageW:16},defaults,180).averageChargingW,16);
});
test('Calendar reporting allocates overnight hours and energy at IST midnight',()=>{
 const r={...interval,...calculate(phone,defaults,180)};const bins=series([r],'2025-03-01','2025-03-02');assert.deepEqual(bins,[['2025-03-01',1],['2025-03-02',2]]);
 assert.equal(clipped([r],'2025-03-02','2025-03-02')[0].energySavedWh,r.energySavedWh*2/3);
});
test('Invalid calendar dates, reversed and future sessions fail validation',()=>{
 for(const bad of [{startTime:'2025-02-31T00:00:00.000Z'},{endTime:interval.startTime},{endTime:'2090-01-01T10:00:00.000Z'}])assert.throws(()=>session({...interval,...bad},{id:'u',phone},defaults,[]));
});
test('Function integration with a simulated GitHub Contents API',async t=>{
 const env={GITHUB_OWNER:'fixture',GITHUB_REPO:'test',GITHUB_TOKEN:randomUUID(),SESSION_SECRET:randomUUID(),ADMIN_PASSWORD:randomUUID()};for(const [k,v] of Object.entries(env))process.env[k]=v;
 const files=new Map();for(const k of ['settings','studentdata','switchoff'])files.set(k,{doc:JSON.parse(readFileSync(new URL('../data/'+k+'.json',import.meta.url))),sha:randomUUID()});
 let interrupt=false,limit=false,puts=0,conflicts=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{if(limit)return Response.json({}, {status:429,headers:{'Retry-After':'30'}});
 const file=files.get(new URL(url).pathname.split('/').at(-1).replace('.json',''));assert.ok(file);
 if(options.method!=='PUT')return Response.json({encoding:'base64',sha:file.sha,content:Buffer.from(JSON.stringify(file.doc)).toString('base64')});
 const body=JSON.parse(options.body);if(body.sha!==file.sha){conflicts++;return Response.json({},{status:409})}
 file.sha=randomUUID();file.doc=JSON.parse(Buffer.from(body.content,'base64'));puts++;if(interrupt){interrupt=false;throw Error('Lost confirmation')}
 return Response.json({commit:{sha:randomUUID()},content:{sha:file.sha}});
 });
 const url='https://club.example/api/club';
 async function post(op,payload,cookie='',key=randomUUID()){const res=await handler(new Request(url,{method:'POST',headers:{Origin:new URL(url).origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({op,payload,key})}));return {res,data:await res.json()}}
 const login=async(account,password)=>{const r=await post('login',{account,password});assert.equal(r.res.status,200);return r.res.headers.get('set-cookie').split(';')[0]};
 const admin=await login('admin',env.ADMIN_PASSWORD),password=randomUUID(),reg={name:'A',phone,password};
 const r=await post('register',reg,admin);assert.equal(r.res.status,200);assert.equal(r.data.students[0].passwordHash,undefined);assert.equal(r.data.students[0].salt,undefined);const uid=r.data.id;
 const other=(await post('register',{...reg,name:'B'},admin)).data.id;
 const member=await login(uid,password);
 await t.test('Authorizes individual writes and admin-only registration',async()=>{assert.equal((await post('add',{...interval,studentId:other},member)).res.status,403);assert.equal((await post('register',reg,member)).res.status,403);assert.equal((await post('add',{...interval,studentId:uid})).res.status,401)});
 let first,otherRecord;
 await t.test('Concurrent records for different students survive a SHA conflict',async()=>{const pair=await Promise.all([post('add',{...interval,studentId:uid},member),post('add',{...interval,studentId:other},admin)]);assert.ok(pair.every(r=>r.res.status===200));assert.equal(files.get('switchoff').doc.sessions.length,2);assert.ok(conflicts>0);[first,otherRecord]=pair.map(r=>r.data.id)});
 await t.test('Overlaps are rejected',async()=>assert.equal((await post('add',{...interval,studentId:uid},member)).res.status,409));
 await t.test('Interrupted writes, identical retries and mismatched keys',async()=>{const key=randomUUID(),data={...interval,startTime:'2025-03-02T17:30:00.000Z',endTime:'2025-03-02T18:30:00.000Z',studentId:uid};const before=puts;interrupt=true;const result=await post('add',data,member,key);assert.equal(result.data.recovered,true);assert.equal((await post('add',data,member,key)).data.id,result.data.id);assert.equal((await post('add',{...data,notes:'changed'},member,key)).res.status,409);assert.equal(puts,before+1)});
 await t.test('Historical snapshots survive edits to phone settings and tariff',async()=>{const row=files.get('studentdata').doc.students[0];assert.equal((await post('studentUpdate',{...reg,id:uid,version:row.updatedAt,phone:{...phone,batteryCapacityMah:9000}},admin)).res.status,200);
 assert.equal((await post('settings',{...defaults,electricityRate:9},admin)).res.status,200);
 const old=files.get('switchoff').doc.sessions.find(r=>r.id===first);const edit={...interval,id:first,version:old.updatedAt,notes:'Updated'};let result=await post('edit',edit,member);assert.equal(result.res.status,200);const changed=result.data.sessions.find(r=>r.id===first);assert.equal(changed.electricityRate,5);assert.equal(changed.phoneSnapshot.batteryCapacityMah,5000);assert.equal(changed.energySavedWh,old.energySavedWh);assert.equal((await post('edit',edit,member)).res.status,409)});
 await t.test('Retrying a deletion preserves unrelated data',async()=>{const old=files.get('switchoff').doc.sessions.find(r=>r.id===otherRecord),key=randomUUID(),p={id:old.id,version:old.updatedAt};
 assert.equal((await post('remove',p,admin,key)).res.status,200);assert.ok((await post('remove',p,admin,key)).data.recovered);assert.ok(files.get('switchoff').doc.sessions.some(r=>r.id===first))});
 await t.test('Malformed repository data and rate limits never overwrite records',async()=>{const file=files.get('switchoff'),before=puts,original=file.doc;file.doc={sessions:{}};assert.equal((await post('add',{...interval,studentId:uid},admin)).res.status,503);file.doc=original;limit=true;assert.equal((await post('add',{...interval,studentId:uid},admin)).res.status,429);assert.equal(puts,before)});
});
