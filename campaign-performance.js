/* Performance observations are separate from activation inventory.
 * Only explicitly matching dimensions and periods may be shown as scoped performance.
 * Rates/benchmarks use numeric values in the SAME declared unit; no cross-channel averaging. */
(function(root){
'use strict';
const dims=['campaign','useCase','audience','geo'];
const fields=['paid_media','nurture','webinar'];
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)?s:'';
function validate(r){return r&&typeof r.id==='string'&&fields.includes(r.activityType)&&dims.every(k=>typeof r[k]==='string'&&r[k])&&day(r.periodStart)&&day(r.periodEnd)&&r.periodStart<=r.periodEnd&&typeof r.metric==='string'&&typeof r.unit==='string'&&Number.isFinite(r.actual)&&typeof r.label==='string'}
function match(r,scope){if(!validate(r))return false;return dims.every(k=>r[k]===scope[k])&&r.periodStart===scope.periodStart&&r.periodEnd===scope.periodEnd}
function compare(r){const b=r.benchmark;if(!b||!Number.isFinite(b.value)||b.unit!==r.unit||!['higher','lower'].includes(b.direction)||typeof b.label!=='string'||!b.label||typeof b.source!=='string'||!b.source)return null;const delta=r.actual-b.value;return {value:b.value,label:b.label,source:b.source,direction:b.direction,delta,status:delta===0?'At benchmark':(b.direction==='higher'?delta>0:delta<0)?'Above benchmark performance':'Below benchmark performance'}}
function select(feed,scope){const rows=Array.isArray(feed?.observations)?feed.observations:[];const counts=new Map();for(const r of rows)if(validate(r))counts.set(r.id,(counts.get(r.id)||0)+1);return rows.filter(r=>match(r,scope)&&counts.get(r.id)===1).map(r=>({...r,comparison:compare(r)}))}
function format(value,unit){if(!Number.isFinite(value))return '—';if(unit==='percent')return value.toLocaleString('en-US',{maximumFractionDigits:2})+'%';if(unit==='USD')return value.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});return value.toLocaleString('en-US',{maximumFractionDigits:2})+(unit==='count'?'':' '+unit)}
root.CampaignPerformance={select,compare,format,validate};
})(typeof globalThis!=='undefined'?globalThis:this);
