import {defaults} from './config/defaults.js';import {api} from './services/api.js';import {synchronizer} from './hooks/sync.js';
import {esc,icon,btn,title,empty,pretty} from './components/ui.js';import {dashboard,students,analytics,leaderboard,history,records} from './pages/views.js';
import {loginForm,studentForm,sessionForm,settingsForm,sessionInput,breakdown,payload} from './pages/forms.js';import {fmt,day} from './utils/engine.js';
const nav={'Dashboard':'layout-dashboard','Mobile Fasting':'power','Students':'users','Analytics':'chart-no-axes-combined','Leaderboard':'trophy','History':'history','Settings':'settings'};
const today=day(Date.now()),filters={student:'',period:'All time',from:today,to:today};
const s={settings:{...defaults},students:[],sessions:[],account:null,loaded:false,status:'Connecting',dashboardPeriod:'Last 7 days',analytics:{...filters,period:'Last 7 days',grain:'Daily',view:'Per period'},history:{...filters,search:'',sort:'Newest'},rank:{period:'All time',metric:'Fasting hours'}};
const $=q=>document.querySelector(q),modal=$('#modal'),inside=$('#inside');
let formState=null;
let dirty=false,busy=false,afterLogin='',retryKey='',signature='',route='Dashboard',profile='',timer;
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),4200)}
function navbtn(n){return btn('nav:'+n,n,nav[n],route===n?'nav-item active':'nav-item')}
function readRoute(){const [p,id]=location.hash.slice(1).split('/');route=Object.hasOwn(nav,decodeURIComponent(p||''))?decodeURIComponent(p):'Dashboard';profile=route==='Students'?id:''}
function go(n,id=''){location.hash=encodeURIComponent(n)+(id?'/'+id:'');readRoute();render();window.scrollTo(0,0)}
function settingsPage(){const c=s.settings;return title('Club settings','Manage the club’s shared calculation and display preferences.',s.account==='admin'?btn('settings','Edit settings','settings','primary'):'')+`<section class="panel"><h2>${esc(c.clubName)}</h2><dl>${Object.entries({'Activity':c.activityName,'Electricity rate':'₹'+fmt(c.electricityRate)+'/kWh','Default charging efficiency':fmt(c.defaultChargingEfficiency*100)+'%','Assumed battery consumption':fmt(c.defaultBatteryDrainPerHourPercent)+'%/h','Default estimation':c.calculationMode==='estimated'?'Estimated actual savings':'Theoretical equivalent','Club theme':c.defaultTheme,'Timezone':c.timezone}).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section><section class="panel"><h2>Appearance & access</h2><div class="toolbar">${btn('theme','Switch theme','sun')}${btn(s.account?'logout':'login',s.account?'Sign out':'Sign in',s.account?'log-out':'log-in')}</div><p>Your theme override lasts for this visit.</p></section>`}
function fastingPage(){const sorted=[...s.sessions].sort((a,b)=>b.endTime.localeCompare(a.endTime));return title('Mobile fasting','Record completed phone-off time and preview its impact.')+`<section class="session-hero">${icon('power')}<div><h2>Log your phone-off time.</h2><p>Select your student profile, then enter the start and end time.</p>${btn('add','Log a session','plus','primary')}</div></section><section class="panel"><h2>Latest sessions</h2>${records(s,sorted.slice(0,8),true)}</section>`}
function render(){
 const brand=`<div class="brand"><i>${icon('sprout')}</i><div><b>${esc(s.settings.clubName)}</b><small>Mobile Fasting</small></div></div>`;
 $('#rail').innerHTML=brand+`<div class="rail-group">${Object.keys(nav).slice(0,4).map(navbtn).join('')}</div><div class="rail-group">${Object.keys(nav).slice(4).map(navbtn).join('')}</div><div class="rail-foot">${btn('collapse','Toggle sidebar','panel-left-close','nav-item')}${btn(s.account?'logout':'login',s.account?'Sign out':'Sign in',s.account?'log-out':'log-in','nav-item')}</div>`;
 $('#bar').innerHTML=`<div class="crumb">${icon('sprout')} <span>${esc(s.settings.clubName)}</span><i>/</i><b>${esc(route)}</b></div><div class="toolbar">${btn('sync',s.status,'git-branch','sync '+(s.status==='Connection error'?'warn':''))}${btn('theme','Switch theme',document.documentElement.dataset.theme==='light'?'moon':'sun','icon-btn')}${btn(s.account?'account':'login',s.account==='admin'?'Admin':s.account?'Student':'Sign in','users','user-btn')}</div>`;
 $('#dock').innerHTML=navbtn('Dashboard')+navbtn('Analytics')+btn('add','Add session','plus','dock-add')+navbtn('Students')+btn('menu','Menu','menu','nav-item');
 const views={'Dashboard':dashboard,'Analytics':analytics,'Students':x=>students(x,profile),'Leaderboard':leaderboard,'History':history,'Settings':settingsPage,'Mobile Fasting':fastingPage};
 $('#main').innerHTML=views[route](s)+`<footer>${icon('git-branch')}<span>${esc(s.status)}${s.last?' · Last sync '+pretty(s.last)+' IST':''}</span>${btn('sync','Refresh','refresh-cw','text-btn')}</footer>`;
 if(s.loaded && route==='Dashboard' && !matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(const el of document.querySelectorAll('.stat .number,.hero-value')){const node=el.firstChild;if(node?.nodeType!==3)continue;const final=node.data,match=final.match(/[\d,.]+/);if(!match)continue;const n=Number(match[0].replaceAll(',',''));if(!(n>0))continue;const start=performance.now();function frame(now){if(!el.isConnected)return;const t=Math.min(1,(now-start)/400);node.data=t===1?final:final.replace(match[0],fmt(n*(1-(1-t)**3)));if(t<1)requestAnimationFrame(frame)}requestAnimationFrame(frame)}
 }
}
const refresh=synchronizer(s,render);
function close(force=false){if(!force&&(busy||dirty&&!confirm('Discard this unsaved form?')))return false;modal.close();dirty=false;inside.innerHTML='';return true}
function show(html){formState={...s};inside.innerHTML=btn('close','Close','x','icon-btn close')+html;if(!modal.open)modal.showModal();dirty=false;retryKey='';signature='';updatePreview()}
function updatePreview(){const f=$('#sessionForm');if(!f)return;try{$('#preview').innerHTML=breakdown(sessionInput(f,formState).preview)}catch(e){$('#preview').textContent=e.message}}
async function mutate(form,op,p){
 const sig=JSON.stringify([op,p]);if(signature!==sig){signature=sig;retryKey=crypto.randomUUID()}
 const result=await api(op,p,retryKey);
 if(!result.confirmed)throw Error('Commit unconfirmed. Retry this submission.');
 if(result.students)s.students=result.students;if(result.sessions)s.sessions=result.sessions;if(result.settings)s.settings=result.settings;
 close(true);toast(result.recovered?'Previous commit confirmed.':'Saved to GitHub.');await refresh();
 if(op==='register')go('Students',result.id);
}
async function action(a,el){const i=a.indexOf(':'),cmd=i<0?a:a.slice(0,i),arg=i<0?'':a.slice(i+1);
 if(busy)return;if(cmd==='close'){close();return}
 if(cmd==='theme'){s.themeOverride=true;document.documentElement.dataset.theme=document.documentElement.dataset.theme==='light'?'dark':'light';render();return}
 if(cmd==='collapse'){document.body.classList.toggle('compact');return}
 if(cmd==='sync'){await refresh();if(s.status==='Connection error')toast(s.syncError);else if(!s.account)show(loginForm());return}
 if(cmd==='expand'){const panel=el.closest('.chart');show(panel.outerHTML.replace(/id="g(\d+)"/g,'id="expanded$1"').replace(/url\(#g(\d+)\)/g,'url(#expanded$1)'));inside.querySelector('[data-action="expand"]').remove();modal.classList.add('wide');return}
 if(cmd==='period'){s.dashboardPeriod=arg;render();return}
 if(cmd==='menu'){show('<h2>Club menu</h2><div class="menu-list">'+Object.keys(nav).map(navbtn).join('')+'</div>');return}
 if(cmd==='nav'||cmd==='profile'){if(modal.open&&!close())return;go(cmd==='nav'?arg:'Students',cmd==='profile'?arg:'');return}
 if(cmd==='login'){show(loginForm());return}
 if(cmd==='account'){show(`<h2>Club account</h2><p>${esc(s.account)}</p>${btn('logout','Sign out','log-out')}`);return}
 if(cmd==='logout'){await api('logout',{});close(true);await refresh();go('Dashboard');return}
 if(!s.account){afterLogin=a;show(loginForm());return}
 if(cmd==='add'){show(sessionForm(s));return}
 if(cmd==='student'){show(studentForm(s,s.students.find(u=>u.id===arg)));return}
 if(cmd==='settings'){show(settingsForm(s));return}
 const r=s.sessions.find(x=>x.id===arg);
 if(cmd==='detail'&&r){show(`<h2>Session record</h2><p>${esc(s.students.find(u=>u.id===r.studentId)?.name)} · ${pretty(r.startTime)} – ${pretty(r.endTime)} IST</p>${r.notes?`<blockquote>${esc(r.notes)}</blockquote>`:''}${breakdown(r)}${s.account==='admin'||s.account===r.studentId?`<div class="toolbar">${btn('edit:'+r.id,'Edit record','notebook-pen')}${btn('delete:'+r.id,'Delete record','x','danger')}</div>`:''}`);return}
 if(cmd==='edit'&&r){show(sessionForm(s,r));return}
 if(cmd==='delete'&&r){show(`<h2>Delete this record?</h2><p>This removes the session from the club’s totals and commits the deletion to GitHub.</p><form id="deleteForm" data-id="${esc(r.id)}" data-version="${esc(r.updatedAt)}"><p class="error" role="alert"></p><button class="danger" type="submit">Confirm deletion</button></form>`)}
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(el){e.preventDefault();action(el.dataset.action,el).catch(err=>toast(err.message))}});
document.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const f=e.target,b=f.querySelector('button[type="submit"],button.primary'),label=b.innerHTML;b.disabled=true;busy=true;b.textContent=f.id==='login'?'Signing in…':'Committing…';f.querySelector('.error').textContent='';
 try{if(f.id==='login'){await api('login',Object.fromEntries(new FormData(f)));await refresh();if(!s.account)throw Error(s.syncError||'Could not load club data. Retry sign-in.');close(true);const next=afterLogin;afterLogin='';busy=false;if(next)await action(next);else toast('Connected to your club.')}
 else if(f.id==='deleteForm')await mutate(f,'remove',{id:f.dataset.id,version:f.dataset.version});else await mutate(f,...await payload(f,formState))}
 catch(err){f.querySelector('.error').textContent=err.message+(err.status===401?' Sign in again below, then retry.':'');if(err.status===412){await refresh();if(s.account){formState={...s};updatePreview();f.querySelector('.error').textContent='The phone or tariff changed. Review the updated estimate and submit again.'}}if(err.status===401&&f.id!=='login')reauth(f)}
 finally{busy=false;b.disabled=false;b.innerHTML=label}
});
function reauth(form){if($('#reauth'))return;const d=document.createElement('dialog');d.id='reauth';d.innerHTML=loginForm().replace('id="login"','id="renew"');document.body.append(d);d.showModal();d.addEventListener('close',()=>d.remove());d.querySelector('form').onsubmit=async e=>{e.stopPropagation();e.preventDefault();const f=e.target;try{await api('login',Object.fromEntries(new FormData(f)));await refresh();if(!s.account)throw Error('Sign-in required.');d.close();form.querySelector('.error').textContent='Signed in. Retry your submission.'}catch(err){f.querySelector('.error').textContent=err.message}}}
function filterChange(el){const f=route==='Analytics'?s.analytics:route==='History'?s.history:route==='Leaderboard'?s.rank:null;if(!f||!Object.hasOwn(f,el.name))return;f[el.name]=el.value;render();if(el.name==='search'){const n=$('[name=search]');n.focus();n.setSelectionRange(n.value.length,n.value.length)}}
document.addEventListener('input',e=>{if(inside.contains(e.target)&&e.target.closest('form')){dirty=true;updatePreview()}else if(e.target.name==='search')filterChange(e.target)});
document.addEventListener('change',e=>{if($('#main').contains(e.target)&&e.target.name!=='search')filterChange(e.target)});
for(const event of ['pointerover','focusin'])document.addEventListener(event,e=>{const dot=e.target.closest('[data-tip]');if(dot){const out=dot.closest('.panel')?.querySelector('output');if(out)out.textContent=dot.dataset.tip}});
modal.addEventListener('close',()=>modal.classList.remove('wide'));
modal.addEventListener('cancel',e=>{e.preventDefault();close()});
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}});
window.addEventListener('hashchange',()=>{readRoute();render()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});readRoute();render();refresh();
