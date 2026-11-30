import {createHmac,randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {fail} from './validate.js';
const derive=promisify(scrypt);
export const sign=(message,secret)=>createHmac('sha256',secret).update(message).digest('hex');
const equal=(a,b)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
export async function hashPassword(p){if(typeof p!=='string'||p.length<12||p.length>128)fail('Use a passphrase of 12–128 characters.');const salt=randomBytes(16).toString('hex');return {salt,passwordHash:(await derive(p,salt,64)).toString('hex')}}
export function cookie(value,age){return '__Host-green='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age}
export async function login(input,repo,env){
 const {account,password}=input;if(typeof password!=='string'||password.length>128||typeof account!=='string')fail('Invalid credentials.',401);
 let ok;if(account==='admin')ok=env.ADMIN_PASSWORD?.length>=12&&equal(password,env.ADMIN_PASSWORD);
 else{const {doc}=await repo.read('students');const s=doc.students.find(x=>x.id===account);const check=(await derive(password,s?.salt??'invalid-account',64)).toString('hex');ok=s&&equal(check,s.passwordHash)}
 if(!ok)fail('Invalid account or passphrase.',401);
 const payload=Buffer.from(JSON.stringify({account,expires:Date.now()+8*3600000})).toString('base64url');
 return cookie(payload+'.'+sign(payload,env.SESSION_SECRET),28800)
}
export function identity(req,env){const token=(req.headers.get('cookie')??'').split(';').map(t=>t.trim()).find(t=>t.startsWith('__Host-green='))?.slice(13);if(!token)return null;
 try{const [p,s]=token.split('.');if(!equal(sign(p,env.SESSION_SECRET),s))return null;const a=JSON.parse(Buffer.from(p,'base64url'));return a.expires>Date.now()?a.account:null}catch{return null}}

