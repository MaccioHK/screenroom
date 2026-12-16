import fs from 'node:fs';import assert from 'node:assert/strict';
import {createApp} from '../tests/app-harness.mjs';
import {availabilityGroups,coverageSummary,scanAvailability,KIND_LABELS} from '../availability-model.js';

const origin='https://screenroom-github-api.will-tony-ch-4601.chatgpt.site';
const countries=['TW','HK','US','GB','JP'];
async function request(path){const response=await fetch(origin+path,{signal:AbortSignal.timeout(30000),cache:'reload'});const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));return data;}
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const platformPanel=html.match(/<section class="platform-panel">([\s\S]*?)<\/section>/)[1];
const buttons=[...platformPanel.matchAll(/<button\b([^>]*\bdata-provider="([^"]+)"[^>]*)>([\s\S]*?)<\/button>/g)].map(m=>({attributes:m[1],value:m[2],label:m[3].replace(/<[^>]+>/g,'').trim()}));
const apple=buttons.find(b=>b.value==='Apple TV');assert.ok(apple);assert.doesNotMatch(apple.attributes,/\b(?:hidden|disabled)\b/);
const found=await request('/api/search?q=Severance'),show=found.items.find(f=>f.id==='ts320458'&&f.year===2022);assert.ok(show,'Exact 2022 Severance identity missing');
const parent=await request('/api/availability?'+new URLSearchParams({id:show.id,countries:countries.join(',')}));assert.equal(parent.id,show.id);
const app=createApp();app.run("current=film;dialog.showModal();availabilityStates.set(current.id,{id:current.id,results:data.results,mode:'subscription',running:false});",{film:show,data:parent,MARKETS:countries,MARKET_SOURCE:{checkedOn:'2026-12-16'},availabilityGroups,coverageSummary,scanAvailability,KIND_LABELS});
app.click({dataset:{provider:apple.value}});assert.equal(app.value('provider'),'Apple TV');
const detail=app.html('#availabilityPanel');assert.match(detail,/<option value="Apple TV" selected>/);assert.match(detail,/<section class="offer-group"><h4>Apple TV /);assert.doesNotMatch(detail,/<section class="offer-group"><h4>Apple TV Amazon Channel/);
const groups=availabilityGroups(parent.results,'Apple TV');assert.ok(groups.some(g=>g.kind==='subscription'));
const seasons=await request('/api/seasons?'+new URLSearchParams({id:show.id})),first=seasons.seasons.find(s=>s.number===1);assert.ok(first);
const season=await request('/api/availability/season?'+new URLSearchParams({id:show.id,season:first.id,countries:countries.join(',')}));assert.equal(season.id,first.id);assert.equal(season.showId,show.id);
app.run("seasonStates.set(current.id,{status:'ready',seasons:list.seasons});selectedSeasons.set(current.id,selected);availabilityStates.set(current.id+'|'+selected,{id:current.id,seasonId:selected,results:data.results,mode:'subscription',running:false});renderAvailability()",{list:seasons,selected:first.id,data:season});
assert.match(app.html('#availabilityPanel'),/<section class="offer-group"><h4>Apple TV /);
const movie=await request('/api/availability?'+new URLSearchParams({id:'tm8613',countries:countries.join(',')}));assert.equal(movie.id,'tm8613');
app.run("current=film;availabilityStates.set(current.id,{id:current.id,results:data.results,mode:'subscription',running:false});renderAvailability()",{film:{id:'tm8613',title:'Terminator 2: Judgment Day',type:'movie'},data:movie});
assert.doesNotMatch(app.html('#availabilityPanel'),/<h4>Apple TV Store/);
app.nodes.get('#offerMode').onchange({target:{value:'all'}});assert.match(app.html('#availabilityPanel'),/<h4>Apple TV Store <span>租借/);assert.match(app.html('#availabilityPanel'),/<h4>Apple TV Store <span>購買/);
const summarize=items=>items.map(g=>({provider:g.provider,kind:g.kind,countries:g.countries.map(c=>c.country),exampleOfficialURL:g.countries[0]?.offers[0]?.url}));
const report={checkedOn:new Date().toISOString(),api:origin,platformButtons:buttons.map(b=>b.value),sourceButtonVisibleAndEnabled:true,actualButtonDatasetPassedToClickHandler:apple.value,clickSelectedAppleTV:true,detailDropdownSelectedAppleTV:true,subscriptionExample:{title:show.englishTitle,id:show.id,groups:summarize(groups)},seasonExample:{showId:show.id,seasonId:first.id,number:first.number,groups:summarize(availabilityGroups(season.results,'Apple TV'))},storeExample:{title:'Terminator 2: Judgment Day',id:'tm8613',hiddenByDefault:true,groups:summarize(availabilityGroups(movie.results,'Apple TV','all'))},amazonChannelRemainsSeparate:true,verificationLimit:'HTML controls, app controller and live API checked. This is not a browser or physical iPhone test.'};
fs.writeFileSync(new URL('../tests/live-apple-tv-check.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({passed:true,platformButtons:report.platformButtons,clickSelectedAppleTV:true,subscriptionGroups:groups.length,seasonId:first.id,storeKinds:[...new Set(report.storeExample.groups.map(g=>g.kind))]}));
