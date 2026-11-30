export function calculate(phone, settings, minutes, mode=settings.calculationMode){
 const batteryWh=phone.batteryCapacityMah*phone.batteryVoltage/1000;
 const fullChargeWh=batteryWh/phone.chargingEfficiency;
 const averageChargingW=phone.measuredAverageW??fullChargeWh/(phone.fullChargeMinutes/60);
 const drain=phone.batteryDrainPerHourPercent??settings.defaultBatteryDrainPerHourPercent;
 const off=phone.poweredOffDrainPercent??0;
 const cycles=mode==='estimated'?minutes/60*Math.max(0,drain-off)/100:minutes/phone.fullChargeMinutes;
 const wh=cycles*fullChargeWh, kwh=wh/1000, inr=kwh*settings.electricityRate;
 return {calculationMode:mode,durationMinutes:minutes,electricityRate:settings.electricityRate,defaultBatteryDrainPerHourPercent:settings.defaultBatteryDrainPerHourPercent,batteryWh,fullChargeWh,averageChargingW,drain,off,cycles,...(mode==='estimated'?{energySavedWh:wh,energySavedKwh:kwh,moneySavedINR:inr}:{theoreticalWh:wh,theoreticalKwh:kwh,theoreticalINR:inr})};
}
export const day=t=>new Date(+new Date(t)+19800000).toISOString().slice(0,10);
export const localTime=t=>new Date(+new Date(t)+19800000).toISOString().slice(0,16);
export const fmt=n=>Number(n||0).toLocaleString('en-IN',n>0&&n<1?{maximumSignificantDigits:4}:{maximumFractionDigits:2});
export const hours=m=>fmt(m/60)+' h';
