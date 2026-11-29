import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {findSeries,seriesMembers,resolveSeriesMembers,seriesSequenceComponents,seriesValues} from '../backend/series.js';
const source=JSON.parse(fs.readFileSync(new URL('./fight-back-to-school-source.json',import.meta.url),'utf8'));
const base=source.entities, schoolIds=['Q3071625','Q13634557','Q1015816'];
const claim=value=>({rank:'normal',mainsnak:{snaktype:'value',datavalue:{value}}});
function film(id,title,props={}){return {id,labels:{en:{value:title}},claims:{P31:[claim({id:'Q11424'})],...Object.fromEntries(Object.entries(props).map(([key,values])=>[key,values.map(claim)]))}};}
function mockSource(database,{queryIds,staleHits=[],onQuery=()=>{}}={}){return async(url,options)=>{
 if(url.startsWith('https://apis.justwatch.com')){const {query}=JSON.parse(options.body);return Response.json({data:Object.fromEntries([...query.matchAll(/(m\d+_(?:TW|US|JP)):popularTitles/g)].map(m=>[m[1],{edges:[]}]))});}
 const p=new URL(url).searchParams;onQuery(p);
 if(p.get('action')==='wbsearchentities')return Response.json({search:queryIds.map(id=>({id}))});
 if(p.get('action')==='wbgetentities')return Response.json({entities:Object.fromEntries(p.get('ids').split('|').map(id=>[id,database[id]||{id,missing:''}]))});
 const terms=[...p.get('srsearch').matchAll(/(P155|P156)=(Q\d+)/g)];
 const hits=Object.values(database).filter(e=>terms.some(([,property,id])=>(e.claims?.[property]||[]).some(c=>c.mainsnak.datavalue?.value?.id===id))).map(e=>e.id);
 return Response.json({query:{search:[...new Set([...hits,...staleHits])].map(title=>({title}))}});
};}
test('Real Chinese film identities resolve the same verified trilogy from any of its three titles',async()=>{
 for(const [index,q] of ['逃學威龍','逃學威龍2','逃學威龍3之龍過雞年'].entries()){
  const result=await findSeries(q,mockSource(base,{queryIds:[schoolIds[index]]}));
  assert.equal(result.partial,false);assert.equal(result.candidates.length,1);
  assert.equal(result.candidates[0].id,schoolIds[0]);assert.equal(result.candidates[0].kind,'sequel-chain');
 }
 const result=await seriesMembers(schoolIds[0],0,mockSource(base));
 assert.deepEqual(result.items.map(f=>f.seriesMemberId),schoolIds);assert.deepEqual(result.items.map(f=>f.year),[1991,1992,1993]);
 assert.ok(result.items.every(f=>f.seriesEvidence.length&&f.seriesEvidence.every(e=>['P155','P156'].includes(e.property))));
 assert.equal(result.root.kind,'sequel-chain');assert.equal(result.partial,false);
});
test('One-way links are followed backwards from the last instalment, with evidence from the claim owner',async()=>{
 const first=film('Q910001','First',{P156:[{id:'Q910002'}]});const second=film('Q910002','Differently Named Sequel');
 const result=await findSeries('last-instalment-fixture',mockSource({[first.id]:first,[second.id]:second},{queryIds:[second.id]}));
 assert.equal(result.candidates.length,1);
 const members=await seriesMembers(result.candidates[0].id,0,mockSource({[first.id]:first,[second.id]:second}));
 assert.equal(members.items.length,2);const evidence=members.items.find(f=>f.seriesMemberId===second.id).seriesEvidence[0];
 assert.equal(evidence.edgeFrom,first.id);assert.equal(evidence.edgeTo,second.id);assert.equal(evidence.sourceUrl,'https://www.wikidata.org/wiki/Q910001#P156');
});
test('Similar names, stale/deprecated index hits and game bridges do not become trilogy members',async()=>{
 const first=film('Q920001','Series Film',{P156:[{id:'Q920002'},{id:'Q920004'}]});const second=film('Q920002','Actual Sequel');
 const stale=film('Q920003','Series Film 3',{P155:[{id:first.id}]});stale.claims.P155[0].rank='deprecated';
 const game=film('Q920004','Video Game',{P156:[{id:'Q920005'}]});game.claims.P31=[claim({id:'Q7889'})];
 const unrelated=film('Q920005','Series Film 4');
 const database=Object.fromEntries([first,second,stale,game,unrelated].map(e=>[e.id,e]));
 const graph=await seriesSequenceComponents([first],mockSource(database,{staleHits:[stale.id,unrelated.id]}));
 assert.equal(graph.components.length,1);assert.deepEqual(graph.components[0].entities.map(e=>e.id),[first.id,second.id]);
});
test('An adaptation or shared cast with no sequel edge cannot create a Series option',async()=>{
 const standalone=film('Q930001','Same Name',{P144:[{id:'Q930002'}],P161:[{id:'Q5'}]}),other=film('Q930002','Same Name II',{P161:[{id:'Q5'}]});
 const result=await findSeries('standalone-fixture',mockSource({[standalone.id]:standalone,[other.id]:other},{queryIds:[standalone.id,other.id]}));
 assert.deepEqual(result.candidates,[]);
});
test('Cycles terminate, and distinct sequel components remain separate choices',async()=>{
 const a=film('Q940001','A',{P156:[{id:'Q940002'}]}),b=film('Q940002','B',{P155:[{id:a.id}],P156:[{id:a.id}]}),c=film('Q940003','C',{P156:[{id:'Q940004'}]}),d=film('Q940004','D');
 const result=await findSeries('two-series-fixture',mockSource(Object.fromEntries([a,b,c,d].map(e=>[e.id,e])),{queryIds:[a.id,c.id]}));
 assert.equal(result.requiresTitleChoice,true);assert.deepEqual(result.titleChoices.map(c=>c.id),[a.id,c.id]);const graph=await seriesSequenceComponents([a,c],mockSource(Object.fromEntries([a,b,c,d].map(e=>[e.id,e]))));assert.equal(graph.components.length,2);assert.deepEqual(graph.components.map(g=>g.entities.map(e=>e.id)),[[a.id,b.id],[c.id,d.id]]);
});
test('Traversal bounds produce partial coverage instead of silently claiming a complete series',async()=>{
 const entities=Array.from({length:22},(_,i)=>film('Q'+(950001+i),'Film '+i,i<21?{P156:[{id:'Q'+(950002+i)}]}:{}));
 const result=await seriesSequenceComponents([entities[0]],mockSource(Object.fromEntries(entities.map(e=>[e.id,e]))));
 assert.equal(result.partial,true);assert.equal(result.components.length,1);assert.ok(result.components[0].entities.length<22);
});
test('A source rate limit during sequel discovery is surfaced and stops the traversal',async()=>{
 const seed=film('Q960001','Rate-limited Film');let calls=0;
 await assert.rejects(seriesSequenceComponents([seed],async()=>{calls++;return new Response('',{status:429,headers:{'retry-after':'15'}})}),e=>e.name==='SeriesRateLimitError'&&e.retryAfter==='15');
 assert.equal(calls,1);
});
test('Unresolved sequel members remain present, and an unrelated ID cannot enter metadata resolution',async()=>{
 const fetcher=mockSource({...base,Q970001:film('Q970001','逃學威龍4')});
 const result=await resolveSeriesMembers(schoolIds[0],schoolIds,fetcher);
 assert.equal(result.items.length,3);assert.ok(result.items.every(f=>f.metadataStatus==='unmatched'&&f.seriesEvidence.length));
 await assert.rejects(resolveSeriesMembers(schoolIds[0],['Q970001'],fetcher),/未能核實/);
});
test('Compiled production routes support Chinese sequel discovery, members and unresolved resolution',async()=>{
 await import('../backend/build.mjs?sequel-route-build');
 const {default:worker}=await import('../backend/dist/server/index.js?sequel-route-check');const original=globalThis.fetch;
 globalThis.fetch=mockSource(base,{queryIds:[schoolIds[1]]});
 try{
  const search=await worker.fetch(new Request('https://local/api/series?q='+encodeURIComponent('逃學威龍2')));assert.equal(search.status,200);assert.equal((await search.json()).candidates[0].id,schoolIds[0]);
  const members=await worker.fetch(new Request('https://local/api/series/members?id='+schoolIds[0]));assert.equal(members.status,200);assert.equal((await members.json()).items.length,3);
  const resolved=await worker.fetch(new Request('https://local/api/series/resolve?id='+schoolIds[0]+'&members='+schoolIds.join(',')));assert.equal(resolved.status,200);assert.equal((await resolved.json()).items.length,3);
 }finally{globalThis.fetch=original;}
});
