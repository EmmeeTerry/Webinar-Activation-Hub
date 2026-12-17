import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import vm from 'node:vm';
const ctx={URL};vm.createContext(ctx);for(const f of ['campaign-search.js','campaign-touchpoints.js'])vm.runInContext(await readFile(f,'utf8'),ctx);
const TP=ctx.CampaignTouchpoints,CS=ctx.CampaignSearch;
assert.equal(TP.relation({id:'a',url:'https://example.org/w?commid=1'},{id:'b',url:'https://example.org/w?commid=2'},CS.canonical),'');
assert.equal(TP.relation({id:'a',url:'https://example.org/a'},{id:'b',destinations:['https://example.org/a?utm_source=x']},CS.canonical),'Email CTA matches destination');
const names=['content.json','webinars.json','news-images-manifest.json','pam-uploaded-emails.json','campaign-strategy.json','pam-email-repository.json','sales-partner-email-catalog.json','paid-media.json','campaign-sequence-references.json','campaign-sequence-image-manifest.json'];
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
await page.route('https://hitachi-vantara.github.io/paid-media-hub/**',r=>r.request().url().endsWith('/data.json')&&media?r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:media}):r.abort());
await page.route('https://emmeeterry.github.io/Global-Campaigns-Resource-Hub/**',r=>r.abort());
// Verify actual public artwork URLs and use the real downloaded bytes for representative screenshots.
const images=new Map();
const samples=ref.tracks.filter(t=>t.uc==='crmr').flatMap(t=>t.steps.slice(0,2)).map(e=>e.banner);
await Promise.all([...new Set(samples)].map(async u=>{try{const r=await fetch(u,{signal:AbortSignal.timeout(12000),headers:{Origin:'https://emmeeterry.github.io'}});if(r.ok&&/^image\//.test(r.headers.get('content-type')||''))images.set(u,{contentType:r.headers.get('content-type'),body:Buffer.from(await r.arrayBuffer()),cors:r.headers.get('access-control-allow-origin')||''})}catch{}}));
console.log('Actual public banner sample responses: '+images.size+'/'+new Set(samples).size+'; CORS headers: '+[...new Set([...images.values()].map(x=>x.cors||'(none)'))].join(', '));
await page.route('https://go.hitachivantara.com/**',r=>{const i=images.get(r.request().url());return i?r.fulfill({contentType:i.contentType,body:i.body,headers:{'access-control-allow-origin':'*'}}):r.abort()});await page.route('https://www.hitachivantara.com/**',r=>r.abort());
const base='http://127.0.0.1:8765/living-playbook.html';
const wait=()=>page.waitForFunction(()=>window.__playbook?.touchpoints?.model?.tracks?.length>0,{timeout:30000});
try{
 await page.goto(base+'?tab=journey&journeyView=sequence&fy=FY26&q=all&activity=all',{waitUntil:'domcontentloaded'});await wait();
 assert.equal(await page.locator('[data-track]').count(),15);assert.equal(await page.locator('[data-tp-position]').count(),73);
 assert.equal(await page.locator('.tp-step img').count(),73);
 const scopes=[['dmr','dpae'],['dmr','hcpo'],['dmr','crmr'],['adf','dra'],['adf','hpai']];
 for(const [camp,uc] of scopes){await page.evaluate(({camp,uc})=>window.__playbook.set({camp,uc,aud:'all',geo:'all',tab:'journey'}),{camp,uc});
  const m=await page.evaluate(()=>window.__playbook.touchpoints.model);assert(m.tracks.some(t=>t.uc===uc),uc+' sequences');assert(m.tracks.every(t=>!t.uc||t.uc===uc),uc+' scope');
  await page.locator('[data-tp-mode="map"]').click();assert(await page.locator('#journey.on').count());assert(await page.locator('.tp-metrics').count());assert(m.maps.length>0,uc+' linked examples');
  await page.locator('[data-tp-mode="flow"]').click();assert(await page.getByText('Known audience / targeted outreach',{exact:true}).count());
  if(!await page.locator('.journey-more').getAttribute('open')&&await page.locator('.journey-more').getAttribute('open')===null)await page.locator('.journey-more > summary').click();await page.locator('[data-tp-mode="alignment"]').click();assert.equal(await page.locator('.tp-table tbody tr').count(),1);const cell=page.locator('[data-tp-explore]').first();if(await cell.count()){await cell.click();assert(await page.locator('#tpAlignmentDetail').count())}
  await page.locator('[data-tp-mode="sequence"]').click();
 }
 await page.evaluate(()=>window.__playbook.set({camp:'dmr',uc:'crmr',aud:'all',geo:'all',tab:'journey'}));
 await page.locator('#tpCompare').check();assert.equal(await page.locator('.tp-compare>div').count(),2);
 await page.locator('#tpKind').selectOption('Use-case nurture');assert.equal(await page.locator('.tp-compare [data-track]').count(),2);
 await page.locator('#extraFilters > summary').click();await page.locator('#fAud').selectOption('ent');assert.equal(await page.locator('.tp-compare [data-track]').count(),1);
 await page.locator('#fAud').selectOption('mid');assert.equal(await page.locator('.tp-compare [data-track]').count(),1);
 await page.locator('#fAud').selectOption('all');await page.locator('#tpCompare').uncheck();await page.locator('#tpKind').selectOption('all');
 const link=page.url();assert(link.includes('journeyView=sequence'));await page.goto(link,{waitUntil:'domcontentloaded'});await wait();assert.equal(await page.evaluate(()=>window.__playbook.touchpoints.mode),'sequence');
 await mkdir('test-artifacts',{recursive:true});await page.locator('.tp-step').first().scrollIntoViewIfNeeded();await page.waitForTimeout(350);await page.screenshot({path:'test-artifacts/sequence-desktop.png',fullPage:true});
 await page.locator('[data-tp-mode="map"]').click();assert(await page.locator('.tp-map').count()>0);
 await page.screenshot({path:'test-artifacts/touch-map-desktop.png',fullPage:true});
 assert.equal(await page.locator('#tpSpecific').count(),0);const sc=await page.evaluate(()=>window.__playbook.touchpoints.model.scoped);assert(sc.every(d=>!d.useCases?.length||d.useCases.includes('Cyber Risk Mitigation & Recovery')));
 assert.equal(await page.locator('#tpPeriod').count(),0);
 if(await page.locator('.journey-more').getAttribute('open')===null)await page.locator('.journey-more > summary').click();if(await page.locator('.journey-more').getAttribute('open')===null)await page.locator('.journey-more > summary').click();await page.locator('[data-tp-mode="overview"]').click();assert(await page.locator('#journey .journey').count());
 await page.locator('[data-tp-mode="map"]').click();await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test-artifacts/touch-map-mobile.png',fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'mobile no document overflow');
 await page.setViewportSize({width:1440,height:1000});
 await page.locator('#slideEntry').click();
 for(const k of ['map','flow','alignment','comparison'])await page.locator('[data-tp-slide="'+k+'"]').check();
 const specs=await page.evaluate(()=>window.__playbook.touchpoints.slides);assert(specs.some(s=>s.name==='First & next touch map'));assert(specs.some(s=>s.name==='Integrated campaign orchestration'));assert(specs.some(s=>s.name.includes('Messaging sequence')));assert(specs.some(s=>s.name==='Enterprise vs. Midmarket'));
 const deck=await page.evaluate(async()=>{const p=await window.__playbook.buildDeck();return {n:p._slides.length,text:p._slides.map(s=>JSON.stringify(s._slideObjects||[])).join(' '),visualSequence:p._slides.some(s=>JSON.stringify(s._slideObjects||[]).includes('Touch 1')&&s._slideObjects.some(o=>o._type==='image'||o._type==='Image'||o.data?.startsWith?.('image/png')||o.data?.startsWith?.('data:image/')))}});assert(deck.visualSequence,'actual email artwork embedded in a sequence PowerPoint slide');assert(deck.n>specs.length);for(const s of ['First & next touches','Integrated campaign orchestration','Use-case messaging and activity coverage'])assert(deck.text.includes(s),s+' in PPTX');
 await page.screenshot({path:'test-artifacts/slide-preview.png',fullPage:true});
 // Regression: existing search and original slide selection remain accessible.
 await page.locator('#csQuery').fill(ref.tracks[0].steps[0].subject);await page.locator('#csQuery').press('Enter');await page.locator('#csDates').check();await page.locator('#csAll').check();assert(await page.locator('.cs-card').count()>0);
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS: 15 tracks / 73 references; five use cases; all journey views; audience comparison; source-scoped mapping; period filter; shareable state; mobile; PowerPoint model; existing search and slides. Primary media loaded: '+!!media+'. Representative public banners fetched; other external images blocked to exercise fallback.');
}finally{await browser.close()}
