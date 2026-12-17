import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import vm from 'node:vm';
const ctx={URL};vm.createContext(ctx);vm.runInContext(await readFile('campaign-search.js','utf8'),ctx);
const S=ctx.CampaignSearch;
const d=S.document({title:'GigaOm Radar for Object Storage',category:'Content',campaigns:['AI Data Foundation'],audiences:['Enterprise'],channels:['Paid media'],text:'ransomware recovery'});
assert.equal(S.search([d],'ADF enterprise GigaOm').length,1);
assert.equal(S.search([d],'ransomwere').length,1);
assert.equal(S.search([d],'unrelated example').length,0);
assert.notEqual(S.canonical('https://example.org/web?commid=1&utm_source=a'),S.canonical('https://example.org/web?commid=2'));
assert.equal(S.canonical('https://www.example.org/web?commid=1&utm_source=a'),S.canonical('https://example.org/web?commid=1'));
const browser=await chromium.launch({headless:true,channel:'chrome'});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const local=async(name)=>{try{return await readFile(name,'utf8')}catch{return null}};
const files=['content.json','webinars.json','news-images-manifest.json','pam-uploaded-emails.json','campaign-strategy.json','pam-email-repository.json','sales-partner-email-catalog.json','paid-media.json'];
const fixtures=Object.fromEntries(await Promise.all(files.map(async f=>[f,await local(f)])));
const content=JSON.parse(fixtures['content.json']).items;
assert(content.length>10);
const testAsset=content.find(x=>x.url&&x.title&&x.campaign&&x.useCase&&x.status);
assert(testAsset);
await page.route('https://emmeeterry.github.io/Webinar-Activation-Hub/**',async route=>{const p=new URL(route.request().url()).pathname.split('/').pop();if(fixtures[p])return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:fixtures[p]});return route.abort()});
await page.route('https://hitachi-vantara.github.io/paid-media-hub/**',r=>r.abort()); // deliberate fallback test
await page.route('https://emmeeterry.github.io/Global-Campaigns-Resource-Hub/**',r=>r.abort());
const pptxBundle=await readFile('node_modules/pptxgenjs/dist/pptxgen.bundle.js','utf8');await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'application/javascript',body:pptxBundle}));await page.route('https://unpkg.com/**',r=>r.fulfill({contentType:'application/javascript',body:pptxBundle}));
try{
 await page.goto('http://127.0.0.1:8765/living-playbook.html',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__playbook?.search?.documents>20,{timeout:30000});
 await page.locator('#csQuery').fill('Gartner');await page.locator('#csSuggest button').first().waitFor();
 await page.locator('#csQuery').press('Enter');
 await page.locator('#search.on').waitFor();assert.equal(await page.locator('#search h2').innerText(),'Find activities & resources');assert((await page.locator('.cs-results-head').innerText()).includes('Results for'));assert((await page.locator('.cs-scope-summary').innerText()).includes('Browsing:'));
 await page.locator('#csDates').check();
 await page.locator('#csAll').check();
 assert(await page.locator('.cs-card').count()>0,'Gartner finds real source records');
 await page.locator('#csQuery').fill('');await page.locator('#csQuery').press('Enter');
 const results=await page.evaluate(()=>window.__playbook.search.results);
 assert(results.some(x=>x.category==='Paid media'),'Published fallback media indexed');
 assert(results.some(x=>x.category==='Webinars & events'),'Webinars indexed');
 assert(results.some(x=>x.category==='Campaign strategy'),'Strategy indexed');
 // Real published fallback media: the same Cyber Resilience For Dummies asset has distinct regional/vendor executions.
 await page.locator('#csQuery').fill('Cyber Resilience For Dummies');await page.locator('#csQuery').press('Enter');
 await page.locator('[data-cs-group="Paid media"]').click();
 const cyberRows=page.locator('.cs-card').filter({hasText:'Cyber Resilience For Dummies'});
 assert.equal(await cyberRows.count(),1,'one Cyber Resilience For Dummies resource, not one card per region');
 const cyberText=await cyberRows.first().innerText();assert(cyberText.includes('Global')&&!/\b(AMER|EMEA|APAC)\b/.test(cyberText),'regional-only flights excluded');
 await page.locator('#csQuery').fill('');await page.locator('#csQuery').press('Enter');
 await page.locator('.tabs [data-tab="story"]').click();assert.equal(await page.locator('.leader-metric').count(),0);assert(await page.getByText('Documented channels in selected period',{exact:true}).count());assert.equal(await page.locator('#fGeo').count(),0);assert((await page.locator('#slideEntry').innerText()).includes('Build PowerPoint'));assert.equal(await page.locator('#fActivity').inputValue(),'period');const counts=await page.evaluate(()=>({period:window.__playbook.view.rs.length,all:window.__playbook.view.allRs.length,regions:[...new Set(window.__playbook.data.recs.map(r=>r.region))]}));assert(counts.period<=counts.all);assert(counts.regions.every(x=>/^Global$/i.test(x)),'only global source records');await page.locator('#fActivity').selectOption('all');assert.equal(await page.evaluate(()=>window.__playbook.view.rs.length),counts.all);await page.locator('#fActivity').selectOption('period');assert.equal(await page.evaluate(()=>window.__playbook.view.rs.length),counts.period);
 await page.locator('.tabs [data-tab="materials"]').click();assert(await page.locator('.activate-teams').count());assert(await page.locator('[data-mat-status="ready"].on').count());assert.equal(await page.locator('#materials tr[data-material-key]').evaluateAll(rows=>new Set(rows.map(r=>r.dataset.materialKey)).size),await page.locator('#materials tr[data-material-key]').count());
 assert.equal(await page.locator('#materials tr[data-material-key]').filter({hasText:'Webinar – Title TBD'}).count(),0);
 await page.locator('[data-mat-status="planned"]').click();assert(await page.locator('[data-mat-status="planned"].on').count());
 await page.locator('[data-mat-status="ready"]').click();
 await page.locator('#csForm button[type="submit"]').click();

 await page.locator('.cs-more-filters > summary').click();const live=page.locator('[data-cs-facet="status"][value="Live"]').first();await page.locator('.cs-facets details').first().locator('summary').click();await live.check();
 assert((await page.evaluate(()=>window.__playbook.search.results)).every(x=>x.status==='Live'));
 await page.locator('.cs-facets details').first().locator('summary').click();await page.locator('[data-cs-all="status"]').check();
 const planned=page.locator('.cs-facets details').filter({hasText:'Planned Activations:'});await planned.locator('summary').click();const opts=planned.locator('[data-cs-facet="planned"]');assert(await opts.count()>1,'Multiple planned activation options');const p1=await opts.nth(0).getAttribute('value'),p2=await opts.nth(1).getAttribute('value');await opts.nth(0).check();await planned.locator('summary').click();await planned.locator('[data-cs-facet="planned"][value='+JSON.stringify(p2)+']').check();assert((await page.evaluate(()=>window.__playbook.search.results)).every(x=>x.planned?.some(v=>v===p1||v===p2)));await planned.locator('summary').click();await planned.locator('[data-cs-all="planned"]').check();
 const pick=page.locator('[data-cs-pick]').first();await pick.check();assert.equal(await page.evaluate(()=>window.__playbook.search.selected.length),1);
 await page.locator('#slideEntry').click();assert(await page.locator('#slides.on').count());assert(await page.getByText('Selected campaign examples',{exact:false}).count()>0);
 const deck=await page.evaluate(async()=>{const p=await window.__playbook.buildDeck();return {slides:p._slides.length,selected:p._slides.some(s=>s._slideObjects?.some(o=>JSON.stringify(o).includes('Selected campaign examples')))}});assert(deck.slides>1,'PowerPoint model builds');assert(deck.selected,'Selected search examples slide exists in PowerPoint model');
 await page.locator('#csForm button[type="submit"]').click();assert(await page.locator('#search.on').count());
 const link=page.url();await page.goto(link,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__playbook?.search?.selected?.length===1);assert(await page.locator('#search.on').count());
 await page.locator('#csQuery').fill('zzzzzznotfound');await page.locator('#csQuery').press('Enter');assert(await page.getByText('No activities or resources found',{exact:false}).count());
 await page.locator('#csClear').click();assert(await page.locator('#search.on').count());assert.equal(await page.evaluate(()=>window.__playbook.search.selected.length),1);assert.equal(await page.locator('#csQuery').inputValue(),'');
 await page.locator('#csQuery').fill('Gartner');await page.locator('#csQuery').press('Enter');await page.locator('#csDates').check();
 await mkdir('test-artifacts',{recursive:true});await page.screenshot({path:'test-artifacts/search-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test-artifacts/search-mobile.png',fullPage:true});
 assert.equal(errors.length,0,errors.join('\n'));
 let liveMedia=null;try{const response=await fetch('https://hitachi-vantara.github.io/paid-media-hub/data.json',{signal:AbortSignal.timeout(15000)});if(response.ok)liveMedia=await response.text();else console.log('Live media source HTTP '+response.status+'; fallback validation only')}catch(e){console.log('Live media source unavailable from CI: '+e.message)}
 if(liveMedia){const parsed=JSON.parse(liveMedia);assert(Array.isArray(parsed.rows)&&Array.isArray(parsed.columns),'Live paid media sheet schema');await page.unroute('https://hitachi-vantara.github.io/paid-media-hub/**');await page.route('https://hitachi-vantara.github.io/paid-media-hub/**',r=>r.request().url().endsWith('/data.json')?r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:liveMedia}):r.abort());await page.goto('http://127.0.0.1:8765/living-playbook.html?tab=search&searchDates=all&searchScope=all',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__playbook?.search?.documents>20);const media=await page.evaluate(()=>window.__playbook.search.results.filter(x=>x.category==='Paid media'));assert(media.length>0,'Primary global paid media indexed');assert(media.every(d=>/^global$/i.test(d.region)||['AMER','EMEA','APAC'].every(g=>d.region.includes(g))));assert(media.some(x=>!x.tags?.includes('Fallback feed')),'Primary feed rather than fallback');console.log('PASS: actual paid media primary feed indexed ('+media.length+' search records)');assert.equal(errors.length,0,errors.join('\n'))}
 console.log('PASS: source-backed search, suggestions, category discovery, status facet, scope, slide selection, URL persistence, empty results, reset, responsive screenshots; no page errors. External media deliberately blocked to exercise fallback.');
}finally{await browser.close()}
