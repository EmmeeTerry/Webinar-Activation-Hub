/* The executive use-case story is a derived projection, not a separate inventory.
   Editorial messaging objectives interpret the governed strategy; not live sequence rules. */
(function(root){
'use strict';
const STAGES=[
 {key:'prospect',label:'Prospecting',intent:'Establish relevance',desc:'Paid social, syndication, search, display and outbound'},
 {key:'engage',label:'Engagement',intent:'Educate',desc:'Landing pages, reports, content and webinars'},
 {key:'retarget',label:'Retargeting',intent:'Deepen engagement',desc:'Explicitly classified retargeting and remarketing'},
 {key:'nurture',label:'Nurture',intent:'Build confidence',desc:'Documented sequence touches and follow-up content'},
 {key:'convert',label:'Conversion',intent:'Drive action',desc:'Assessments, consultations, sales and SDR'}
];
const THEMES={
 dpae:['Expose the cost and complexity of fragmented infrastructure','Introduce modernization and consolidation','Reinforce economic and operational value','Validate with analyst research and customer proof','Support a platform or investment decision'],
 hcpo:['Expose hybrid cloud complexity','Introduce a consistent operating model','Reinforce workload flexibility and automation','Build confidence in operational and customer outcomes','Explore architecture and consumption options'],
 crmr:['Establish the business risk','Educate on resilience beyond prevention','Demonstrate recovery capabilities','Validate with customer proof and guarantees','Support assessment or specialist engagement'],
 dra:['Expose the data readiness challenge','Introduce trusted and governed data','Show how to activate enterprise data for AI','Demonstrate use cases and business outcomes','Explore data readiness and implementation'],
 hpai:['Expose barriers to scaling AI','Introduce AI-ready architecture','Demonstrate performance and scalability','Validate enterprise deployment capabilities','Explore technical architecture and deployment']
};
const AUD={dpae:'CIOs, CTOs, infrastructure and IT leaders',hcpo:'Cloud architects, infrastructure leaders and platform owners',crmr:'CISOs, security, risk, compliance and infrastructure leaders',dra:'CDOs, CDAOs, data engineering and analytics leaders',hpai:'CIOs, CTOs, AI platform owners and infrastructure leaders'};
function isConversion(d){return d.category==='Sales & SDR'||(/^(content|webinar):/.test(d.id)&&(/assessment|consultation|live demo|request a demo|contact us/i.test(d.title+' '+d.type)||/^BOFU$/i.test(d.funnel||'')))}
function stage(d,TP){
 const m=TP.motion(d);
 if(m==='retarget')return 'retarget';
 if(m==='paid'||m==='outbound')return 'prospect';
 if(m==='nurture')return 'nurture';
 if(isConversion(d))return 'convert';
 if(m==='destination')return 'engage';
 return '';
}
const distinct=ds=>[...new Map(ds.map(d=>[d.id,d])).values()];
function groupKey(d,TP){const m=TP.motion(d);return m==='paid'?d.type||m:m==='destination'?d.category:m==='outbound'&&d.trackId?'documented outbound':m}
function visualOrder(ds,TP,range,key,uc){
 const rank=d=>Number(d.useCases?.includes(uc.name))*12+Number(!!d.img)*9+Number(TP.inPeriod(d,range))*6+Number(!!d.trackId)*3;
 const arr=ds.slice().sort((a,b)=>rank(b)-rank(a)||((a.position||999)-(b.position||999))||a.title.localeCompare(b.title));
 const out=[],seen=new Set(),imgs=new Set();
 // Represent different types first, while keeping actual visual evidence first.
 const take=d=>{if(out.includes(d))return;out.push(d);if(d.img)imgs.add(d.img)};
 if(key==='nurture'){const tracks=[...new Set(arr.filter(d=>d.trackId).map(d=>d.trackId))];for(const t of tracks){const d=arr.find(d=>d.trackId===t);if(d)take(d)}}
 else for(const d of arr){const k=groupKey(d,TP);if(d.img&&!seen.has(k)&&!imgs.has(d.img)){seen.add(k);take(d)}}
 for(const d of arr)if(d.img&&!imgs.has(d.img))take(d);
 for(const d of arr)take(d);
 return out;
}
function build({docs,tracks,state,camps,ucs,range,TP,periodOnly=false,specificOnly=false}){
 const use=ucs.filter(u=>(state.camp==='all'||u.camp===state.camp)&&(state.uc==='all'||u.id===state.uc));
 return use.map(u=>{
 const sub={...state,camp:u.camp,uc:u.id};
 const candidates=docs.filter(d=>TP.scope(d,sub,camps,ucs)&&TP.motion(d)&&(!periodOnly||TP.inPeriod(d,range)||!d.date));
 const exact=candidates.filter(d=>d.useCases?.includes(u.name)),shared=candidates.filter(d=>!d.useCases?.length);
 const eligible=specificOnly?exact:[...exact,...shared];
 const stages=STAGES.map((s,i)=>{const a=exact.filter(d=>stage(d,TP)===s.key),b=shared.filter(d=>stage(d,TP)===s.key);
 // Only show campaign-level examples where necessary, and label their scope explicitly.
 const ds=distinct(specificOnly?a:a.length>=3?a:[...a,...b]);
 return {...s,theme:THEMES[u.id]?.[i]||s.intent,records:visualOrder(ds,TP,range,s.key,u),exact:a.length,shared:specificOnly?0:b.length}});
 return {uc:u,audience:AUD[u.id]||'',stages,tracks:tracks.filter(t=>TP.trackScope(t,sub)),global:eligible.filter(d=>/^global$/i.test(d.region||'')),regional:eligible.filter(d=>/AMER|EMEA|APAC/i.test(d.region||'')&&!/^global$/i.test(d.region||'')),partners:eligible.filter(d=>TP.motion(d)==='partner'),exact:exact.length,shared:shared.length};
 });
}
root.CampaignVisualStory={STAGES,THEMES,AUD,stage,build};
})(typeof globalThis!=='undefined'?globalThis:this);
