import {buildWatchGuide} from '../watch-order.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {findSeries,seriesMembers,resolveSeriesMembers,seriesSequenceComponents,seriesMemberKind} from '../backend/series.js';
import {GENRES,matchesGenre,primaryRating} from '../filters.js';import {shuffle,interleave,escapeHTML} from '../catalog.js';import {mergeSeriesMembers,chronologicalSeries,seriesCounts} from '../series-model.js';
const fixture=JSON.parse(fs.readFileSync(new URL('./friends-special-source.json',import.meta.url),'utf8'));const database=fixture.entities,ids=['Q79784','Q319817','Q106639064'];
const claim=value=>({rank:'normal',mainsnak:{snaktype:'value',datavalue:{value}}});
function entity(id,type,props={}){return {id,labels:{en:{value:id}},claims:{P31:[claim({id:type})],...Object.fromEntries(Object.entries(props).map(([p,values])=>[p,values.map(claim)]))}};}
function mock(db,{seeds=[ids[0]],hits=[]}={}){return async(url,options)=>{
 if(url.startsWith('https://apis.justwatch.com')){const {query}=JSON.parse(options.body);const data=Object.fromEntries([...query.matchAll(/(m\d+_(?:TW|US|JP)):popularTitles/g)].map(m=>[m[1],{edges:[]}]))
 ;for(const key of Object.keys(data))if(key.endsWith('_US'))data[key]={edges:[{node:{id:'tm1042385',objectType:'MOVIE',content:{title:'Friends: The Reunion',originalTitle:'Friends: The Reunion',originalReleaseYear:2021,externalIds:{imdbId:'tt11337862',tmdbId:691179}}}}]};return Response.json({data});}
 const p=new URL(url).searchParams;
 if(p.get('action')==='wbsearchentities')return Response.json({search:seeds.map(id=>({id}))});
 if(p.get('action')==='wbgetentities')return Response.json({entities:Object.fromEntries(p.get('ids').split('|').map(id=>[id,db[id]||{id,missing:''}]))});
 const terms=[...p.get('srsearch').matchAll(/(P155|P156|P4969|P144)=(Q\d+)/g)];const found=Object.values(db).filter(e=>terms.some(([,prop,id])=>(e.claims[prop]||[]).some(c=>c.mainsnak.datavalue?.value?.id===id))).map(e=>e.id);
 return Response.json({query:{search:[...new Set([...found,...hits])].map(title=>({title}))}});
};}
test('Real Friends and Reunion identities resolve to one verified group containing the original, spin-off and TV special',async()=>{
 for(const [q,seeds] of [['Friends',[ids[0]]],['Friends: The Reunion',[ids[2]]]]){const result=await findSeries(q,mock(database,{seeds}));assert.equal(result.candidates.length,1);assert.equal(result.candidates[0].id,ids[0]);assert.equal(result.candidates[0].kind,'related-works');assert.equal(result.partial,false);}
 const members=await seriesMembers(ids[0],0,mock(database));assert.deepEqual(members.items.map(f=>f.seriesMemberId),ids);const special=members.items[2];assert.equal(special.seriesSpecial,true);assert.equal(special.seriesRole,'電視特備節目');assert.equal(special.type,'movie');assert.ok(special.seriesEvidence.some(e=>e.property==='P4969'));assert.ok(special.seriesEvidence.some(e=>e.property==='P144'));
});
test('The special retains exact movie identity, source proof and special-program label after metadata resolution',async()=>{
 const result=await resolveSeriesMembers(ids[0],[ids[2]],mock(database));const special=result.items[0];assert.equal(special.id,'tm1042385');assert.equal(special.metadataStatus,'matched');assert.equal(special.seriesSpecial,true);assert.equal(special.seriesRole,'電視特備節目');assert.ok(special.seriesEvidence.every(e=>e.sourceUrl.includes('wikidata.org')));
});
test('An inverse-only based-on claim from an explicitly typed special to a TV series is enough',async()=>{
 const parent=entity('Q980001','Q5398426'),special=entity('Q980002','Q1261214',{P144:[{id:parent.id}]});const db={[parent.id]:parent,[special.id]:special};const result=await seriesSequenceComponents([parent],mock(db));assert.equal(seriesMemberKind(special),'movie');assert.equal(result.components.length,1);assert.equal(result.components[0].kind,'related-works');assert.equal(result.components[0].entities.length,2);
});
test('Names, shared cast and a special merely about the series do not establish membership',async()=>{
 const parent=entity('Q981001','Q5398426',{P161:[{id:'Q5'}]}),special=entity('Q981002','Q1261214',{P921:[{id:parent.id}],P161:[{id:'Q5'}]});const db={[parent.id]:parent,[special.id]:special};const result=await seriesSequenceComponents([parent,special],mock(db,{hits:[special.id]}));assert.deepEqual(result.components,[]);
});
test('Based-on links between ordinary films, or a special based on a film, cannot use the TV exception',async()=>{
 const movie=entity('Q982001','Q11424',{P4969:[{id:'Q982002'}]}),special=entity('Q982002','Q1261214',{P144:[{id:movie.id}]}),adaptation=entity('Q982003','Q11424',{P144:[{id:movie.id}]});const db=Object.fromEntries([movie,special,adaptation].map(e=>[e.id,e]));assert.deepEqual((await seriesSequenceComponents([movie,special,adaptation],mock(db))).components,[]);
});
test('Deprecated derivative claims and derivative games cannot bridge to other works',async()=>{
 const parent=entity('Q983001','Q5398426',{P4969:[{id:'Q983002'},{id:'Q983003'}]});parent.claims.P4969[0].rank='deprecated';const special=entity('Q983002','Q1261214'),game=entity('Q983003','Q7889',{P156:[{id:'Q983004'}]}),other=entity('Q983004','Q11424');const db=Object.fromEntries([parent,special,game,other].map(e=>[e.id,e]));assert.deepEqual((await seriesSequenceComponents([parent],mock(db,{hits:[special.id]}))).components,[]);
});
test('Series ALL renders the reunion as a special, while the Drama view explains movie-indexed specials',async()=>{
 const nodes=new Map();const element=()=>({innerHTML:'',textContent:'',hidden:false,value:'',dataset:{},style:{},classList:{toggle(){},add(){},remove(){}},addEventListener(){},setAttribute(){},querySelector(){return null}});const document={querySelector:s=>{if(!nodes.has(s))nodes.set(s,element());return nodes.get(s)},querySelectorAll:()=>[],addEventListener(){}};document.querySelector('#sort').value='default';const members=(await seriesMembers(ids[0],0,mock(database))).items;
 const context=vm.createContext({document,console,Intl,localStorage:{getItem:()=>null},setTimeout,clearTimeout,GENRES,matchesGenre,primaryRating,shuffle,interleave,esc:escapeHTML,legacy:[],mergeSeriesMembers,chronologicalSeries,seriesCounts,buildWatchGuide,fixtureItems:members});const source=fs.readFileSync('app.js','utf8').replace(/^import .*;\n/gm,'').replace(/startApp\(\);\s*$/,'');vm.runInContext(source,context);vm.runInContext("query='Friends';seriesState={phase:'members',root:{id:'Q79784',title:'Friends',kind:'related-works'},items:fixtureItems,nextPage:null};syncSeriesLibrary();render();",context);assert.match(nodes.get('#seriesContent').innerHTML,/Friends: The Reunion/);assert.match(nodes.get('#seriesContent').innerHTML,/電視特備節目/);assert.match(nodes.get('#seriesPanel').innerHTML,/特備節目/);vm.runInContext("view='drama';render();",context);assert.match(nodes.get('#viewNote').textContent,/揀 ALL/);
});
test('Compiled API routes retain the special in members and in exact-ID streaming metadata resolution',async()=>{
 await import('../backend/build.mjs?special-check');const {default:worker}=await import('../backend/dist/server/index.js?special-check');const original=globalThis.fetch;globalThis.fetch=mock(database);
 try{const r=await worker.fetch(new Request('https://local/api/series?q=Friends'));assert.equal(r.status,200);assert.equal((await r.json()).candidates[0].kind,'related-works');const m=await worker.fetch(new Request('https://local/api/series/members?id=Q79784'));assert.ok((await m.json()).items.some(f=>f.seriesMemberId===ids[2]&&f.seriesSpecial));const d=await worker.fetch(new Request('https://local/api/series/resolve?id=Q79784&members=Q106639064'));assert.equal((await d.json()).items[0].id,'tm1042385');}finally{globalThis.fetch=original;}
});
