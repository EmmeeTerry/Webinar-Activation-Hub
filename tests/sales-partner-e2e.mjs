import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const url='http://127.0.0.1:8765/pam-email-hub.html?email=sales-ces-2027-invitation&audience=Sales';
const browser=await chromium.launch({headless:true,channel:'chrome'});
const context=await browser.newContext({acceptDownloads:true});
const page=await context.newPage();
page.on('pageerror',e=>console.error('BROWSER ERROR:',e.stack||e.message));
page.on('console',m=>{if(m.type()==='error')console.error('BROWSER CONSOLE:',m.text())});
try{
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#title').filter({hasText:'Hitachi at CES 2027'}).waitFor({timeout:25000});
 await page.waitForFunction(()=>document.querySelector('#eml')?.disabled===false,{timeout:25000});
 const libraryDiscovery=await page.evaluate(()=>{
  const box=document.querySelector('#contentLibraryInvite'),side=document.querySelector('aside.side');
  const sidebarCount=document.querySelector('#count');
  return {insideSidebar:side?.contains(box),afterResults:!!(sidebarCount.compareDocumentPosition(box)&Node.DOCUMENT_POSITION_FOLLOWING),
   headline:box?.querySelector('h3')?.textContent,
   copy:box?.innerText,link:box?.querySelector('a')?.href,
   topBanner:!!document.querySelector('main > #contentLibraryInvite')}
 });
 assert(libraryDiscovery.insideSidebar&&libraryDiscovery.afterResults,'Content Library discovery should sit beneath the email template list');
 assert(await page.evaluate(()=>{const side=document.querySelector('aside.side');return side.lastElementChild?.id==='contentLibraryInvite'&&document.querySelector('#importEmailDisclosure')?.compareDocumentPosition(document.querySelector('#contentLibraryInvite'))&Node.DOCUMENT_POSITION_FOLLOWING}),'Content Library discovery must be below Import an email at end of sidebar');
 assert(!libraryDiscovery.topBanner,'Remove large banner above email editor');
 assert(/share with partners or customers/i.test(libraryDiscovery.copy),'Content Library discovery must describe emails for both audiences');
 assert(libraryDiscovery.link.includes('Content-Library.aspx'),'Link to Content Library SharePoint page');
 console.log('PASS: Compact Content Library discovery beneath email template sidebar');

 // Keep the real email preview within a bounded area so Step 3 is discoverable.
 const previewState=await page.evaluate(()=>({
  height:document.getElementById('richEmail').getBoundingClientRect().height,
  maxHeight:getComputedStyle(document.getElementById('richEmail')).maxHeight,
  expectation:document.getElementById('translationExpectation')?.textContent,
  next:document.getElementById('continueToSend')?.textContent,
  order:[...document.querySelectorAll('#edit > *')].map(e=>e.id).filter(Boolean)
 }));
 assert(previewState.height<=622,'Preview must not create an excessively tall blank area: '+JSON.stringify(previewState));
 assert(previewState.expectation?.includes('several minutes'),'Translation time expectations must be visible');
 assert(previewState.next==='Continue to Step 3: Send email ↓','Clear continuation button must be below preview');
 assert(previewState.order.indexOf('continueToSend')===-1,'Continue button lives in the compact bar, not as an unrelated section');
 assert(previewState.order.indexOf('previewContinue')>previewState.order.indexOf('richEmail'),'Send action must follow the email preview');
 assert(previewState.order.indexOf('previewContinue')<previewState.order.indexOf('sendStep'),'Send action must lead to Step 3');
 await page.locator('#continueToSend').click();
 assert.equal(await page.locator('#sendStep').count(),1,'Step 3 must exist as the button target');
 console.log('PASS: bounded preview, translation time guidance, visible step 3 continuation');

 // A filtered To Partner view must be shareable without exposing a specific template.
 const filteredPage=await context.newPage();
 await filteredPage.goto('http://127.0.0.1:8765/pam-email-hub.html?audience=PAM',{waitUntil:'domcontentloaded'});
 await filteredPage.waitForFunction(()=>document.querySelector('#categoryFilter')?.options.length>1&&document.querySelector('#audienceFilter'),{timeout:25000});
 await filteredPage.locator('#audienceFilter').selectOption('PAM');
 const partnerCategory=await filteredPage.evaluate(()=>items.find(x=>(x.audience||'PAM')==='PAM'&&x.category)?.category);
 assert(partnerCategory,'At least one partner email category is expected');
 await filteredPage.locator('#categoryFilter').selectOption(partnerCategory);
 const sharedUrl=await filteredPage.evaluate(()=>filteredEmailViewUrl());
 const sharing=new URL(sharedUrl);
 assert.equal(sharing.searchParams.get('audience'),'PAM','Shared link preserves To Partner audience');
 assert.equal(sharing.searchParams.get('category'),partnerCategory,'Shared link preserves category');
 assert.equal(sharing.searchParams.get('view'),'filtered','Shared link opens the filtered gallery');
 assert.equal(sharing.searchParams.has('email'),false,'Filtered share link must not lock to one email');
 await filteredPage.goto(sharedUrl.replace('https://emmeeterry.github.io/Webinar-Activation-Hub','http://127.0.0.1:8765'),{waitUntil:'domcontentloaded'});
 await filteredPage.waitForFunction(()=>document.querySelector('#categoryFilter')?.options.length>1&&document.querySelector('#count')?.textContent.includes('Showing'),{timeout:25000});
 assert.equal(await filteredPage.locator('#audienceFilter').inputValue(),'PAM','To Partner audience should restore');
 assert.equal(await filteredPage.locator('#categoryFilter').inputValue(),partnerCategory,'Category filter should restore');
 assert((await filteredPage.locator('#count').innerText()).startsWith('Showing'),'Shared filtered view shows all matching partner templates');
 // Quick audience views must reset competing filters without changing editor or sharing tools.
 await filteredPage.locator('#search').fill('unlikely-example-query');
 await filteredPage.locator('.email-quick-view[data-audience="PAM"]').click();
 assert.equal(await filteredPage.locator('#audienceFilter').inputValue(),'PAM');
 assert.equal(await filteredPage.locator('#search').inputValue(),'');
 assert.equal(await filteredPage.locator('#categoryFilter').inputValue(),'');
 assert.equal(await filteredPage.locator('#regionFilter').inputValue(),'');
 const partnerCount=await filteredPage.evaluate(()=>matches().length);
 assert(partnerCount>0,'View all To Partner must show matching templates');
 await filteredPage.locator('.email-quick-view[data-audience="Sales"]').click();
 assert.equal(await filteredPage.locator('#audienceFilter').inputValue(),'Sales');
 const categoryState=await filteredPage.evaluate(()=>({
  categories:[...document.querySelector('#categoryFilter').options].map(x=>x.value).filter(Boolean),
  visibleMatches:matches().length,
  totalApplicable:items.filter(x=>x.audience==='Sales'||x.audience==='Both').length
 }));
 assert(categoryState.categories.length>0,'To Customer should have available categories');
 const categoryValid=await filteredPage.evaluate(()=>{
  const audience=document.getElementById('audienceFilter').value;
  return [...document.getElementById('categoryFilter').options].filter(x=>x.value).every(o=>items.some(item=>
   (item.audience===audience||item.audience==='Both')&&(item.category===o.value||item.objective===o.value)
  ))
 });
 assert(categoryValid,'Unavailable categories should not appear for selected audience');
 const customerCount=await filteredPage.evaluate(()=>matches().length);
 assert(customerCount>0,'View all To Customer must show matching templates');
 await filteredPage.locator('#clearFilters').click();
 assert.equal(await filteredPage.locator('#audienceFilter').inputValue(),'All');
 assert.equal(await filteredPage.locator('#categoryFilter').inputValue(),'');
 assert.equal(await filteredPage.locator('#search').inputValue(),'');
 assert(await filteredPage.locator('#shareFilteredView').isVisible(),'Share filtered view stays available');
 await filteredPage.close();
 console.log('PASS: Share filtered view plus compact To Partner / To Customer quick views and Clear filters');

 await page.locator('#contactPersonalizeOptions summary').click();
 const csv='First Name,Partner Company,Email,Your Name\nAlex,Sample Partner,alex@example.com,Sales Representative\n';
 await page.locator('#leadFile').setInputFiles({name:'recipients.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
 await page.locator('#leadSelect').selectOption('0');
 await page.locator('#prepareContactEmail').waitFor();
 assert.equal(await page.locator('#prepareContactEmail').isEnabled(),true,'Selected contact should enable Outlook draft');
 const [draftDownload]=await Promise.all([
  page.waitForEvent('download'),
  page.locator('#prepareContactEmail').click()
 ]);
 const mime=await readFile(await draftDownload.path(),'utf8');
 assert(mime.includes('To: alex@example.com'),'Prepared draft must be addressed to the selected contact');
 assert(mime.includes('Content-ID: <ces-2027-embedded-1@hitachi>'),'The first CES embedded image should be packaged');
 assert.equal((mime.match(/Content-ID: </g)||[]).length,4,'All four original CES images should remain packaged');
 assert(mime.includes('X-Unsent: 1'),'Outlook MIME must remain unsent');
 console.log('PASS: CSV -> selected contact -> addressed EML with four embedded images');

 // Flow: review the email (step 2), then send it (step 3).
 const order=await page.evaluate(()=>{const e=document.getElementById('edit');return [document.getElementById('richEmail'),e.querySelector('#eml'),document.getElementById('contactPersonalizeOptions')].map(n=>[...e.querySelectorAll('*')].indexOf(n))});
 assert(order[0]>=0&&order[0]<order[1]&&order[1]<order[2],'Preview, then Outlook send actions, then contact-list sending');
 const inCustomize=await page.evaluate(()=>{const edit=document.getElementById('edit'),elements=[...edit.querySelectorAll('*')],subject=document.getElementById('subject'),panel=document.getElementById('translatePanel'),rich=document.getElementById('richEmail');return !!panel&&elements.indexOf(subject)>=0&&elements.indexOf(subject)<elements.indexOf(panel)&&elements.indexOf(panel)<elements.indexOf(rich)});
 assert(inCustomize,'Translate must be within Step 2 customization, between subject and email preview');
 const realLibrary=await page.evaluate(async()=>{try{
  const mod=await Promise.race([import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2'),new Promise((_,reject)=>setTimeout(()=>reject(Error('Library download timed out')),20000))]);
  return {ok:typeof mod.pipeline==='function'&&!!mod.env?.backends?.onnx?.wasm,keys:Object.keys(mod).slice(0,10)}
 }catch(error){return {ok:false,error:String(error?.message||error)}}});
 assert(realLibrary.ok,'Real translation library failed to load in Chrome: '+JSON.stringify(realLibrary));
 console.log('PASS: Real Transformers.js ES module loads and exposes translation pipeline and runtime');
 // Browser remains interactive during background model load.
 const workerCheck=await page.evaluate(()=>({
  supported:typeof Worker==='function',
  translationLabel:document.querySelector('label[for="translationLanguage"]')?.textContent,
  fallbackHidden:document.getElementById('translationFullTab').hidden
 }));
 assert(workerCheck.supported,'Background model translation requires Worker support');
 assert.equal(workerCheck.translationLabel,'Translate this email');
 assert(workerCheck.fallbackHidden,'Technical fallback must not clutter normal customization');
 const realResult=await page.evaluate(async()=>{try{
  window.Translator=undefined;
  const promise=(async()=>{const translate=await loadTranslationEngine('es');return await translate('Good morning, our partners.');})();
  const output=await Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('Real translation did not complete in 110 seconds')),110000))]);
  return {ok:typeof output==='string'&&output.trim().length>0&&output.toLowerCase()!=='good morning, our partners.',output};
 }catch(error){return {ok:false,error:String(error?.message||error)}}});
 assert(realResult.ok,'Real Spanish translation failed: '+JSON.stringify(realResult));
 console.log('PASS: Real Spanish language model downloaded and translated a sentence: '+realResult.output);
 const batchResult=await page.evaluate(async()=>{try{
  const translator=await loadTranslationEngine('es');
  if(typeof translator.batch!=='function')return {ok:false,error:'Missing batched translator'};
  const result=await translator.batch(['Welcome partners','Discover new resources']);
  return {ok:Array.isArray(result)&&result.length===2&&result.every((x,i)=>x.length>0&&x!==['Welcome partners','Discover new resources'][i]),result};
 }catch(error){return {ok:false,error:String(error?.message||error)}}});
 assert(batchResult.ok,'Real Spanish batch translation failed: '+JSON.stringify(batchResult));
 console.log('PASS: Real Spanish batch translates multiple separate formatted-email text segments');


 await page.evaluate(()=>{window.Translator={create:async()=>({translate:async text=>'ES: '+text})}});
 await page.locator('#translationLanguage').selectOption('es');
 await page.waitForFunction(()=>document.querySelector('#translationStatus')?.textContent.includes('Translated.'),{timeout:25000});
 assert((await page.locator('#subject').inputValue()).startsWith('ES: '),'Selecting Spanish must translate the email subject');
 const emailFrame=page.frameLocator('#richEmail');
 await emailFrame.locator('body').waitFor();
 assert((await emailFrame.locator('body').innerText()).includes('ES: '),'Formatted email text must be translated in place');
 assert.equal(await emailFrame.locator('img').count(),4,'Translation must preserve all four CES images');
 await page.locator('#translationLanguage').selectOption('en');
 await page.waitForFunction(()=>document.querySelector('#translationStatus')?.textContent.includes('English original restored'),{timeout:25000});
 assert(!(await page.locator('#subject').inputValue()).startsWith('ES: '),'English original must be restored');
 console.log('PASS: Translate within customize, direct language selection, preserve image layout, restore original');
 assert.equal(await page.getByText('How to use email templates',{exact:true}).count(),1,'Guide link should appear once');
 console.log('PASS: send actions first, Translate removed, guide link shown once');

 // When clipboard APIs are blocked, the action must expose a selectable
 // HTML alternative, not a broken promise or an uncaught permission error.
 await page.locator('#copy').click();
 await page.waitForFunction(()=>/copied|selected|Opened a (?:full )?browser tab/i.test(document.querySelector('#outlookStatus')?.textContent||''),{timeout:15000});
 console.log('PASS: formatted copy confirms a copy or usable fallback');
 const webOpen=page.locator('#openOutlookWeb');
 const desktopOpen=page.locator('#openDesktopEmail');
 assert(await webOpen.isVisible(),'Open Outlook web action should be visible beside Copy');
 assert(await desktopOpen.isVisible(),'Open default desktop email app should be visible');
 assert((await webOpen.getAttribute('href')).startsWith('https://outlook.office.com/mail/deeplink/compose?subject='));
 assert.equal(new URL(await webOpen.getAttribute('href')).searchParams.get('to'),'alex@example.com');
 assert(decodeURIComponent(await desktopOpen.getAttribute('href')).startsWith('mailto:alex@example.com?subject='));
 await page.locator('#subject').fill('Personalized CES invitation');
 assert((await webOpen.getAttribute('href')).includes('Personalized%20CES%20invitation'),'Outlook link should follow edited subject');
 console.log('PASS: Outlook web and desktop compose links are visible and use the edited subject');

 // Simulate a SharePoint-like sandbox that does not grant popup or clipboard
 // permissions. Users must still get a selectable email rather than an error.
 const embedded=await context.newPage();
 await embedded.setContent('<iframe id="sharepoint" sandbox="allow-scripts allow-same-origin allow-forms" src="'+url+'" style="width:1200px;height:1000px"></iframe>');
 const inner=embedded.frameLocator('#sharepoint');
 await inner.locator('#title').filter({hasText:'Hitachi at CES 2027'}).waitFor({timeout:25000});
 const openStandalone=inner.locator('#translationFullTab');
 assert(await openStandalone.isHidden(),'Do not show technical fallback during normal email customization');
 const urlInput=inner.locator('#translationDirectUrl');
 const standaloneUrl=new URL(await urlInput.inputValue());
 assert.equal(standaloneUrl.searchParams.get('email'),'sales-ces-2027-invitation','Standalone link must keep selected email');
 assert.equal(standaloneUrl.searchParams.get('audience'),'Sales','Standalone link must keep recipient audience');
 await inner.locator('#translationLanguage').selectOption('es');
 assert(await inner.locator('#translationLanguage').isEnabled(),'User should not be locked out of language selection during translation');
 assert(await openStandalone.isHidden(),'Keep cumbersome copy-link instructions hidden unless translation fails');
 // Simulate an iframe translation failure to check that the manual fallback remains usable.
 await inner.locator('#translationFullTab').evaluate(el=>{el.hidden=false});
 const translatedUrl=new URL(await urlInput.inputValue());
 assert.equal(translatedUrl.searchParams.get('translate'),'es','Copyable link must keep chosen language');
 await inner.locator('#translationSelectUrl').click();
 assert.equal(await urlInput.evaluate(n=>n.selectionStart),0,'Select link button selects URL for manual copying');
 assert.equal(await urlInput.evaluate(n=>n.selectionEnd),translatedUrl.href.length,'Entire URL should be selected for Ctrl+C');
 assert(await page.locator('#translationFullTab').isHidden(),'Standalone Hub must not show unnecessary SharePoint fallback');
 console.log('PASS: sandboxed embedded translation provides directly selectable URL with template, audience and language');

 await inner.locator('#copy').click();
 const sandboxResult=await inner.locator('#outlookStatus').innerText();
 assert(/copied|selected|Opened a (?:full )?browser tab/i.test(sandboxResult),'Sandboxed copy should offer usable copy instructions: '+sandboxResult);
 console.log('PASS: sandboxed SharePoint-style embed provides a clipboard fallback');
 await embedded.close();

 const assetPage=await context.newPage();
 const assetBase='http://127.0.0.1:8765/pam-email-hub.html?audience=PAM&source=content&title=Regression%20test%20asset';
 await assetPage.goto(assetBase+'&description=Test%20description&url=https%3A%2F%2Fexample.com%2Fasset');
 await assetPage.locator('#title').filter({hasText:'Regression test asset'}).waitFor({timeout:25000});
 assert((await assetPage.locator('#body').inputValue()).includes('https://example.com/asset'),'Generated partner draft must contain selected asset URL');
 // Regression for the GigaOm report and PMH Campaign Link from Content Library.
 const gigaTitle='2026 GigaOm Radar for High-Performance Storage Optimized for AI Workloads | Analyst Report';
 const cleanAsset='https://www.hitachivantara.com/content/dam/hvac/pdfs/analyst-content/gigaom-radar-storage-ai-workloads.pdf';
 const wrappedAsset='https://nam04.safelinks.protection.outlook.com/?url='+encodeURIComponent(cleanAsset)+'&data=unused';
 const campaign='https://partnermarketing.hitachivantara.com/campaign/gigaom-ai-storage';
 const sourceUrl=new URL('http://127.0.0.1:8765/pam-email-hub.html');
 for(const [key,value] of Object.entries({audience:'PAM',source:'content',title:gigaTitle,description:'Hitachi Vantara is positioned as a Leader in the Foundation Builders quadrant and rated Fast Following.\\n\\nGigaOm highlights an integrated AI infrastructure stack.',url:wrappedAsset,pmh:campaign,topic:'High Performance AI-Ready Infrastructure'}))sourceUrl.searchParams.set(key,value);
 await assetPage.goto(sourceUrl.href);
 await assetPage.locator('#title').filter({hasText:gigaTitle}).waitFor({timeout:25000});
 await assetPage.waitForFunction(()=>document.querySelector('#richEmail')?.contentDocument?.body?.querySelectorAll('a').length===2,{timeout:12000});
 const emailView=await assetPage.evaluate(()=>{
  const iframe=document.querySelector('#richEmail'),body=iframe.contentDocument.body;
  return {html:body.innerHTML,text:body.innerText,links:[...body.querySelectorAll('a')].map(a=>({label:a.textContent,url:a.href})),plainEditorHidden:document.querySelector('#plainEmailFields').hidden}
 });
 assert(emailView.plainEditorHidden,'PAM asset emails must use the polished rich editor, not a raw textarea');
 assert(emailView.links.length===2,'Asset with campaign should have exactly two action links');
 assert(emailView.links.some(x=>x.url===cleanAsset&&!x.label.includes('http')),'Asset link must unwrap Outlook SafeLinks and have a readable label');
 assert(emailView.links.some(x=>x.url===campaign&&x.label.includes('Promote this content in the Partner Marketing Hub')),'PMH campaign must have an explicit clickable CTA');
 assert(!emailView.text.includes('safelinks.protection.outlook.com'),'No huge raw SafeLinks URLs should appear in the email');
 assert(emailView.html.includes('<p'),'Email should have normal paragraphs');
 const downloadPromise=assetPage.waitForEvent('download');
 await assetPage.locator('#eml').click();
 const exported=await downloadPromise;
 const exportedText=await readFile(await exported.path(),'utf8');
 const mimeSeparator=exportedText.indexOf('\r\n\r\n');
 assert(mimeSeparator>=0,'Outlook EML must contain MIME header/body separator');
 const base64=exportedText.slice(mimeSeparator+4).replace(/\s/g,'');
 const decoded=Buffer.from(base64,'base64').toString('utf8');
 assert(decoded.includes('Promote this content in the Partner Marketing Hub'),'Outlook .eml must include the actual PMH CTA');
 assert(decoded.includes('href="'+campaign+'"')&&decoded.includes('href="'+cleanAsset+'"'),'Outlook output must preserve clickable original links');
 console.log('PASS: GigaOm draft includes polished hyperlinked asset and PMH CTA in preview and Outlook export');
 sourceUrl.searchParams.delete('pmh');
 await assetPage.goto(sourceUrl.href);
 await assetPage.locator('#title').filter({hasText:gigaTitle}).waitFor({timeout:25000});
 await assetPage.waitForFunction(()=>document.querySelector('#richEmail')?.contentDocument?.body?.querySelectorAll('a').length===1,{timeout:12000});
 assert(!await assetPage.locator('#richEmail').evaluate(frame=>frame.contentDocument.body.innerText.includes('promote this content to your customers through the Partner Marketing Hub')),'No invented campaign CTA when PMH link is absent');
 console.log('PASS: No false PMH campaign CTA if the source record has no link');
 await assetPage.goto(assetBase);
 await assetPage.locator('#title').filter({hasText:'not available to share yet'}).waitFor({timeout:25000});
 assert(await assetPage.locator('#edit').isHidden(),'Missing asset must not select an unrelated draft');
 await assetPage.close();
 console.log('PASS: contextual partner draft and missing asset guard');

}finally{
 await browser.close();
}
