import {calculate,day} from '../../src/utils/engine.js';
export function fail(message,status=400){throw Object.assign(new Error(message),{status});}
export function str(v,label,min=0,max=100){if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)fail('Check '+label+'.');return v.trim()}
export function num(v,label,min,max){if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('Check '+label+'.');return v}
export function choice(v,opts){if(!opts.includes(v))fail('Invalid selection.');return v}
export function phone(p){
 if(!p)fail('Phone details required.');
 const opt=(v,label,max)=>v==null?null:num(v,label,0,max);
 const result={brand:str(p.brand,'phone brand',1),model:str(p.model,'phone model',1),batteryCapacityMah:num(p.batteryCapacityMah,'capacity',1,100000),batteryVoltage:num(p.batteryVoltage,'voltage',1,12),chargerWatt:num(p.chargerWatt,'charger rating',.1,1000),fullChargeMinutes:num(p.fullChargeMinutes,'charge time',1,2880),chargingEfficiency:num(p.chargingEfficiency,'efficiency',.01,1),batteryDrainPerHourPercent:opt(p.batteryDrainPerHourPercent,'normal drain',100),poweredOffDrainPercent:opt(p.poweredOffDrainPercent,'powered-off drain',100),measuredAverageW:p.measuredAverageW==null?null:num(p.measuredAverageW,'measured charging power',.01,p.chargerWatt)};
 return result;
}
export function settings(s){return {clubName:str(s.clubName,'club name',1,64),activityName:'Mobile Fasting',currency:'INR',timezone:'Asia/Kolkata',electricityRate:num(s.electricityRate,'electricity rate',0,10000),defaultChargingEfficiency:num(s.defaultChargingEfficiency,'default efficiency',.01,1),defaultBatteryDrainPerHourPercent:num(s.defaultBatteryDrainPerHourPercent,'default drain',0,100),calculationMode:choice(s.calculationMode,['estimated','theoretical']),defaultTheme:choice(s.defaultTheme,['dark','light'])}}
export function instant(v){if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)fail('Invalid timestamp.');return v}
export function session(input,student,config,list,old){
 const startTime=instant(input.startTime),endTime=instant(input.endTime);
 if(endTime<=startTime||Date.parse(endTime)>Date.now())fail('End must follow start and be in the past.');
 if(list.some(x=>x.id!==old?.id&&x.studentId===student.id&&Date.parse(x.startTime)<Date.parse(endTime)&&Date.parse(x.endTime)>Date.parse(startTime)))fail('This session overlaps another session for this student.',409);
 const snapshot=old?.phoneSnapshot??student.phone;
 const rate=old?{electricityRate:old.electricityRate,defaultBatteryDrainPerHourPercent:old.defaultBatteryDrainPerHourPercent}:config;
 return {studentId:student.id,date:day(startTime),startTime,endTime,phoneSnapshot:snapshot,notes:str(input.notes??'','notes',0,1000),...calculate(snapshot,rate,(Date.parse(endTime)-Date.parse(startTime))/60000,choice(input.calculationMode,['estimated','theoretical']))};
}
