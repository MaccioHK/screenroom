import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {fetchSeasons,fetchSeasonAvailability,seasonAvailabilityQuery,validateSeasonParams} from '../backend/seasons.js';
import {offerProvider} from '../backend/discovery.js';
import {detailAvailabilityKey,officialVerificationLinks,validateSeasonList} from '../season-model.js';
import {availabilityGroups,coverageSummary,scanAvailability,KIND_LABELS} from '../availability-model.js';
import {createApp,deferred,flush} from './app-harness.mjs';
const seasons=[{id:'tss64585',number:1,year:2016},{id:'tss232460',number:2,year:2026}];
const show={id:'ts42257',title:'信號',englishTitle:'Signal',englishTitleStatus:'ready',en:'시그널',year:2016,type:'drama',genres:[],ratings:{},desc:'Signal'};
const sourceSeason=(id,number,year)=>({id,content:{title:'Season '+number,seasonNumber:number,originalReleaseYear:year}});
const sourceOffer={standardWebURL:'https://play.hbomax.com/video/watch/signal-entry',monetizationType:'FLATRATE',package:{clearName:'HBO Max',shortName:'mxx'}};
const hbo={provider:'HBO Max',packageName:'HBO Max',kind:'subscription',url:sourceOffer.standardWebURL};
const result=(country,offers=[])=>({country,status:offers.length?'listed':'not_listed',offers});
const response=data=>Response.json(data);
function appWith(request){
 const app=createApp({request});app.run("current=film;dialog.showModal();",{film:show,MARKETS:['TW','HK'],MARKET_SOURCE:{checkedOn:'2026-12-07'},availabilityGroups,coverageSummary,scanAvailability,KIND_LABELS});return app;
}
test('Season catalogue retains both seasons even when no season-two platform data exists',async()=>{
 const data=await fetchSeasons(show.id,async(_url,opts)=>{assert.equal(JSON.parse(opts.body).variables.id,show.id);return response({data:{node:{id:show.id,totalSeasonCount:2,seasons:[sourceSeason('tss232460',2,2026),sourceSeason('tss64585',1,2016)]}}});});
 assert.deepEqual(data.seasons.map(s=>s.number),[1,2]);assert.equal(data.partial,false);assert.equal(data.totalSeasonCount,2);
});
test('Invalid/missing/duplicate season identities cannot silently manufacture a complete list',async()=>{
 const data=await fetchSeasons(show.id,async()=>response({data:{node:{id:show.id,totalSeasonCount:3,seasons:[sourceSeason('tss1',1,2016),sourceSeason('tss1',2,2026),sourceSeason('tss2',1,2016),sourceSeason('not-an-id',3,2027)]}}}));
 assert.equal(data.partial,true);assert.equal(data.seasons.length,1);
 assert.throws(()=>validateSeasonList({id:show.id,seasons:[seasons[0],seasons[0]]},show.id));
 assert.throws(()=>validateSeasonList({id:'ts9',seasons},show.id));
 await assert.rejects(fetchSeasons(show.id,async()=>response({data:{node:{id:'ts9',seasons:[]}}})),/核對/);
});
test('Season query validates show, season and supported country identities before network access',()=>{
 assert.throws(()=>validateSeasonParams('tm1','tss1',['TW']));assert.throws(()=>validateSeasonParams('ts1','ts1',['TW']));assert.throws(()=>validateSeasonParams('ts1','tss1',['ZZ']));assert.throws(()=>validateSeasonParams('ts1','tss1',['TW','TW']));
 const q=seasonAvailabilityQuery(show.id,'tss232460',['TW','HK']);assert.deepEqual(q.variables,{season:'tss232460'});assert.match(q.query,/show\{id\}/);assert.match(q.query,/c_HK:offers/);assert.equal((q.query.match(/\{/g)||[]).length,(q.query.match(/\}/g)||[]).length);
});
test('Show-level HBO supply is never copied into an empty second-season result',async()=>{
 const data=await fetchSeasonAvailability(show.id,'tss232460',['TW','HK'],async()=>response({data:{node:{id:'tss232460',show:{id:show.id},c_TW:[],c_HK:[]}}}));
 assert.equal(data.id,'tss232460');assert.equal(data.showId,show.id);assert.deepEqual(data.results,[result('TW'),result('HK')]);
});
test('Exact positive season offers are retained, with country errors distinct from no listing',async()=>{
 const data=await fetchSeasonAvailability(show.id,'tss64585',['TW','HK'],async()=>response({data:{node:{id:'tss64585',show:{id:show.id},c_TW:[sourceOffer],c_HK:null}},errors:[{path:['node','c_HK'],message:'temporary error'}]}));
 assert.equal(data.results[0].status,'listed');assert.equal(data.results[0].offers[0].provider,'HBO Max');assert.equal(data.results[1].status,'failed');
 for(const node of [{id:'tss9',show:{id:show.id}},{id:'tss64585',show:{id:'ts9'}}])await assert.rejects(fetchSeasonAvailability(show.id,'tss64585',['TW'],async()=>response({data:{node}})),/ID/);
});
test('Missing offer arrays and global source errors remain failures',async()=>{
 for(const body of [{data:{node:{id:'tss1',show:{id:show.id}}}},{data:{node:{id:'tss1',show:{id:show.id},c_TW:[]}},errors:[{message:'source error'}]}]){
  const data=await fetchSeasonAvailability(show.id,'tss1',['TW'],async()=>response(body));assert.equal(data.results[0].status,'failed');
 }
});
test('HBO Max and Max share a direct-service filter, while add-on subscriptions stay separate',()=>{
 for(const p of [{clearName:'Max'},{shortName:'mxx',clearName:'HBO Max'},{shortName:'hbm'}])assert.equal(offerProvider(p),'HBO Max');
 assert.equal(offerProvider({shortName:'hboc',clearName:'HBO Max Amazon Channel'}),'HBO Max Amazon Channel');
});
test('Official verification links are labelled entries, not selected-season availability evidence',()=>{
 const links=officialVerificationLinks([result('TW',[hbo]),result('HK',[hbo])]);assert.equal(links[0].kind,'show-entry');assert.deepEqual(links[0].countries,['TW','HK']);
 assert.deepEqual(officialVerificationLinks([],'HBO Max'),[{provider:'HBO Max',url:'https://www.hbomax.com/',countries:[],kind:'homepage'}]);
 assert.equal(officialVerificationLinks([],'Netflix').length,0);
 for(const url of ['javascript:alert(1)','https://hbomax.com.evil.test/','https://evil.test/','https://user:pass@hbomax.com/'])assert.equal(officialVerificationLinks([result('TW',[{...hbo,url}])],'HBO Max')[0].kind,'homepage');
 assert.equal(officialVerificationLinks([result('TW',[{...hbo,provider:'HBO Max Amazon Channel'}])])[0].kind,'homepage');
});
test('Show and season caches cannot collide',()=>{
 assert.notEqual(detailAvailabilityKey(show.id),detailAvailabilityKey(show.id,seasons[0].id));assert.notEqual(detailAvailabilityKey(show.id,seasons[0].id),detailAvailabilityKey(show.id,seasons[1].id));
});
test('Detail shows a season selector and explicit show-level scope before a season is chosen',async()=>{
 const app=appWith(async()=>({id:show.id,seasons,totalSeasonCount:2}));await app.run('ensureSeasons(current)');
 assert.match(app.html('#seasonsPanel'),/第 2 季／Season 2/);assert.match(app.html('#seasonsPanel'),/未代表每一季都有/);
 assert.equal(app.value("$('#seasonsPanel').hidden"),false);
});
test('Empty second-season data keeps HBO official entry visible without an HBO offer group',async()=>{
 const app=appWith(async url=>{const p=new URL(url,'https://test');return {id:p.searchParams.get('season')||show.id,showId:show.id,results:[result('TW'),result('HK')]};});
 app.run("availabilityStates.set(current.id,{id:current.id,results:parentResults,mode:'subscription'});seasonStates.set(current.id,{status:'ready',seasons:seasonList});selectedSeasons.set(current.id,'tss232460')",{parentResults:[result('TW',[hbo])],seasonList:seasons});
 await app.run('beginAvailability(current)');const html=app.html('#availabilityPanel');
 assert.match(html,/本季供應未確認/);assert.match(html,/play\.hbomax\.com/);assert.match(html,/未核實本季供應/);assert.doesNotMatch(html,/<section class="offer-group"><h4>HBO Max/);
 assert.equal(app.value("availabilityStates.get('ts42257').results[0].offers.length"),1);assert.equal(app.value("availabilityStates.get('ts42257|tss232460').results[0].offers.length"),0);
});
test('A positive season result appears in HBO filter; other-provider results do not',async()=>{
 const app=appWith(async()=>({id:'tss64585',showId:show.id,results:[result('TW',[hbo]),result('HK')]}));
 app.run("provider='HBO Max';selectedSeasons.set(current.id,'tss64585')");await app.run('beginAvailability(current)');
 assert.match(app.html('#availabilityPanel'),/<section class="offer-group"><h4>HBO Max/);
 app.run("provider='Netflix';renderAvailability()");assert.doesNotMatch(app.html('#availabilityPanel'),/<section class="offer-group"><h4>HBO Max/);
});
test('Late season-one responses cannot replace the selected season-two result',async()=>{
 const first=deferred(),app=appWith(async url=>{const p=new URL(url,'https://test');return p.searchParams.get('season')==='tss64585'?first.promise:{id:'tss232460',showId:show.id,results:[result('TW'),result('HK')]};});
 app.run("selectedSeasons.set(current.id,'tss64585')");const old=app.run('beginAvailability(current)');
 app.run("selectedSeasons.set(current.id,'tss232460')");await app.run('beginAvailability(current)');
 first.resolve({id:'tss64585',showId:show.id,results:[result('TW',[hbo]),result('HK',[hbo])]});await old;
 assert.match(app.html('#availabilityPanel'),/本季供應未確認/);assert.doesNotMatch(app.html('#availabilityPanel'),/<section class="offer-group"><h4>HBO Max/);
});
test('Refresh reloads the selected season and mismatched parent identities remain failed',async()=>{
 let calls=0,reload=false;const app=appWith(async(_url,opts)=>{calls++;reload=opts.cache==='reload';return {id:'tss232460',showId:'ts999',results:[result('TW',[hbo]),result('HK',[hbo])]};});
 app.run("selectedSeasons.set(current.id,'tss232460')");await app.run('beginAvailability(current)');assert.equal(app.value("availabilityStates.get('ts42257|tss232460').results[0].status"),'failed');
 await app.run('beginAvailability(current,{force:true})');assert.equal(calls,2);assert.equal(reload,true);
});
test('Movie details never request a season catalogue',async()=>{
 let calls=0;const app=appWith(async()=>{calls++;return {}});app.run("current={...current,id:'tm1',type:'movie'}");await app.run('ensureSeasons(current)');app.run('renderSeasonControls()');assert.equal(calls,0);assert.equal(app.value("$('#seasonsPanel').hidden"),true);
});
test('Season catalogue failures can retry without claiming a single season',async()=>{
 let calls=0;const app=appWith(async()=>{if(!calls++)throw Error('offline');return {id:show.id,seasons}});
 await app.run('ensureSeasons(current)');assert.match(app.html('#seasonsPanel'),/唔代表只有一季/);
 app.click({id:'retrySeasons'});await flush();assert.match(app.html('#seasonsPanel'),/第 2 季/);
});
test('A late catalogue for a different show cannot overwrite the open detail',async()=>{
 const wait=deferred();const app=appWith(async()=>wait.promise),job=app.run('ensureSeasons(current)');
 app.run("current={...current,id:'ts999'};seasonStates.set('ts999',{status:'ready',seasons:[{id:'tss99',number:9}]});renderSeasonControls()");
 wait.resolve({id:show.id,seasons});await job;assert.match(app.html('#seasonsPanel'),/第 9 季/);assert.doesNotMatch(app.html('#seasonsPanel'),/第 2 季/);
});
test('Compiled season endpoints preserve exact identity checks, no-store and GitHub CORS',async()=>{
 await import('../backend/build.mjs');const {default:worker}=await import('data:text/javascript;base64,'+fs.readFileSync('backend/dist/server/index.js').toString('base64')),original=globalThis.fetch;
 try{
  globalThis.fetch=async(_url,opts)=>{const {query}=JSON.parse(opts.body);return response({data:{node:query.includes('query Seasons(')?{id:show.id,totalSeasonCount:2,seasons:seasons.map(s=>sourceSeason(s.id,s.number,s.year))}:{id:'tss232460',show:{id:show.id},c_TW:[]}}});};
  const meta=await worker.fetch(new Request('https://local/api/seasons?id='+show.id));assert.equal(meta.status,200);assert.equal((await meta.json()).seasons.length,2);assert.equal(meta.headers.get('cache-control'),'no-store');assert.equal(meta.headers.get('access-control-allow-origin'),'https://macciohk.github.io');
  const availability=await worker.fetch(new Request('https://local/api/availability/season?id='+show.id+'&season=tss232460&countries=TW'));assert.equal(availability.status,200);assert.equal((await availability.json()).results[0].status,'not_listed');
  assert.equal((await worker.fetch(new Request('https://local/api/seasons?id=tm1'))).status,400);
  assert.equal((await worker.fetch(new Request('https://local/api/availability/season?id=ts1&season=tss232460&countries=TW'))).status,502);
 }finally{globalThis.fetch=original;}
});
