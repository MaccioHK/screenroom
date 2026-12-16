import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {PROVIDER_OPTIONS,providerFamily,matchesProvider} from '../provider-model.js';
import {availabilityGroups,coverageSummary,scanAvailability,KIND_LABELS} from '../availability-model.js';
import {officialVerificationLinks} from '../season-model.js';
import {createApp} from './app-harness.mjs';

const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const panel=html.match(/<section class="platform-panel">([\s\S]*?)<\/section>/)[1];
const controls=[...panel.matchAll(/<button\b([^>]*\bdata-provider="([^"]+)"[^>]*)>([\s\S]*?)<\/button>/g)].map(m=>({attributes:m[1],value:m[2],label:m[3].replace(/<[^>]+>/g,'').trim()}));
const offer=(provider,kind='subscription')=>({provider,packageName:provider,kind,url:'https://tv.apple.com/tw/show/exact-show/umc.example'});
const rows=[{country:'TW',status:'listed',offers:[offer('Apple TV'),offer('Apple TV Store','rent'),offer('Apple TV Store','buy'),offer('Netflix'),offer('Apple TV Amazon Channel')]},{country:'HK',status:'listed',offers:[offer('Apple TV+')]},{country:'US',status:'failed',offers:[]}];
function prepare(){
 const app=createApp(),buttons=controls.map(c=>({dataset:{provider:c.value},classes:new Set(),attributes:{},setAttribute(k,v){this.attributes[k]=v;},classList:{toggle(k,v){if(v)this.owner.classes.add(k);else this.owner.classes.delete(k);}}}));for(const b of buttons)b.classList.owner=b;
 app.run("document.querySelectorAll=s=>s==='[data-provider]'?actualButtons:[];current=film;dialog.showModal();availabilityStates.set(current.id,{id:current.id,mode:'subscription',results:rows,running:false});render();renderAvailability()",{actualButtons:buttons,film:{id:'ts1',title:'Test Show',englishTitle:'Test Show',type:'drama'},rows,MARKETS:['TW','HK','US'],MARKET_SOURCE:{checkedOn:'2026-12-16'},availabilityGroups,coverageSummary,scanAvailability,KIND_LABELS});
 return {app,buttons};
}
test('The shipped platform panel contains one visible enabled Apple TV button alongside the existing services',()=>{
 assert.deepEqual(controls.map(c=>c.value),PROVIDER_OPTIONS);const apple=controls.filter(c=>c.value==='Apple TV');assert.equal(apple.length,1);assert.match(apple[0].label,/Apple TV/);assert.doesNotMatch(apple[0].attributes,/\b(?:hidden|disabled)\b|display\s*:\s*none/i);
});
test('Clicking the actual HTML control selects Apple TV and shows the same selection in title details',()=>{
 const {app,buttons}=prepare(),apple=buttons.find(b=>b.dataset.provider==='Apple TV');app.click({dataset:apple.dataset});
 assert.equal(app.value('provider'),'Apple TV');assert.equal(apple.classes.has('active'),true);assert.equal(apple.attributes['aria-pressed'],'true');assert.ok(buttons.filter(b=>b!==apple).every(b=>b.attributes['aria-pressed']==='false'));
 assert.match(app.html('#availabilityPanel'),/<option value="Apple TV" selected>/);assert.match(app.html('#availabilityPanel'),/<section class="offer-group"><h4>Apple TV /);assert.doesNotMatch(app.html('#availabilityPanel'),/<section class="offer-group"><h4>Netflix/);
});
test('Detail dropdown and top-level Apple TV button share the same filter state',()=>{
 const {app,buttons}=prepare();app.nodes.get('#detailProvider').onchange({target:{value:'Apple TV'}});assert.equal(app.value('provider'),'Apple TV');assert.equal(buttons.find(b=>b.dataset.provider==='Apple TV').classes.has('active'),true);assert.match(app.html('#availabilityPanel'),/Apple TV 包括直接訂閱及商店/);
});
test('Direct Apple subscription and store aliases match, without merging Amazon add-on channels',()=>{
 for(const name of ['Apple TV','Apple TV+','Apple TV Plus','Apple TV Store','Apple iTunes','iTunes']){assert.equal(providerFamily(name),'Apple TV');assert.equal(matchesProvider(offer(name),'Apple TV'),true);}
 for(const name of ['Apple TV Amazon Channel','Apple TV+ Amazon Channel','Apple TV Plus Amazon Channel','Apple Music','Netflix'])assert.equal(matchesProvider(offer(name),'Apple TV'),false);
});
test('Default subscription mode excludes Apple store rental and purchase offers',()=>{
 const groups=availabilityGroups(rows,'Apple TV');assert.deepEqual(groups.map(g=>g.kind),['subscription','subscription']);assert.deepEqual(new Set(groups.map(g=>g.provider)),new Set(['Apple TV','Apple TV+']));
});
test('The viewing-mode control reveals Apple TV Store rent and buy separately',()=>{
 const {app}=prepare();app.click({dataset:{provider:'Apple TV'}});assert.doesNotMatch(app.html('#availabilityPanel'),/<h4>Apple TV Store/);
 app.nodes.get('#offerMode').onchange({target:{value:'all'}});const content=app.html('#availabilityPanel');assert.match(content,/<h4>Apple TV Store <span>租借/);assert.match(content,/<h4>Apple TV Store <span>購買/);assert.equal(app.value("availabilityStates.get('ts1').mode"),'all');
 app.nodes.get('#offerMode').onchange({target:{value:'subscription'}});assert.doesNotMatch(app.html('#availabilityPanel'),/<h4>Apple TV Store/);
});
test('Switching back to Netflix or All restores their results and keeps separate Apple channel billing',()=>{
 const {app}=prepare();app.click({dataset:{provider:'Apple TV'}});app.click({dataset:{provider:'Netflix'}});assert.match(app.html('#availabilityPanel'),/<h4>Netflix/);assert.doesNotMatch(app.html('#availabilityPanel'),/<h4>Apple TV/);
 app.click({dataset:{provider:'all'}});assert.match(app.html('#availabilityPanel'),/<h4>Apple TV Amazon Channel/);assert.match(app.html('#availabilityPanel'),/<h4>Apple TV /);
});
test('Filtering a missing season keeps it unconfirmed instead of borrowing parent-show Apple supply',()=>{
 const {app}=prepare();app.run("seasonStates.set(current.id,{status:'ready',seasons:[{id:'tss2',number:2}]});selectedSeasons.set(current.id,'tss2');availabilityStates.set('ts1|tss2',{id:'ts1',seasonId:'tss2',mode:'subscription',running:false,results:[{country:'TW',status:'not_listed',offers:[]}]})");app.click({dataset:{provider:'Apple TV'}});
 assert.match(app.html('#availabilityPanel'),/本季供應未確認/);assert.match(app.html('#availabilityPanel'),/未核實本季供應/);assert.doesNotMatch(app.html('#availabilityPanel'),/<section class="offer-group"><h4>Apple TV/);assert.match(app.html('#availabilityPanel'),/https:\/\/tv.apple.com/);
});
test('Official Apple verification accepts trusted TV/iTunes links and rejects spoofed or other-service URLs',()=>{
 const direct=officialVerificationLinks(rows,'Apple TV');assert.equal(direct.length,1);assert.equal(direct[0].provider,'Apple TV');assert.equal(direct[0].kind,'show-entry');
 for(const url of ['https://tv.apple.com.evil.test/a','https://amazon.com/a','javascript:alert(1)','https://u:p@tv.apple.com/a'])assert.equal(officialVerificationLinks([{country:'TW',offers:[{...offer('Apple TV'),url}]}],'Apple TV')[0].kind,'homepage');
 assert.equal(officialVerificationLinks([{country:'US',offers:[{...offer('Apple iTunes'),url:'https://itunes.apple.com/us/movie/exact/id1'}]}],'Apple TV')[0].kind,'show-entry');
});
test('Failed and unlisted regions never become positive Apple TV offers',()=>{
 const result=availabilityGroups([{country:'TW',status:'not_listed',offers:[]},{country:'HK',status:'failed',offers:[offer('Apple TV')]}],'Apple TV');assert.deepEqual(result,[]);
});
