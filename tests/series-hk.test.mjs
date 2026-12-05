import {buildWatchGuide} from '../watch-order.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {findSeries,seriesMembers,resolveSeriesMembers,seriesSequenceComponents} from '../backend/series.js';import {searchTitles,SEARCH_MARKETS} from '../backend/discovery.js';
import {GENRES,matchesGenre,primaryRating} from '../filters.js';import {shuffle,interleave,escapeHTML} from '../catalog.js';import {mergeSeriesMembers,chronologicalSeries,seriesCounts} from '../series-model.js';
const database=JSON.parse(fs.readFileSync(new URL('./hk-series-source.json',import.meta.url),'utf8')).entities;
const godIds=['Q629847','Q3109670','Q4088982','Q702437','Q4911765'],pairIds=['Q766263','Q1353408'];
const claim=value=>({rank:'normal',mainsnak:{snaktype:'value',datavalue:{value}}});
const entity=(id,type,props={})=>({id,labels:{en:{value:id}},claims:{P31:[claim({id:type})],...Object.fromEntries(Object.entries(props).map(([p,values])=>[p,values.map(claim)]))}});
function mock({seeds=godIds,onQuery=()=>{},db=database,localReturn=false}={}){return async(url,options)=>{
 if(url.startsWith('https://apis.justwatch.com')){const {query,variables}=JSON.parse(options.body);const data=Object.fromEntries([...query.matchAll(/(m\d+_(?:TW|US|JP|HK)):popularTitles/g)].map(m=>[m[1],{edges:[]}]))
 ;if(localReturn){const local=variables.f0.searchQuery==='賭神2';data.m0_HK={edges:[{node:{id:local?'tm113120':'tm-wrong',objectType:'MOVIE',content:{title:'賭神2',originalTitle:'賭神2',originalReleaseYear:1994,externalIds:{imdbId:local?'tt0109683':'tt9999999',tmdbId:local?19503:999}}}}]};}return Response.json({data});}
 const p=new URL(url).searchParams;onQuery(p);
 if(p.get('action')==='wbsearchentities')return Response.json({search:seeds.map(id=>({id}))});
 if(p.get('action')==='wbgetentities')return Response.json({entities:Object.fromEntries(p.get('ids').split('|').map(id=>[id,db[id]||{id,missing:''}]))});
 const terms=[...p.get('srsearch').matchAll(/(P155|P156|P4969|P144)=(Q\d+)/g)];return Response.json({query:{search:Object.values(db).filter(e=>terms.some(([,p,id])=>(e.claims[p]||[]).some(c=>c.mainsnak.datavalue?.value?.id===id))).map(e=>({title:e.id}))}});
};}
test('賭神 resolves its core trilogy and two source-verified 賭俠 spin-offs without treating similar titles as members',async()=>{
 const source=mock({seeds:[...godIds,'Q16190548']});const result=await findSeries('賭神',source);assert.equal(result.requiresTitleChoice,false);assert.equal(result.candidates.length,1);assert.equal(result.candidates[0].id,godIds[0]);const members=await seriesMembers(godIds[0],0,source);assert.deepEqual(members.items.map(f=>f.seriesMemberId),godIds);assert.equal(members.partial,false);assert.equal(members.items.find(f=>f.seriesMemberId==='Q702437').seriesRole,'正傳續集');assert.equal(members.items.find(f=>f.seriesMemberId==='Q4911765').seriesRole,'前傳');assert.ok(members.items.every(f=>f.seriesEvidence.some(e=>e.property==='source'&&e.sourceUrl.startsWith('https://'))));
});
test('Chungking and Fallen Angels are bidirectional companion works with distributor proof, not invented sequels',async()=>{
 for(const id of pairIds){const result=await findSeries(database[id].labels.en.value,mock({seeds:[id]}));assert.equal(result.candidates[0].id,pairIds[0]);assert.equal(result.candidates[0].kind,'companion-works');}
 const members=await seriesMembers(pairIds[0],0,mock());assert.deepEqual(members.items.map(f=>f.seriesMemberId),pairIds);assert.ok(members.items.every(f=>f.seriesRole.includes('非正式續集')));assert.ok(members.items.every(f=>f.seriesEvidence.some(e=>e.sourceUrl==='https://www.janusfilms.com/films/1742'&&e.relation==='companion')));
});
test('Ambiguous Fallen Angels names require title/year selection before any relationship expansion',async()=>{
 let expansions=0;const source=mock({seeds:['Q1353408','Q16635665','Q16190548','Q2364157'],onQuery:p=>{if(p.get('action')==='query')expansions++;}});const result=await findSeries('墮落天使',source);assert.equal(result.requiresTitleChoice,true);assert.ok(result.titleChoices.some(t=>t.id==='Q1353408'&&t.year===1995&&t.country==='香港'));assert.deepEqual(result.candidates,[]);assert.equal(expansions,0);
 const selected=await findSeries('墮落天使',source,{titleId:'Q1353408'});assert.equal(selected.requiresTitleChoice,false);assert.equal(selected.candidates.length,1);assert.equal(selected.candidates[0].kind,'companion-works');
});
test('TV broadcast-slot P155/P156 sequences and film-to-TV sequences do not establish narrative membership',async()=>{
 const a=entity('Q990001','Q5398426',{P156:[{id:'Q990002'}]}),b=entity('Q990002','Q5398426',{P155:[{id:a.id}]}),c=entity('Q990003','Q11424',{P156:[{id:a.id}]});const db=Object.fromEntries([a,b,c].map(e=>[e.id,e]));assert.deepEqual((await seriesSequenceComponents([a,b,c],mock({db}))).components,[]);
 const jazz=await findSeries('墮落天使',mock({seeds:['Q16190548']}),{titleId:'Q16190548'});assert.deepEqual(jazz.candidates,[]);assert.equal(jazz.matchedTitles[0].id,'Q16190548');
});
test('The HK index and a local-title retry resolve 賭神2 only after exact ID verification',async()=>{
 const result=await resolveSeriesMembers(godIds[0],['Q702437'],mock({localReturn:true}));assert.equal(result.items[0].id,'tm113120');assert.equal(result.items[0].metadataStatus,'matched');assert.equal(result.items[0].seriesRole,'正傳續集');assert.ok(result.items[0].seriesEvidence.length);
});
test('Unresolved source-verified HK members remain present, and an unrelated title ID is rejected',async()=>{
 const result=await resolveSeriesMembers(godIds[0],godIds,mock());assert.equal(result.items.length,5);assert.ok(result.items.every(f=>f.metadataStatus==='unmatched'));
 await assert.rejects(resolveSeriesMembers(godIds[0],['Q766263'],mock()),/未能核實/);await assert.rejects(findSeries('墮落天使',mock(),{titleId:'bad-id'}),/無效/);
});
test('Ordinary title search includes Hong Kong without treating reference markets as viewing availability',async()=>{
 assert.ok(SEARCH_MARKETS.includes('HK'));let payload;const result=await searchTitles('賭神2',async(_url,opts)=>{payload=JSON.parse(opts.body);const data={};for(const m of payload.query.matchAll(/(p\d+):popularTitles\(country:([A-Z]+)/g))data[m[1]]={edges:m[2]==='HK'?[{node:{id:'tm113120',objectType:'MOVIE',content:{title:'賭神2',originalTitle:'賭神2',originalReleaseYear:1994}}}]:[]};return Response.json({data});});assert.match(payload.query,/country:HK/);assert.equal(result.items[0].id,'tm113120');assert.equal(result.items[0].availabilityState,'not_checked');assert.deepEqual(result.items[0].offers,[]);
});
function appContext(requestJSON=async()=>({candidates:[],matchedTitles:[]})){const nodes=new Map(),handlers={};const element=()=>({innerHTML:'',textContent:'',hidden:false,value:'',dataset:{},style:{},classList:{toggle(){},add(){},remove(){}},addEventListener(){},setAttribute(){},querySelector(){return null}});const document={querySelector:s=>{if(!nodes.has(s))nodes.set(s,element());return nodes.get(s)},querySelectorAll:()=>[],addEventListener:(event,fn)=>{handlers[event]=fn}};document.querySelector('#sort').value='default';const context=vm.createContext({document,console,Intl,URLSearchParams,AbortController,localStorage:{getItem:()=>null},setTimeout,clearTimeout,GENRES,matchesGenre,primaryRating,shuffle,interleave,esc:escapeHTML,legacy:[],mergeSeriesMembers,chronologicalSeries,seriesCounts,buildWatchGuide,requestJSON});vm.runInContext(fs.readFileSync('app.js','utf8').replace(/^import .*;\n/gm,'').replace(/startApp\(\);\s*$/,''),context);return {context,nodes,handlers};}
test('The title chooser, companion warning and standalone fallback render clear outcomes',()=>{
 const {context,nodes}=appContext();context.choices=[{id:'Q1353408',title:'墮落天使',originalTitle:'Fallen Angels',year:1995,type:'movie',country:'香港'}];vm.runInContext("query='墮落天使';seriesState={phase:'titles',titleChoices:choices};render();",context);assert.match(nodes.get('#seriesPanel').innerHTML,/1995/);assert.match(nodes.get('#seriesPanel').innerHTML,/data-series-title="Q1353408"/);vm.runInContext("seriesState={phase:'members',root:{kind:'companion-works',title:'重慶森林'},items:[]};render();",context);assert.match(nodes.get('#seriesPanel').innerHTML,/並非正式續集/);vm.runInContext("seriesState={phase:'choose',candidates:[],matchedTitles:choices};render();",context);assert.match(nodes.get('#seriesPanel').innerHTML,/已找到片名/);assert.match(nodes.get('#seriesPanel').innerHTML,/查看上面的片名結果/);
});
test('Selecting an ambiguous title sends its exact identity, and Series submit leaves the saved-list view',async()=>{
 const calls=[];const {context,nodes}=appContext(async(url)=>{calls.push(url);return {candidates:[],matchedTitles:[]}});vm.runInContext("query='墮落天使';",context);await vm.runInContext("loadSeries(false,'Q1353408')",context);assert.ok(calls[0].includes('title=Q1353408'));
 vm.runInContext("document.querySelector('#search').value='賭神';view='later';document.querySelector('#searchForm').onsubmit({preventDefault(){}});",context);assert.equal(vm.runInContext('view',context),'all');assert.ok(calls.some(url=>url.includes(encodeURIComponent('賭神'))));
});
test('Compiled routes accept title disambiguation and include the identity-bound relationship registry',async()=>{
 await import('../backend/build.mjs?hk-check');const {default:worker}=await import('../backend/dist/server/index.js?hk-check');const original=globalThis.fetch;globalThis.fetch=mock({seeds:['Q1353408','Q16190548']});try{const choice=await worker.fetch(new Request('https://local/api/series?q='+encodeURIComponent('墮落天使')));assert.equal((await choice.json()).requiresTitleChoice,true);const selected=await worker.fetch(new Request('https://local/api/series?q='+encodeURIComponent('墮落天使')+'&title=Q1353408'));assert.equal((await selected.json()).candidates[0].kind,'companion-works');const god=await worker.fetch(new Request('https://local/api/series/members?id=Q629847'));assert.equal((await god.json()).items.length,5);}finally{globalThis.fetch=original;}
});
