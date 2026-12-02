import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext();
const page=await context.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(String(e.stack||e.message)));
try{
 await page.goto('http://127.0.0.1:8765/news-publisher.html',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#asset')?.options.length>1,{timeout:30000});
 await page.locator('#availabilityFilter').selectOption('all');
 const choices=await page.locator('#asset option').evaluateAll(els=>els.map(el=>({id:el.value,label:el.textContent})).filter(x=>x.id));
 assert(choices.length>=2,'Content Library must supply at least two selectable assets');
 assert.deepEqual(errors,[],'No uncaught browser errors during startup');
 const first=choices[0],second=choices[1];
 await page.locator('#asset').selectOption(first.id);
 assert(await page.locator('#batchAdd').isEnabled(),'Add button must enable when an asset is selected');
 await page.locator('#batchAdd').click();
 await page.waitForFunction(()=>document.querySelector('#selectedCount')?.textContent==='(1)',{timeout:8000});
 assert((await page.locator('#batchList').innerText()).includes(first.label.split(' · ').slice(1).join(' · ')||first.label),'Added asset must appear in selected list');
 const previewText=await page.locator('#batchPreview').innerText();
 console.log('PREVIEW DIAGNOSTIC:',JSON.stringify({length:previewText.length,preview:previewText.slice(0,500),errors}));
 assert(previewText.length>90,'Preview must generate for selected asset: '+JSON.stringify({preview:previewText.slice(0,300),errors}));
 assert(await page.locator('#batchAdd').isDisabled(),'Added asset cannot be added twice');
 assert((await page.locator('#pageTitle').inputValue()).startsWith('New Sharable Content: '),'Default announcement title must start with New Sharable Content');
 assert.equal(await page.locator('#copyRich').innerText(),'Copy for SharePoint News','SharePoint News action label must remain concise');
 assert((await page.locator('#batchPreview').innerText()).includes('Global Campaigns Promotional Resources'),'Preview must still render full brand header');
 await page.locator('#pageTitle').fill('VMware renewal article');
 await page.locator('#pageTitle').blur();
 assert.equal(await page.locator('#pageTitle').inputValue(),'New Sharable Content: VMware renewal article','Edited title must retain standard prefix');
 await page.locator('#pageTitle').fill('New Sharable Content: VMware renewal article');
 await page.locator('#pageTitle').blur();
 assert.equal(await page.locator('#pageTitle').inputValue(),'New Sharable Content: VMware renewal article','Prefix should not duplicate');
 console.log('PASS: New Sharable Content title, custom title and concise SharePoint News label');

 // Test the actual HTML copied by the SharePoint News action, not only its label.
 await page.locator('input[name="shareMethod"][value="news"]').check();
 const structured=await page.evaluate(()=>({
  html:sharePointNewsHTML(batchEntries()),
  title:announcementPageTitle(batchEntries())
 }));
 assert(structured.html.includes('<h2')&&structured.html.includes('<h3')&&structured.html.includes('<a href='),'SharePoint copy must include formatted heading and clickable links');
 assert(!structured.html.includes('News and Updates: https://'),'No raw URL dump');
 assert(!structured.html.includes('Global Campaigns Promotional Resources</h1>'),'Do not copy full email layout into native SharePoint Text web part');
 assert(structured.html.includes('New Sharable Content:'),'Heading should use the agreed prefix');
 // Simulate permissions policy denying rich clipboard, as can happen in SharePoint iframe.
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{write:async()=>{throw Error('Permission denied')},writeText:async()=>{throw Error('Permission denied')}},configurable:true});
  document.execCommand=()=>false;
 });
 await page.locator('#copyRich').click();
 assert(await page.locator('#richCopyFallback').isVisible(),'Blocked clipboard must expose a formatted fallback instead of silently copying plain URLs');
 assert((await page.locator('#richCopyBody h2').count())===1,'Fallback must preserve formatted announcement headings');
 assert((await page.locator('#richCopyBody a').count())>=1,'Fallback must preserve clickable links');
 await page.locator('#selectRichCopy').click();
 assert(await page.evaluate(()=>window.getSelection().toString().includes('New Sharable Content:')),'Fallback should select the formatted content for Ctrl+C');
 console.log('PASS: Formatted SharePoint News HTML and honest fallback when iframe denies clipboard access');
 console.log('PASS: Selecting and adding an asset creates selected chip and announcement preview');
 await page.locator('#asset').selectOption(second.id);
 assert(await page.locator('#batchAdd').isEnabled(),'Selecting different asset re-enables Add');
 await page.locator('#batchAdd').click();
 await page.waitForFunction(()=>document.querySelector('#selectedCount')?.textContent==='(2)',{timeout:8000});
 assert((await page.locator('#batchList .batch-chip').count())===2,'Two selected assets appear in announcement');
 assert((await page.locator('#batchPreview').innerText()).length>130,'Preview renders a combined announcement');
 console.log('PASS: Two different assets can be added to one announcement');
 await page.locator('#batchList .batch-chip button[aria-label^="Remove "]').first().click();
 await page.waitForFunction(()=>document.querySelector('#selectedCount')?.textContent==='(1)',{timeout:8000});
 await page.locator('#batchClear').click();
 await page.waitForFunction(()=>document.querySelector('#selectedCount')?.textContent==='(0)',{timeout:8000});
 assert((await page.locator('#batchPreview').innerText()).includes('Add an asset'),'Clearing selection resets preview');
 assert.deepEqual(errors,[],'No uncaught browser errors during add, preview, remove and clear');
 console.log('PASS: Remove, clear and preview reset');
 await page.locator('#search').fill('Data');
 await page.waitForFunction(()=>document.querySelector('#instantSearchResults')?.hidden===false,{timeout:8000});
 const rowButton=page.locator('#instantSearchResults button').first();
 if(await rowButton.count()&&await rowButton.isEnabled()){
  await rowButton.click();
  await page.waitForFunction(()=>document.querySelector('#selectedCount')?.textContent==='(1)',{timeout:8000});
  assert((await page.locator('#batchPreview').innerText()).length>90,'Search result addition must render preview');
  assert.deepEqual(errors,[],'No uncaught errors when adding via search result');
  console.log('PASS: Instant search add also updates announcement');
 }
}finally{await browser.close()}
