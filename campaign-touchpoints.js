/* Derived views over existing search records and documented sequence references.
 * No customer-level journey or live routing is inferred. */
(function(root){
'use strict';
const norm=x=>String(x||'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]/g,'');
const keys=['paid','outbound','destination','retarget','nurture','sales','partner','regional'];
function motion(d){
 if(d.category==='Paid media')return /retarget|remarket/i.test(d.record?.tactic||d.text||'')?'retarget':'paid';
 if(d.category==='Emails & nurture')return /nurture/i.test(d.type||'')?'nurture':'outbound';
 if(d.category==='Sales & SDR')return 'sales';
 if(d.category==='Partner activation')return 'partner';
 if(['Content','Landing pages','Webinars & events'].includes(d.category)&&/^(content|webinar):/.test(d.id))return 'destination';
 return '';
}
function scope(d,s,camps,ucs){if(!d.campaigns?.length)return false;if(s.camp!=='all'&&!d.campaigns.includes(camps[s.camp]))return false;
 if(s.uc!=='all'&&d.useCases?.length&&!d.useCases.includes(ucs.find(u=>u.id===s.uc)?.name))return false;
 if(s.aud!=='all'&&d.audiences?.length&&!d.audiences.includes(s.aud==='ent'?'Enterprise':'Midmarket'))return false;
 if(s.geo!=='all'&&d.region&&!new RegExp('\\b('+s.geo+'|Global)\\b','i').test(d.region))return false;return true}
function inPeriod(d,range){const date=d.date instanceof Date?d.date:d.date?new Date(d.date):null,end=d.end instanceof Date?d.end:d.end?new Date(d.end):null;if(date&&!isNaN(date)){if(motion(d)==='paid'||motion(d)==='retarget')return date<=range.end&&(!end||end>=range.start);return date>=range.start&&date<=range.end}return false}
function trackScope(t,s){return (s.camp==='all'||t.camp===s.camp)&&(s.uc==='all'||!t.uc||t.uc===s.uc)&&(s.aud==='all'||!t.aud?.length||t.aud.includes(s.aud))}
function sameDest(a,b,canonical){if(!a||!b)return false;const x=canonical(a),y=canonical(b);return !!x&&x===y&&x.split('/').length>1&&x.split('/')[1]!==''}
function relation(a,b,canonical){if(a.id===b.id)return '';if(a.parent===b.id||b.parent===a.id)return 'Source-linked resource';if(a.assetKey&&b.assetKey&&a.assetKey===b.assetKey)return 'Matching asset ID';
 if(sameDest(a.url,b.url,canonical))return 'Matching customer destination';
 if(a.destinations?.some(u=>sameDest(u,b.url,canonical))||b.destinations?.some(u=>sameDest(u,a.url,canonical)))return 'Email CTA matches destination';return ''}
function distinct(ds){return [...new Map(ds.map(d=>[d.id,d])).values()]}
function build({docs,tracks,state,camps,ucs,range,canonical,periodOnly=false,specificOnly=false}){
 const scoped=docs.filter(d=>motion(d)&&scope(d,state,camps,ucs)&&(!specificOnly||state.uc==='all'||d.useCases?.includes(ucs.find(u=>u.id===state.uc)?.name)));
 const active=scoped.filter(d=>!periodOnly||inPeriod(d,range)||!d.date);
 const sorted=active.slice().sort((a,b)=>Number(inPeriod(b,range))-Number(inPeriod(a,range))||Number(!!b.img)-Number(!!a.img)||a.title.localeCompare(b.title));
 const anchors=sorted.filter(d=>motion(d)==='destination'),others=sorted.filter(d=>motion(d)!=='destination');
 const maps=anchors.map(a=>{const linked=others.map(d=>({d,reason:relation(a,d,canonical)})).filter(x=>x.reason);
 const first=linked.filter(x=>['paid','outbound'].includes(motion(x.d))),next=linked.filter(x=>['retarget','nurture','sales','partner'].includes(motion(x.d)));
 return {asset:a,first,next,score:linked.length+(inPeriod(a,range)?3:0)+(a.img?1:0),inPeriod:inPeriod(a,range)}}).sort((a,b)=>Number(!!(b.first.length&&b.next.length))-Number(!!(a.first.length&&a.next.length))||b.score-a.score||a.asset.title.localeCompare(b.asset.title));
 const covered=new Set(maps.flatMap(r=>[...r.first,...r.next].map(x=>x.d.id)));
 const groups=Object.fromEntries(keys.map(k=>[k,sorted.filter(d=>motion(d)===k)]));
 return {scoped:sorted,groups,maps:maps.filter(r=>r.first.length||r.next.length),unlinked:others.filter(d=>!covered.has(d.id)),tracks:tracks.filter(t=>trackScope(t,state)),inPeriod:sorted.filter(d=>inPeriod(d,range)).length,coverage:maps.filter(r=>r.first.length&&r.next.length).length,assetCount:anchors.length}
}
root.CampaignTouchpoints={motion,scope,inPeriod,trackScope,relation,build,distinct,norm};
})(typeof globalThis!=='undefined'?globalThis:this);
