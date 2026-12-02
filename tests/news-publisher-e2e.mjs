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
 assert((await page.locator('#batchPreview').innerText()).length>90,'Preview must generate for selected asset');
 assert(await page.locator('#batchAdd').isDisabled(),'Added asset cannot be added twice');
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
