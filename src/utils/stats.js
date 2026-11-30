import {day} from './engine.js';
export const DAY=86400000, midnight=d=>Date.parse(d+'T00:00:00+05:30'),shift=(d,n)=>day(midnight(d)+n*DAY);
export function range(period,from,to){
 const today=day(Date.now());if(period==='Today')return [today,today];if(period==='Last 7 days')return [shift(today,-6),today];if(period==='This month')return [today.slice(0,7)+'-01',today];if(period==='Custom')return [from||today,to||today];return [null,null]
}
// Clip additive measures at local midnight so an overnight session contributes to both days.
export function clipped(rows,a,b){const start=a?midnight(a):-Infinity,end=b?midnight(b)+DAY:Infinity;
 return rows.flatMap(r=>{const s=Math.max(+new Date(r.startTime),start),e=Math.min(+new Date(r.endTime),end);if(s>=e)return [];const fraction=(e-s)/(Date.parse(r.endTime)-Date.parse(r.startTime));return [{...r,startTime:new Date(s).toISOString(),endTime:new Date(e).toISOString(),durationMinutes:(e-s)/60000,energySavedWh:(r.energySavedWh??0)*fraction,moneySavedINR:(r.moneySavedINR??0)*fraction,cycles:r.cycles*fraction}]})}
export const sum=(rows,k)=>rows.reduce((s,r)=>s+(r[k]??0),0);
export function series(rows,a,b,grain='Daily',metric='durationMinutes',cumulative=false){
 const end=b||day(Date.now()),start=a||(rows.length?day(Math.min(...rows.map(r=>+new Date(r.startTime)))):shift(end,-6));
 const bins=new Map();for(let d=start;d<=end;d=shift(d,1)){
 let label=d;if(grain==='Monthly')label=d.slice(0,7);if(grain==='Weekly')label=shift(d,-((new Date(d+'T00:00Z').getUTCDay()+6)%7));
 bins.set(label,(bins.get(label)||0)+sum(clipped(rows,d,d),metric)/(metric==='durationMinutes'?60:1))}
 let acc=0;return [...bins].map(([k,v])=>[k,cumulative?(acc+=v):v])
}
export function activeDays(rows){const dates=new Set();for(const r of rows){for(let d=day(r.startTime);d<=day(Date.parse(r.endTime)-1);d=shift(d,1))dates.add(d)}return dates}
export function streak(rows){const dates=activeDays(rows);let d=day(Date.now()),n=0;if(!dates.has(d))d=shift(d,-1);while(dates.has(d)){n++;d=shift(d,-1)}return n}
