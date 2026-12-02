import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../sales-partner-v2.js',import.meta.url),'utf8');
const between=(start,end)=>{
  const i=src.indexOf(start),j=src.indexOf(end,i+start.length);
  assert(i>=0&&j>i,'Missing MIME source section '+start);
  return src.slice(i,j);
};
const mimeCore=between('function partBytes(body,encoding){',"const CES_ID='sales-ces-2027-invitation';");
const mimeExport=between('function exportMimeWithImages(item){','const oldChoose=choose;');
let wasEdited=false;
const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,0,255,100]);
const b64=Buffer.from(bytes).toString('base64');
const originalHtml='<html><body><table><tr><td><img src="cid:hero@test" alt="Hero"></td></tr></table></body></html>';
const editedHtml='<html><body><p>Personalized</p><img src="data:image/png;base64,'+b64+'"></body></html>';
const context=vm.createContext({
  TextEncoder,TextDecoder,Uint8Array,atob,btoa,Date,
  byId:id=>id==='subject'?{value:'CES invitation pilot'}:id==='richEmail'?{dataset:{edited:wasEdited?'yes':''}}:null,
  currentRichHtml:()=>editedHtml,
  selectedContactEmail:()=> 'alex@example.com'
});
vm.runInContext(mimeCore+'\n'+mimeExport+'\nglobalThis.testExports={parseMime,partBytes,decodeText,decodeHeader,exportMimeWithImages}',context);
const {parseMime,partBytes,decodeText,decodeHeader,exportMimeWithImages}=context.testExports;
const source=[
  'MIME-Version: 1.0','Subject: Pilot','Content-Type: multipart/related; boundary="testboundary"','','--testboundary',
  'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',
  Buffer.from(originalHtml).toString('base64'),'--testboundary',
  'Content-Type: image/png','Content-ID: <hero@test>','Content-Transfer-Encoding: base64','',b64,'--testboundary--',''
].join('\r\n');
const sourceParts=parseMime(source);
assert.equal(sourceParts.length,2,'Should parse HTML and inline PNG');
assert.equal(decodeText(sourceParts[0]),originalHtml,'Should decode HTML');
assert.deepEqual(Array.from(partBytes(sourceParts[1].body,sourceParts[1].transfer)),Array.from(bytes),'Should decode image bytes');
const item={originalHtml,htmlBody:editedHtml,embeddedImages:[{cid:'hero@test',base64:b64,dataUrl:'data:image/png;base64,'+b64,contentType:'image/png'}]};
const exported=exportMimeWithImages(item);
assert(exported.includes('X-Unsent: 1'),'Export must be an Outlook editable draft');
assert(exported.includes('To: alex@example.com'),'The EML must include the chosen contact email as the recipient');
const exportedParts=parseMime(exported);
assert.equal(exportedParts.length,2,'Export must include image part');
assert.equal(decodeText(exportedParts[0]),originalHtml,'Unedited export must retain original HTML verbatim');
assert.deepEqual(Array.from(partBytes(exportedParts[1].body,exportedParts[1].transfer)),Array.from(bytes),'Export must preserve original PNG bytes');
wasEdited=true;
const updated=exportMimeWithImages(item);
const updatedParts=parseMime(updated);
assert(decodeText(updatedParts[0]).includes('Personalized'),'Edited text should survive');
assert(decodeText(updatedParts[0]).includes('cid:hero@test'),'Edited HTML should link to embedded image by CID');
assert(!decodeText(updatedParts[0]).includes('data:image/png;base64,'),'Data URLs should not remain in exported HTML');
// Audience coverage: a Both email appears in Customers, Partners, Both and All.
const v2=readFileSync(new URL('../sales-partner-v2.js',import.meta.url),'utf8');
assert(v2.includes("a==='Both'&&(v==='Sales'||v==='PAM')"),'Both audience should be included in customer and partner views');
assert(v2.includes("['Both','Both']"),'Importer must offer Both as a publishing audience');
assert(v2.includes("const CES_ID='sales-ces-2027-invitation'"),'CES pilot should appear in the hub');
assert(v2.includes('loadCesApprovedLayout()'),'CES exact-layout loader must exist');
assert(v2.includes("emailEditor.append(editHeading,editIntro,subjectLabel,emailSubject,...(translatePanel?[translatePanel]:[]),emailPreview,plainFields,continueBar,sendHeading,compactHelp,actions,sendStatus,quickTools,secondaryActions,help,internalLinks)"),'Flow places translation between subject and email preview, followed by Outlook send and contact-list tools');
assert(v2.includes("jumpToSend.textContent='Ready to send? Go to step 3 ↓'"),'Step 2 offers a shortcut to sending');
assert(v2.includes("secondaryActions.appendChild(shareButton)"),'Copy link to this email sits with the send actions');
assert(!v2.includes("guideLink.cloneNode"),'How to use email templates appears once, in the header');
assert(v2.includes("helpTitle.textContent='More tools and help'"),'Extra help is collapsed');
assert(v2.includes("leadSummary.textContent='Personalize from contact list'"),'Contact-list personalization must be visible in top controls');
assert(v2.includes("formattedCopyButton.textContent='Copy email & open Outlook'"),'Restore formatted copy UI');
assert(v2.includes('browserSelectAndCopy'),'Copy must have a browser selection fallback');
assert(!v2.includes("byId('copy').hidden=false"),'Do not expose blocked clipboard action');
assert(v2.includes("const translatePanel=byId('translatePanel')"),'Translation must remain inside Step 2 after editor reflow');
assert(v2.includes("prepareButton.textContent='Prepare Outlook email for this contact'"),'Contact list must offer an addressed Outlook email');
const hubCode=readFileSync(new URL('../pam-email-hub.html',import.meta.url),'utf8');
assert(hubCode.includes("function selectedContactEmail()"),'Contact recipient helper must exist');
assert(hubCode.includes("'To: '+selectedContactEmail()"),'Standard EML export must address the selected contact');
assert(hubCode.includes("node.nodeValue=repl(node.nodeValue)"),'CSV personalization must update rich HTML text');
assert(hubCode.includes("frame.dataset.edited='yes'"),'HTML personalizations must be included in exported EML');
assert(hubCode.includes("const doc=new DOMParser().parseFromString(selected.htmlBody"),'Each selected contact should start from approved template');
assert(v2.includes('sidebarPanel.appendChild(hint)'),'Import control stays in the sidebar, away from email preview');
assert(!v2.includes('cesRegistrationCode')&&!v2.includes('cesCodeWrap'),'Do not show separate registration-code form');
assert(v2.includes("get('embed')==='customer'"),'Provide customer-only embed mode');
assert(v2.includes("importSummary.textContent='Import an email (.eml)'"),'Visible import label must identify recommended format');
assert(v2.includes("if(!/\\.(eml|emltpl)$/i.test(file.name))"),'Unsupported import formats must be rejected');
assert(!v2.includes("const userGuidance=document.createElement('p')"),'Do not generate duplicate introductory instructions');
assert(v2.includes("'More options (plain text and alternate formats)'"),'Plain text tools belong in advanced disclosure');
assert(v2.includes("['Sales','To Customer']")&&v2.includes("['PAM','To Partner']"),'Use recipient labels');
const cesHTML=readFileSync(new URL('../email-assets/ces-2027-invitation-approved-layout.html',import.meta.url),'utf8');
assert.equal((cesHTML.match(/data:image\/png;base64,/g)||[]).length,4,'Approved invitation must include four embedded images');
assert(cesHTML.includes('cid:')===false,'CES web preview images must be inline');
assert(cesHTML.includes('ECCMc3Oo'),'CES invitation must retain the registration code from the approved original');
assert(!cesHTML.includes('[CODE]'),'The complete approved invitation should not ask for a separate code');
assert(hubMarkerPresent(),'CES must be injected after email feeds complete');
function hubMarkerPresent(){return readFileSync(new URL('../pam-email-hub.html',import.meta.url),'utf8').includes("window.__CES_PILOT__")}
const catalog=JSON.parse(readFileSync(new URL('../sales-partner-email-catalog.json',import.meta.url),'utf8'));
assert(Array.isArray(catalog.emails));
assert(catalog.emails.every(x=>x.approvalStatus==='Approved'&&['Sales','PAM','Both'].includes(x.audience)));
const hub=readFileSync(new URL('../pam-email-hub.html',import.meta.url),'utf8');
assert(hub.includes('sales-partner-v2.js')&&hub.includes('sales-partner-email-catalog.json'));
assert(hub.includes('Sales & PAM Email Template Hub'),'Hub title must be consistent');
assert(v2.includes("pageTitle.textContent='Sales & PAM Email Template Hub'"),'Interactive title must match static title');
const guide=readFileSync(new URL('../sales-partner-email-quick-start.html',import.meta.url),'utf8');
assert(guide.includes('Sales &amp; PAM Email Template Hub'),'Quick Start title must match the Hub');
assert(guide.includes("who you're emailing")&&guide.includes('To Customer')&&guide.includes('To Partner'),'Step 1 must explain recipient, not sender role');
assert(guide.indexOf('Step 1')<guide.indexOf('Step 2')&&guide.indexOf('Step 2')<guide.indexOf('Step 3'),'Guide must follow choose, customize/translate, send sequence');
assert(guide.includes('Translate this email')&&!guide.includes('translation worksheet'),'Translation guidance must reflect the live selector');
assert(guide.includes('pam-lead-list-template.csv')&&guide.includes('Prepare Outlook email for this contact'),'Optional CSV guidance should link to working sample and per-contact flow');
assert(guide.includes('Copy email &amp; open Outlook')&&guide.includes('Download formatted Outlook email'),'Step 3 must use live Outlook action labels');
assert(!guide.includes('Approved emails to customers')&&!guide.includes('Option A, best for branded designs'),'Guide should avoid obsolete wording and technical workarounds');
assert(guide.includes('header small{display:block;color:#fff'),'Eyebrow label must have readable contrast on red background');
const sample=readFileSync(new URL('../pam-lead-list-template.csv',import.meta.url),'utf8');
assert.equal(sample.trim().split(/\r?\n/)[0],'First Name,Partner Company,Event Name,Your Name,Email','Linked sample CSV must match actual import column names');
const library=readFileSync(new URL('../content-hub.html',import.meta.url),'utf8');
assert(library.includes('Create Customer Email')&&library.includes('Create PAM-to-Partner Email'),'Content Library must offer customer and partner email actions');
assert(library.includes('./customer-email-hub.html?v=20261125-batch01&source=content')&&library.includes('pam-email-hub.html?audience=PAM'),'Content Library email actions must link to their respective template builders');
console.log('PASS: MIME import / CID image round-trip / edited export / approval catalog / hub integration');
assert(v2.includes("window.open(openOutlookWeb.href,'_blank','noopener')"),'Successful formatted copy opens Outlook');
