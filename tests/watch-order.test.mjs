import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildWatchGuide} from '../watch-order.js';
import {createApp} from './app-harness.mjs';

const fixture=JSON.parse(fs.readFileSync(new URL('./live-series-check.json',import.meta.url))).terminator;
const items=fixture.members.map(f=>({id:f.justwatchId||'series-'+f.wikidataId,seriesMemberId:f.wikidataId,title:f.title,en:f.title,englishTitle:f.title,year:f.year,type:f.type,metadataStatus:f.metadataStatus,seriesEvidence:f.evidence,genres:['act'],ratings:{IMDb:{score:f.year/300,votes:100}}}));
const main=['Q162255','Q170564','Q29054009','Q191543','Q15140437','Q39072454'];
const root={...fixture.root,kind:'franchise'};
function renderApp(extra=''){
 const app=createApp();app.run("query='Terminator 2';seriesState={phase:'members',root:fixtureRoot,items:fixtureItems,nextPage:null};catalog={movies:[],shows:[],trendingMovies:[],trendingShows:[]};"+extra+';render();',{fixtureRoot:root,fixtureItems:items});return app;
}
test('Terminator 2 has position two in exactly six theatrical releases, not an interleaved ten-work list',()=>{
 const guide=buildWatchGuide(root,[...items].reverse());
 assert.deepEqual(guide.steps.map(s=>s.memberId),main);
 assert.deepEqual(guide.steps.map(s=>s.number),[1,2,3,4,5,6]);
 assert.equal(guide.steps[1].englishTitle,'Terminator 2: Judgment Day');
 assert.deepEqual(guide.steps.map(s=>s.year),[1984,1991,2003,2009,2015,2019]);
 assert.equal(guide.extras.length,4);assert.equal(guide.incomplete,false);
 assert.deepEqual(buildWatchGuide({...root,id:'Q98063049'},items).steps.map(s=>s.memberId),main);
});
test('Distinct T3/Salvation and Dark Fate paths are explicit, with independent reset guidance',()=>{
 const guide=buildWatchGuide(root,items);
 assert.deepEqual(guide.branches[0].ids,[main[0],main[1],main[2],main[3]]);
 assert.deepEqual(guide.branches[1].ids,[main[0],main[1],main[5]]);
 assert.deepEqual(guide.branches[2].ids,[main[4]]);
 assert.match(guide.note,/唔係一條連續時間線/);assert.equal(guide.sources.length,2);
});
test('Profile selection uses verified root IDs, never a similar franchise title',()=>{
 const other=buildWatchGuide({id:'Q999999',title:'Terminator'},items);
 assert.equal(other.kind,'release');assert.equal(other.branches.length,0);assert.equal(other.steps.length,10);
 assert.equal(buildWatchGuide(root,[]),null);
});
test('Missing source members retain their fixed editorial positions and cannot manufacture a playback identity',()=>{
 const missing=items.filter(f=>f.seriesMemberId!==main[2]);
 const guide=buildWatchGuide(root,missing);
 assert.equal(guide.incomplete,true);assert.equal(guide.steps[2].film,null);assert.equal(guide.steps[3].number,4);
 const app=renderApp('seriesState.items=fixtureItems.filter(f=>f.seriesMemberId!=="Q29054009")');
 const html=app.html('#seriesPanel');assert.match(html,/尚未載入此成員，不能查平台/);
 assert.match(html,/<li value="3">.*watch-step-missing/);assert.doesNotMatch(html,/data-open="tm137143"/);
});
test('Guide opens existing canonical details and keeps unresolved verified extras without pretending they stream',()=>{
 const app=renderApp(),html=app.html('#seriesPanel');
 assert.match(html,/data-open="tm8613"/);assert.match(html,/T2-3D: Battle Across Time/);
 assert.match(html,/data-open="series-Q728267"/);assert.match(html,/不佔六部電影編號/);
 assert.match(app.html('#seriesContent'),/串流資料未對應/);
});
test('Card year/rating sorts cannot reverse the numbered viewing guide',()=>{
 const app=renderApp();const before=app.html('#seriesPanel').match(/<ol class="watch-order-list">.*?<\/ol>/)[0];
 for(const sort of ['new','rating']){
  app.run("$('#sort').value=nextSort;render();",{nextSort:sort});
  assert.equal(app.html('#seriesPanel').match(/<ol class="watch-order-list">.*?<\/ol>/)[0],before);
 }
 assert.equal(app.value('seriesFilteredItems()[0].seriesMemberId'),'Q125996495');
});
test('Genre and Drama filters keep original step numbers, with an explicit reset to see the full guide',()=>{
 const app=renderApp("seriesState.items=fixtureItems.map(f=>({...f,genres:f.seriesMemberId==='Q170564'?['cmy']:['act']}));selectedGenre='comedy'");
 let html=app.html('#seriesPanel');assert.match(html,/<li value="2">/);assert.doesNotMatch(html,/<li value="1">/);assert.match(html,/目前顯示 1 \/ 6/);
 app.run("selectedGenre='all';view='drama';render();");html=app.html('#seriesPanel');assert.doesNotMatch(html,/<li value="\d">/);assert.match(html,/Terminator Zero/);
 app.click({id:'seriesShowAll'});assert.match(app.html('#seriesPanel'),/<li value="6">/);
});
test('Lucky selection changes visible members, not their guide positions',()=>{
 const app=renderApp("view='lucky-movie';lucky.seriesMovie=['Q39072454','Q170564']");
 const html=app.html('#seriesPanel');assert.match(html,/<li value="2">/);assert.match(html,/<li value="6">/);assert.doesNotMatch(html,/<li value="1">/);
 assert.ok(html.indexOf('<li value="2">')<html.indexOf('<li value="6">'));
});
test('Hidden member preferences do not silently remove a viewing step or overwrite saved state',()=>{
 const app=renderApp("library.tm8613={status:'hidden',film:fixtureItems.find(f=>f.id==='tm8613')}");
 assert.match(app.html('#seriesPanel'),/data-open="tm8613"/);assert.equal(app.value('library.tm8613.status'),'hidden');
});
test('General series use release years; ties and missing years are not passed off as story chronology',()=>{
 const guide=buildWatchGuide({id:'Q42',sourceUrl:'https://www.wikidata.org/wiki/Q42'},[
  {seriesMemberId:'Q1',year:2000,en:'B'}, {seriesMemberId:'Q2',year:null,en:'Unknown'},
  {seriesMemberId:'Q3',year:1990,en:'Earlier'}, {seriesMemberId:'Q4',year:2000,en:'A'}
 ]);
 assert.deepEqual(guide.steps.map(s=>s.memberId),['Q3','Q4','Q1']);assert.equal(guide.steps[1].sameYear,true);
 assert.equal(guide.extras[0].seriesMemberId,'Q2');assert.match(guide.note,/並非已核實的故事時間線/);
 assert.equal(buildWatchGuide({kind:'companion-works'},items).note.includes('並非續集順序'),true);
});
test('Partial membership and additional pages warn before presenting a complete viewing order',()=>{
 const app=renderApp('seriesState.partial=true;seriesState.nextPage=1');assert.match(app.html('#seriesPanel'),/成員資料尚未齊/);
 assert.match(app.html('#seriesPanel'),/載入其餘成員/);
});
test('Viewing guide is escaped and stays out of name-only, loading and saved-list states',()=>{
 const app=renderApp("seriesState.items=fixtureItems.map(f=>f.seriesMemberId==='Q170564'?{...f,title:'<img onerror=bad>'}:f)");
 assert.match(app.html('#seriesPanel'),/&lt;img onerror=bad&gt;/);assert.doesNotMatch(app.html('#seriesPanel'),/<img onerror=bad>/);
 app.run("seriesState={phase:'loading'};render();");assert.doesNotMatch(app.html('#seriesPanel'),/watch-order-list/);
 app.run("view='later';render();");assert.equal(app.value("$('#seriesResults').hidden"),true);
});
