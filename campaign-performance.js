/* Performance observations are separate from activation inventory.
 * Only explicitly matching dimensions and periods may be shown as scoped performance.
 * Rates/benchmarks use numeric values in the SAME declared unit; no cross-channel averaging. */
(function(root){
'use strict';
const dims=['campaign','useCase','audience','geo'];
const fields=['paid_media','nurture','webinar','email','pipeline'];
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)?s:'';
function validate(r){return r&&typeof r.id==='string'&&fields.includes(r.activityType)&&dims.every(k=>typeof r[k]==='string'&&r[k])&&day(r.periodStart)&&day(r.periodEnd)&&r.periodStart<=r.periodEnd&&typeof r.metric==='string'&&typeof r.unit==='string'&&Number.isFinite(r.actual)&&typeof r.label==='string'}
function match(r,scope){if(!validate(r))return false;return dims.every(k=>r[k]===scope[k])&&r.periodStart===scope.periodStart&&r.periodEnd===scope.periodEnd}
function reference(feed,r,kind='benchmark'){const rows=Array.isArray(feed?.references)?feed.references:[];const a=rows.filter(b=>b.kind===kind&&b.channel===r.channel&&b.tactic===r.tactic&&b.geo===r.geo&&b.metric===r.metricKey&&b.unit===r.unit);if(a.length!==1)return null;const b=a[0];return {...b,label:kind==='benchmark'?'Regional / tactic benchmark':kind==='commitment'?'Monthly delivery commitment':'Initial target',source:feed.source}}
function compare(r){const b=r.benchmark;if(!b||b.unit!==r.unit||!['higher','lower'].includes(b.direction)||typeof b.label!=='string'||!b.label||typeof b.source!=='string'||!b.source)return null;if(Number.isFinite(b.min)&&Number.isFinite(b.max)&&b.min<=b.max){const status=r.actual<b.min?'Below benchmark range':r.actual>b.max?'Above benchmark range':'Within benchmark range';return {...b,status,delta:null,favorable:b.direction==='higher'?r.actual>b.max:r.actual<b.min}}if(!Number.isFinite(b.value))return null;const delta=r.actual-b.value;return {...b,delta,status:delta===0?(b.strict?'Threshold not exceeded':'At benchmark'):(b.direction==='higher'?delta>0:delta<0)?'Above benchmark performance':'Below benchmark performance'}}
function select(feed,scope,benchmarks){const rows=Array.isArray(feed?.observations)?feed.observations:[];const counts=new Map();for(const r of rows)if(validate(r))counts.set(r.id,(counts.get(r.id)||0)+1);return rows.filter(r=>match(r,scope)&&counts.get(r.id)===1).map(r=>{const benchmark=r.benchmark||reference(benchmarks,r)||null;return {...r,benchmark,comparison:compare({...r,benchmark}),target:reference(benchmarks,r,'target'),commitment:reference(benchmarks,r,'commitment'),indicative:reference(benchmarks,r,'indicative')}})}
function format(value,unit){if(!Number.isFinite(value))return '—';if(unit==='percent')return value.toLocaleString('en-US',{maximumFractionDigits:2})+'%';if(unit==='USD')return value.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});return value.toLocaleString('en-US',{maximumFractionDigits:2})+(unit==='count'?'':' '+unit)}
function formatReference(b){if(!b)return 'Not available';return Number.isFinite(b.min)&&Number.isFinite(b.max)?format(b.min,b.unit)+' – '+format(b.max,b.unit):(b.strict?'>':'')+format(b.value,b.unit)}
root.CampaignPerformance={select,compare,format,validate,reference,formatReference};
})(typeof globalThis!=='undefined'?globalThis:this);
