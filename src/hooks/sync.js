import {api} from '../services/api.js';
import {defaults} from '../config/defaults.js';
export function synchronizer(s,render){
 let sequence=0;
 return async function refresh(){
 const ticket=++sequence;s.status='Syncing';render();
 try{const data=await api();if(ticket!==sequence)return;Object.assign(s,data,{loaded:true,status:'Successfully synced',last:new Date()});
 if(!s.themeOverride)document.documentElement.dataset.theme=data.settings.defaultTheme;
 }catch(e){if(ticket!==sequence)return;if(e.status===401){Object.assign(s,{account:null,loaded:false,sessions:[],students:[],settings:{...defaults},last:null,status:'Sign in to sync'})}else{s.status='Connection error';s.syncError=e.message}}
 finally{if(ticket===sequence)render()}
 }
}
