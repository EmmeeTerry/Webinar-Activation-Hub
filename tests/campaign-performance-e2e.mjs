import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import vm from 'node:vm';
const ctx={URL};vm.createContext(ctx);for(const f of ['campaign-search.js','campaign-touchpoints.js','campaign-visual-story.js','campaign-performance.js'])vm.runInContext(await readFile(f,'utf8'),ctx);
const TP=ctx.CampaignTouchpoints,CS=ctx.CampaignSearch;
assert.equal(TP.relation({id:'a',url:'https://example.org/w?commid=1'},{id:'b',url:'https://example.org/w?commid=2'},CS.canonical),'');
assert.equal(TP.relation({id:'a',url:'https://example.org/a'},{id:'b',destinations:['https://example.org/a?utm_source=x']},CS.canonical),'Email CTA matches destination');
const names=['content.json','webinars.json','news-images-manifest.json','pam-uploaded-emails.json','campaign-strategy.json','pam-email-repository.json','sales-partner-email-catalog.json','paid-media.json','campaign-sequence-references.json','campaign-sequence-image-manifest.json','campaign-benchmarks.json'];
const fixtures=Object.fromEntries(await Promise.all(names.map(async n=>[n,await readFile(n,'utf8')])));
const ref=JSON.parse(fixtures['campaign-sequence-references.json']);const cache=JSON.parse(fixtures['campaign-sequence-image-manifest.json']);assert(Object.keys(cache.images).length>0,'actual public artwork cached');
assert.equal(ref.tracks.length,15);assert.equal(ref.tracks.flatMap(t=>t.steps).length,73);
assert(ref.tracks.every(t=>t.steps.every((e,i)=>e.position===i+1&&e.subject&&e.preview&&e.banner)));
let media=null;try{const r=await fetch('https://hitachi-vantara.github.io/paid-media-hub/data.json',{signal:AbortSignal.timeout(15000)});if(r.ok)media=await r.text()}catch{}
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const pptx=await readFile('node_modules/pptxgenjs/dist/pptxgen.bundle.js','utf8');
await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'application/javascript',body:pptx}));await page.route('https://unpkg.com/**',r=>r.fulfill({contentType:'application/javascript',body:pptx}));
await page.route('https://emmeeterry.github.io/Webinar-Activation-Hub/**',async r=>{const p=new URL(r.request().url()).pathname.split('/').pop();if(/^[a-f0-9]{20}\.jpg$/.test(p))return r.fulfill({contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'},body:await readFile('campaign-sequence-images/'+p)});return fixtures[p]?r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:fixtures[p]}):r.abort()});
const summaryFixture={updated:'2026-12-08',segments:{global:{label:'Global Paid Media',sets:[{label:'LinkedIn',period:'Synthetic original period',metrics:{impressions:123456,clicks:1000,ctr:.0081}},{label:'Programmatic Display',period:'Synthetic original period',metrics:{impressions:234567,ctr:.0016}},{label:'DMR · Content Syndication',period:'Synthetic original period',metrics:{leadsDelivered:123}},{label:'DMR · Webinar Syndication',period:'Synthetic original period',metrics:{registrations:99,views:80}}]}}};
await page.route('https://hitachi-vantara.github.io/paid-media-hub/**',r=>r.request().url().endsWith('/metrics.json')?r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(summaryFixture)}):r.request().url().endsWith('/data.json')&&media?r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:media}):r.abort());
await page.route('https://emmeeterry.github.io/Global-Campaigns-Resource-Hub/**',r=>r.abort());
// Verify actual public artwork URLs and use the real downloaded bytes for representative screenshots.
const images=new Map();
const samples=ref.tracks.filter(t=>t.uc==='crmr').flatMap(t=>t.steps.slice(0,2)).map(e=>e.banner);
await Promise.all([...new Set(samples)].map(async u=>{try{const r=await fetch(u,{signal:AbortSignal.timeout(12000),headers:{Origin:'https://emmeeterry.github.io'}});if(r.ok&&/^image\//.test(r.headers.get('content-type')||''))images.set(u,{contentType:r.headers.get('content-type'),body:Buffer.from(await r.arrayBuffer()),cors:r.headers.get('access-control-allow-origin')||''})}catch{}}));
console.log('Actual public banner sample responses: '+images.size+'/'+new Set(samples).size+'; CORS headers: '+[...new Set([...images.values()].map(x=>x.cors||'(none)'))].join(', '));
await page.route('https://go.hitachivantara.com/**',r=>{const i=images.get(r.request().url());return i?r.fulfill({contentType:i.contentType,body:i.body,headers:{'access-control-allow-origin':'*'}}):r.abort()});await page.route('https://www.hitachivantara.com/**',r=>r.abort());
const base='http://127.0.0.1:8765/living-playbook.html';
const wait=()=>page.waitForFunction(()=>window.__playbook?.touchpoints?.model?.tracks?.length>0,{timeout:30000});
const fixture={schemaVersion:1,observations:[]};
const dims={campaign:'dmr',useCase:'crmr',audience:'all',geo:'all',periodStart:'2026-10-01',periodEnd:'2026-12-31'};
for(const [id,activityType,label,metric,unit,actual,benchmark] of [
 ['fixture-ctr','paid_media','Test LinkedIn flight','CTR','percent',0.82,{value:0.55,unit:'percent',direction:'higher',label:'Test CTR',source:'Synthetic test only'}],
 ['fixture-cpc','paid_media','Test LinkedIn flight','CPC','USD',5.2,{value:6.5,unit:'USD',direction:'lower',label:'Test CPC',source:'Synthetic test only'}],
 ['fixture-nurture','nurture','Test nurture program','Delivered','count',1000,null],
 ['fixture-webinar','webinar','Test webinar','Registrations','count',100,null],
 ['fixture-other','paid_media','Unrelated campaign total','CTR','percent',1.5,null]
])fixture.observations.push({...dims,id,activityType,label,metric,unit,actual,benchmark,...(id==='fixture-other'?{useCase:'all'}:{})});
fixtures['campaign-performance.json']=JSON.stringify(fixture);
const P=ctx.CampaignPerformance;const benchmarks=JSON.parse(await readFile('campaign-benchmarks.json','utf8'));fixtures['campaign-benchmarks.json']=JSON.stringify(benchmarks);const vr={channel:'linkedin',tactic:'video_awareness',geo:'AMER',metricKey:'ctr',unit:'percent',actual:.2};assert.equal(P.compare({...vr,benchmark:P.reference(benchmarks,vr)}).status,'Within benchmark range');assert.equal(P.reference(benchmarks,{...vr,geo:'all'}),null);assert.equal(P.reference(benchmarks,{...vr,tactic:'document_lead_gen'}),null);assert.equal(P.reference(benchmarks,{...vr,geo:'India',tactic:'document_lead_gen',metricKey:'cpl',unit:'USD'}).value,57);assert.equal(P.reference(benchmarks,{...vr,geo:'India',tactic:'document_lead_gen',metricKey:'completion_rate',unit:'percent'}).value,9);assert.equal(P.reference(benchmarks,{channel:'content_syndication',tactic:'single_touch',geo:'AMER',metricKey:'leads_delivered',unit:'count/month'},'commitment').value,150);const bm=JSON.parse(fixtures['campaign-benchmarks.json']);assert.equal(bm.references.length,37);const video={channel:'linkedin',tactic:'video_awareness',geo:'AMER',metricKey:'ctr',unit:'percent',actual:.2};assert.equal(P.compare({...video,benchmark:P.reference(bm,video)}).status,'Within benchmark range');assert.equal(P.reference(bm,video,'target').value,.13);assert.equal(P.reference(bm,{...video,geo:'all'}),null);assert.equal(P.reference(bm,{...video,tactic:'document_lead_gen',geo:'India',metricKey:'completion_rate'}).value,9);assert.equal(P.reference(bm,{...video,unit:'count'}),null);assert.equal(P.select(fixture,dims).length,4);for(const activityType of ['pipeline','email']){const row={...fixture.observations[0],id:'test-'+activityType,activityType,benchmark:null};assert.equal(P.select({observations:[row]},dims).length,1);assert.equal(P.select({observations:[row]},{...dims,useCase:'all'}).length,0)}assert.equal(P.compare(fixture.observations[1]).status,'Above benchmark performance');assert.equal(P.select(fixture,{...dims,geo:'AMER'}).length,0);assert.equal(P.select({observations:[fixture.observations[0],fixture.observations[0]]},dims).length,0);
try{
 await page.goto(base+'?campaign=dmr&usecase=crmr&tab=journey&fy=FY26&q=3',{waitUntil:'domcontentloaded'});await wait();
 assert.equal(await page.locator('#csQuick,#tpPeriod,#tpSpecific').count(),0);
 assert.equal(await page.locator('.tabs [data-tab="story"]').innerText(),'Campaign Overview');
 assert.equal(await page.locator('.tabs [data-tab="search"]').innerText(),'Find activities & resources');
 assert(!/Bynder/.test(await page.locator('#journey').innerText()));
 await page.locator('[data-tp-mode="architecture"]').click();assert(!/Bynder/.test(await page.locator('#journey').innerText()));
 await page.locator('.tabs [data-tab="paid"]').click();assert(await page.locator('.benchmark-table').count()>=4);assert.equal(await page.locator('.benchmark-table').count(),4);assert(await page.locator('.benchmark-table').getByText(/\$2,135(?:\.00)?/).count());assert.equal(await page.locator('.performance-grid tbody tr').count(),4);assert.equal(await page.locator('.reported-media-card').count(),4);assert((await page.locator('.reported-media-card').nth(1).innerText()).includes('0.16%'));assert((await page.locator('.reported-media-card').nth(1).innerText()).includes('0.05%'));assert((await page.locator('.reported-media-card').nth(2).innerText()).includes('Monthly delivery targets (not flight totals)'));assert.equal(await page.locator('.performance-grid section').count(),3);assert.equal(await page.locator('details').filter({hasText:'All paid media benchmarks & targets'}).getAttribute('open'),null);
 assert.equal(await page.locator('.performance-grid').getByText('Above benchmark performance',{exact:false}).count(),2);
 assert.equal(await page.locator('.performance-grid').getByText('Unrelated campaign total',{exact:false}).count(),0);
 await page.locator('#fGeo').selectOption('AMER');assert.equal(await page.locator('.performance-grid tbody tr').count(),0);assert.equal(await page.locator('.reported-media-card').count(),4);
 await page.locator('#fGeo').selectOption('all');
 await page.locator('.tabs [data-tab="slides"]').click();await page.locator('[data-tp-slide="benchmarks"]').check();const bs=await page.evaluate(()=>window.__playbook.touchpoints.slides.filter(s=>s.layout==='benchmark'));assert(bs.length>=4);const specs=await page.evaluate(()=>window.__playbook.touchpoints.slides.filter(s=>s.layout==='performance'));assert.equal(specs.length,3);
 const deck=await page.evaluate(async()=>{const p=await window.__playbook.buildDeck();return p._slides.map(s=>JSON.stringify(s._slideObjects||[])).join(' ')});assert(deck.includes('Test LinkedIn flight'));assert(deck.includes('Synthetic original period'));assert(deck.includes('0.16%'));assert(deck.includes('Account-based CTR reference'));assert(deck.includes('not attributed to the selected use case'));assert(deck.includes('benchmarks & targets'));assert(deck.includes('2,135'));assert(deck.includes('Above benchmark performance'));assert(!deck.includes('Unrelated campaign total'));
 await page.locator('#csQuery').fill('Gartner');await page.locator('#csQuery').press('Enter');assert(await page.locator('#search .cs-results-head h3').innerText().then(s=>s.includes('Results for')));
 await page.evaluate(()=>window.__playbook.set({camp:'all',uc:'all',aud:'all',geo:'all',tab:'slides'}));const portfolio=await page.evaluate(()=>window.__playbook.view.deckSpecs||window.__playbook.touchpoints.slides);assert.equal(portfolio.filter(s=>s.layout==='reported-media').length,1,'broader results appear once, not per use case');assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS: simplified labels, controls removed, exact scoped performance, same-unit benchmark direction, cross-scope exclusion, measured-performance slides, no runtime errors. All metric values in this test are synthetic fixtures, not business results.');
}finally{await browser.close()}
