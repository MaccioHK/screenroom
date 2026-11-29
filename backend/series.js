import {normalize} from './api.js';
const SERIES_WIKI_API='https://www.wikidata.org/w/api.php';
const SERIES_ROOT_TYPES=new Set(['Q196600','Q24856']);
const SERIES_FILM_TYPES=new Set(['Q11424','Q202866','Q1261214','Q506240']);
const SERIES_TV_TYPES=new Set(['Q5398426','Q117467246','Q581714','Q1259759']);
const SERIES_EXCLUDED_TYPES=new Set(['Q7889','Q3464665','Q21191270']);
const SERIES_MEDIA_QUERY='haswbstatement:P4947|P4983|P31=Q11424|P31=Q202866|P31=Q5398426|P31=Q117467246|P31=Q581714|P31=Q1259759|P31=Q1261214|P31=Q506240';
const seriesSequenceCache=new Map();
export const VERIFIED_SERIES_SUPPLEMENTS=[{rootId:'Q620588',memberId:'Q125996495',sourceUrl:'https://www.netflix.com/tudum/articles/terminator-anime-release-date-photos-news',sourceTitle:'Netflix: TERMINATOR ZERO is part of the Terminator universe',checkedOn:'2026-11-28'}];
export function seriesValues(entity,property){return (entity?.claims?.[property]||[]).filter(c=>c.rank!=='deprecated'&&c.mainsnak?.snaktype==='value').map(c=>c.mainsnak.datavalue?.value).filter(v=>v!==undefined);}
const seriesIds=(e,p)=>seriesValues(e,p).map(v=>v?.id).filter(Boolean);
function seriesLabel(e){return e.labels?.['zh-hant']?.value||e.labels?.zh?.value||e.labels?.en?.value||e.labels?.mul?.value||e.id;}
function seriesOriginalTitle(e){return seriesValues(e,'P1476').find(v=>v.language==='en')?.text||e.labels?.en?.value||e.labels?.mul?.value||seriesValues(e,'P1476')[0]?.text||seriesLabel(e);}
export function seriesMemberKind(e){const types=seriesIds(e,'P31');if(types.some(t=>SERIES_EXCLUDED_TYPES.has(t)))return null;if(types.some(t=>SERIES_TV_TYPES.has(t))||seriesValues(e,'P4983').some(x=>/^\d+$/.test(String(x))))return 'drama';if(types.some(t=>SERIES_FILM_TYPES.has(t))||seriesValues(e,'P4947').some(x=>/^\d+$/.test(String(x))))return 'movie';return null;}
export function seriesIsTVSpecial(e){return seriesIds(e,'P31').includes('Q1261214');}
function seriesIsTVSeries(e){return !seriesIsTVSpecial(e)&&seriesMemberKind(e)==='drama';}
function seriesOutgoingClaims(e){const properties=['P155','P156',...(seriesIsTVSeries(e)?['P4969']:[]),...(seriesIsTVSpecial(e)?['P144']:[])];return properties.flatMap(property=>seriesIds(e,property).map(target=>({owner:e.id,property,target})));}
function seriesGraphEdges(entities){const known=new Map(entities.map(e=>[e.id,e]));return entities.flatMap(seriesOutgoingClaims).filter(edge=>known.has(edge.target)&&edge.owner!==edge.target&&seriesMemberKind(known.get(edge.target))&&(edge.property!=='P144'||seriesIsTVSeries(known.get(edge.target))));}
export function seriesIsRoot(e){return seriesIds(e,'P31').some(t=>SERIES_ROOT_TYPES.has(t));}
export function seriesEvidence(entity,scope){
 if(['sequel-chain','related-works'].includes(scope.kind))return seriesGraphEdges(scope.entities).filter(e=>e.owner===entity.id||e.target===entity.id).map(e=>({property:e.property,target:e.target,edgeFrom:e.owner,edgeTo:e.target,sourceUrl:'https://www.wikidata.org/wiki/'+e.owner+'#'+e.property}));
 const supplement=VERIFIED_SERIES_SUPPLEMENTS.find(s=>s.rootId===scope.root.id&&s.memberId===entity.id);
 if(supplement)return [{property:'official',target:scope.root.id,sourceUrl:supplement.sourceUrl,label:supplement.sourceTitle,checkedOn:supplement.checkedOn}];
 const evidence=[];
 for(const property of ['P8345','P179','P361'])for(const target of seriesIds(entity,property))if(scope.ids.includes(target))evidence.push({property,target,sourceUrl:'https://www.wikidata.org/wiki/'+entity.id+'#'+property,via:target===scope.root.id?null:'https://www.wikidata.org/wiki/'+scope.root.id+'#P527'});
 for(const container of scope.entities)if(seriesIds(container,'P527').includes(entity.id))evidence.push({property:'P527',target:container.id,sourceUrl:'https://www.wikidata.org/wiki/'+container.id+'#P527'});
 return evidence;
}
const seriesSourceCache=new Map();
async function seriesWiki(params,fetcher){const key=JSON.stringify(params);const cached=seriesSourceCache.get(key);if(cached&&Date.now()-cached.time<900000)return cached.data;const response=await fetcher(SERIES_WIKI_API+'?'+new URLSearchParams({format:'json',...params}),{headers:{'User-Agent':'Screenroom/1.0 (https://github.com/MaccioHK/screenroom)'},signal:AbortSignal.timeout(18000)});if(response.status===429){const error=new Error('系列資料來源繁忙，請約 '+(response.headers.get('retry-after')||'60')+' 秒後重試。');error.name='SeriesRateLimitError';error.retryAfter=response.headers.get('retry-after')||'60';throw error;}if(!response.ok)throw Error('系列關係資料來源暫時無法連線（HTTP '+response.status+'）');const data=await response.json();if(data.error)throw Error('系列關係查詢失敗');if(seriesSourceCache.size>=64)seriesSourceCache.delete(seriesSourceCache.keys().next().value);seriesSourceCache.set(key,{time:Date.now(),data});return data;}
async function seriesEntities(ids,fetcher){const unique=[...new Set(ids)].filter(q=>/^Q\d+$/.test(q)),entities={};for(let i=0;i<unique.length;i+=50){const data=await seriesWiki({action:'wbgetentities',ids:unique.slice(i,i+50).join('|'),props:'labels|descriptions|claims',languages:'en|mul|zh-hant|zh'},fetcher);for(const [id,e] of Object.entries(data.entities||{}))if(!('missing' in e))entities[id]=e;}return entities;}
function seriesYear(entity){const dates=[...seriesValues(entity,'P577'),...seriesValues(entity,'P580')].map(d=>Number(String(d?.time||'').slice(1,5))).filter(n=>n>1800&&n<2200);return dates.length?Math.min(...dates):null;}
function seriesSequenceSort(a,b){return (seriesYear(a)??9999)-(seriesYear(b)??9999)||a.id.localeCompare(b.id,undefined,{numeric:true});}
export async function seriesSequenceComponents(seedEntities,fetcher=fetch){
 const seeds=seedEntities.filter(e=>seriesMemberKind(e)&&!seriesIsRoot(e));if(!seeds.length)return {components:[],partial:false};
 const provided=new Map(seeds.map(e=>[e.id,e])),known=new Map(),examined=new Set();let frontier=[...provided.keys()],partial=false;
 // Both direct and inverse claims are required: a last instalment or special may have no outgoing link.
 // Limits are explicit; a bounded traversal never claims that its result is exhaustive.
 for(let round=0;frontier.length&&round<8;round++){
  const remaining=100-examined.size,batch=frontier.filter(id=>!examined.has(id)).slice(0,remaining);if(batch.length<frontier.length)partial=true;if(!batch.length){partial=true;break;}
  const loaded=await seriesEntities(batch.filter(id=>!provided.has(id)),fetcher);const current=[];
  for(const id of batch){examined.add(id);const entity=provided.get(id)||loaded[id];if(entity&&seriesMemberKind(entity)&&!seriesIsRoot(entity)){known.set(id,entity);current.push(entity);}}
  if(!current.length){frontier=[];break;}
  const terms=current.flatMap(e=>['P155','P156','P4969',...(seriesIsTVSeries(e)?['P144']:[])].map(p=>p+'='+e.id));
  const inverse=await seriesWiki({action:'query',list:'search',srsearch:'haswbstatement:'+terms.join('|')+' '+SERIES_MEDIA_QUERY,srnamespace:'0',srlimit:'50',sroffset:'0'},fetcher);
  if(inverse.continue?.sroffset!==undefined)partial=true;
  frontier=[...new Set([...current.flatMap(e=>seriesOutgoingClaims(e).map(claim=>claim.target)),...(inverse.query?.search||[]).map(e=>e.title)])].filter(id=>/^Q\d+$/.test(id)&&!examined.has(id));
 }
 if(frontier.length)partial=true;
 const adjacent=new Map([...known.keys()].map(id=>[id,new Set()]));
 const edges=seriesGraphEdges([...known.values()]);for(const {owner,target} of edges){adjacent.get(owner).add(target);adjacent.get(target).add(owner);}
 const visited=new Set(),components=[];
 for(const seed of seeds){if(visited.has(seed.id)||!known.has(seed.id))continue;const queue=[seed.id],members=[];visited.add(seed.id);while(queue.length){const id=queue.shift();members.push(known.get(id));for(const target of adjacent.get(id))if(!visited.has(target)){visited.add(target);queue.push(target);}}if(members.length<2)continue;members.sort(seriesSequenceSort);const memberIds=new Set(members.map(e=>e.id));const kind=edges.some(e=>memberIds.has(e.owner)&&memberIds.has(e.target)&&['P4969','P144'].includes(e.property))?'related-works':'sequel-chain';const component={entities:members,partial,kind};components.push(component);if(!partial)for(const entity of members){if(seriesSequenceCache.size>=64)seriesSequenceCache.delete(seriesSequenceCache.keys().next().value);seriesSequenceCache.set(entity.id,{time:Date.now(),component});}}
 return {components,partial};
}
export async function findSeries(q,fetcher=fetch){
 if(typeof q!=='string'||!q.trim()||q.length>100)throw Error('請輸入系列或作品名稱');
 const searches=await Promise.allSettled(['en','zh'].map(language=>seriesWiki({action:'wbsearchentities',search:q.trim(),language,limit:'20',type:'item'},fetcher)));
 const rate=searches.find(r=>r.status==='rejected'&&r.reason?.name==='SeriesRateLimitError');if(rate)throw rate.reason;
 const ids=searches.flatMap(r=>r.status==='fulfilled'?(r.value.search||[]).map(e=>e.id):[]);if(!searches.some(s=>s.status==='fulfilled'))throw Error('系列搜尋暫時失敗，請重試');
 const items=await seriesEntities(ids,fetcher),extra=[];
 for(const e of Object.values(items))if(!seriesIsRoot(e)&&seriesMemberKind(e))extra.push(...seriesIds(e,'P8345'),...seriesIds(e,'P179'),...seriesIds(e,'P361'));
 Object.assign(items,await seriesEntities(extra,fetcher));let roots=Object.values(items).filter(seriesIsRoot);
 roots=roots.filter(e=>!roots.some(parent=>parent.id!==e.id&&seriesIds(parent,'P527').includes(e.id)));roots.sort((a,b)=>Number(seriesIds(b,'P31').includes('Q196600'))-Number(seriesIds(a,'P31').includes('Q196600')));
 let candidates=roots.map(e=>({id:e.id,title:seriesLabel(e),originalTitle:seriesOriginalTitle(e),description:e.descriptions?.['zh-hant']?.value||e.descriptions?.en?.value||'',kind:seriesIds(e,'P31').includes('Q196600')?'franchise':'film-series',sourceUrl:'https://www.wikidata.org/wiki/'+e.id})),partial=searches.some(s=>s.status==='rejected');
 if(!candidates.length){const sequence=await seriesSequenceComponents(Object.values(items),fetcher);partial=partial||sequence.partial;candidates=sequence.components.map(component=>{const anchor=component.entities[0];return {id:anchor.id,title:seriesLabel(anchor)+(component.kind==='related-works'?' · 相關影視作品':' · 前後作系列'),originalTitle:seriesOriginalTitle(anchor),description:'已核實 '+component.entities.length+' 部影視作品的'+(component.kind==='related-works'?'前後作、衍生劇／特備節目關係':' P155／P156 前作與續作關係')+'；不是獨立影視宇宙項目。',kind:component.kind,sourceUrl:'https://www.wikidata.org/wiki/'+anchor.id};});}
 return {query:q.trim(),candidates,source:'Wikidata structured franchise / sequel / derivative relationships',partial};
}
async function seriesSettled(items,fn){const results=new Array(items.length);let next=0,rateLimit=null;await Promise.all(Array.from({length:Math.min(2,items.length)},async()=>{while(next<items.length){const i=next++;if(rateLimit){results[i]={status:'rejected',reason:rateLimit};continue;}try{results[i]={status:'fulfilled',value:await fn(items[i])};}catch(reason){if(reason.name==='SeriesRateLimitError')rateLimit=reason;results[i]={status:'rejected',reason};}}}));if(rateLimit)throw rateLimit;return results;}
async function seriesScope(rootId,fetcher){
 if(!/^Q\d{1,12}$/.test(rootId))throw Error('無效的系列 ID');const data=await seriesEntities([rootId],fetcher),root=data[rootId];if(!root)throw Error('未能核實為影視系列，沒有採用相似片名作替代');
 if(!seriesIsRoot(root)){
  if(!seriesMemberKind(root))throw Error('未能核實為影視系列，沒有採用相似片名作替代');
  const cached=seriesSequenceCache.get(rootId);const result=cached&&Date.now()-cached.time<900000?{components:[cached.component]}:await seriesSequenceComponents([root],fetcher);const component=result.components.find(c=>c.entities.some(e=>e.id===rootId));
  if(!component)throw Error('未能核實前作／續作關係，沒有採用相似片名作替代');
  return {root,kind:component.kind,ids:component.entities.map(e=>e.id),entities:component.entities,scopeTruncated:component.partial};
 }
 const children=seriesIds(root,'P527').slice(0,100),parts=await seriesEntities(children,fetcher),containers=Object.values(parts).filter(seriesIsRoot);if(containers.length>5)throw Error('這個系列包含太多子系列，請先選擇較具體的系列');return {root,kind:'franchise',ids:[rootId,...containers.map(e=>e.id)],entities:[root,...containers],direct:parts,scopeTruncated:seriesIds(root,'P527').length>100};
}
function seriesRootSummary(scope){return {id:scope.root.id,title:seriesLabel(scope.root)+(scope.kind==='related-works'?' · 相關影視作品':scope.kind==='sequel-chain'?' · 前後作系列':''),originalTitle:seriesOriginalTitle(scope.root),kind:scope.kind,sourceUrl:'https://www.wikidata.org/wiki/'+scope.root.id};}
function seriesSkeleton(entity,scope){const type=seriesMemberKind(entity),evidence=seriesEvidence(entity,scope);if(!type||!evidence.length)return null;const imdb=seriesValues(entity,'P345').find(v=>/^tt\d+$/.test(v))||null;const tmdbMovie=seriesValues(entity,'P4947').find(v=>/^\d+$/.test(String(v)))||null,tmdbTV=seriesValues(entity,'P4983').find(v=>/^\d+$/.test(String(v)))||null;return {id:'series-'+entity.id,title:seriesLabel(entity),en:seriesOriginalTitle(entity),year:seriesYear(entity),type,poster:null,desc:entity.descriptions?.['zh-hant']?.value||entity.descriptions?.en?.value||'已核實的系列成員。',genres:[],ageCertification:null,ratings:{},offers:[],country:null,metadataCountry:null,sourceURL:'https://www.wikidata.org/wiki/'+entity.id,seriesMemberId:entity.id,seriesRootId:scope.root.id,seriesEvidence:evidence,seriesSpecial:seriesIsTVSpecial(entity),seriesRole:seriesIsTVSpecial(entity)?'電視特備節目':type==='drama'?'劇集／動畫系列':(['sequel-chain','related-works'].includes(scope.kind)||seriesIds(entity,'P179').some(id=>scope.ids.includes(id)))?'系列電影':'電影／短片／特別作品',imdbId:imdb,tmdbMovieId:tmdbMovie?String(tmdbMovie):null,tmdbTVId:tmdbTV?String(tmdbTV):null,metadataStatus:'pending'};}
export async function seriesMembers(rootId,page=0,fetcher=fetch){if(!Number.isInteger(page)||page<0||page>20)throw Error('無效的系列分頁');const scope=await seriesScope(rootId,fetcher);if(['sequel-chain','related-works'].includes(scope.kind))return {root:seriesRootSummary(scope),items:page===0?scope.entities.map(e=>seriesSkeleton(e,scope)).filter(Boolean).sort((a,b)=>(a.year??9999)-(b.year??9999)||a.en.localeCompare(b.en)):[],page,nextPage:null,partial:scope.scopeTruncated,failedQueries:0,checkedAt:new Date().toISOString(),note:'根據已核實的前後作或衍生劇／特備節目關係連結；不代表同一故事時間線或完整影視宇宙。'};const relationTerms=scope.ids.flatMap(id=>['P8345','P179','P361'].map(property=>property+'='+id));const queries=[{search:'haswbstatement:'+relationTerms.join('|')+' '+SERIES_MEDIA_QUERY}];
 const settled=await seriesSettled(queries,q=>seriesWiki({action:'query',list:'search',srsearch:q.search,srnamespace:'0',srlimit:'50',sroffset:String(page*50)},fetcher));const found=[];let more=false;const failures=[];
 settled.forEach((r,i)=>{if(r.status==='rejected'){failures.push(queries[i]);return;}found.push(...(r.value.query?.search||[]).map(e=>e.title));if(r.value.continue?.sroffset!==undefined)more=true;});
 const direct=page===0?scope.entities.flatMap(e=>seriesIds(e,'P527')):[];const supplements=page===0?VERIFIED_SERIES_SUPPLEMENTS.filter(s=>s.rootId===rootId).map(s=>s.memberId):[];const entities=await seriesEntities([...found,...direct,...supplements],fetcher);
 const items=Object.values(entities).map(e=>seriesSkeleton(e,scope)).filter(Boolean).sort((a,b)=>(a.year??9999)-(b.year??9999)||a.en.localeCompare(b.en));return {root:seriesRootSummary(scope),items,page,nextPage:more&&page<20?page+1:null,partial:!!failures.length||scope.scopeTruncated||more&&page===20,failedQueries:failures.length,checkedAt:new Date().toISOString(),note:'只列出有結構化系列關係或官方來源補充的影視作品；資料可能仍有遺漏，並非故事時間線排序。'};}
const SERIES_RESOLVE_FIELDS=`id objectType content(country:TW,language:zh){title originalTitle originalReleaseYear posterUrl shortDescription fullPath ageCertification genres{shortName} scoring{imdbScore imdbVotes tmdbScore} externalIds{imdbId tmdbId}}`;
export function exactSeriesMatch(node,member){const expected=member.type==='movie'?'MOVIE':'SHOW';if(node.objectType!==expected)return false;const ids=node.content?.externalIds||{};return !!(member.imdbId&&ids.imdbId===member.imdbId||member.type==='movie'&&member.tmdbMovieId&&String(ids.tmdbId)===member.tmdbMovieId||member.type==='drama'&&member.tmdbTVId&&String(ids.tmdbId)===member.tmdbTVId);}
export async function resolveSeriesMembers(rootId,memberIds,fetcher=fetch){if(!Array.isArray(memberIds)||!memberIds.length||memberIds.length>8||new Set(memberIds).size!==memberIds.length||memberIds.some(id=>!/^Q\d{1,12}$/.test(id)))throw Error('每批最多核對 8 部系列作品');const scope=await seriesScope(rootId,fetcher);const entities=await seriesEntities(memberIds,fetcher);const members=memberIds.map(id=>entities[id]?seriesSkeleton(entities[id],scope):null);if(members.some(x=>!x))throw Error('部分作品未能核實屬於所選系列，未採用結果');
 const definitions=members.map((_,i)=>`$f${i}:TitleFilter!`).join(',');const query=`query SeriesMetadata(${definitions}){${members.flatMap((_,i)=>['TW','US','JP'].map(country=>`m${i}_${country}:popularTitles(country:${country},first:15,sortBy:POPULAR,filter:$f${i}){edges{node{${SERIES_RESOLVE_FIELDS}}}}`)).join('\n')}}`;const variables=Object.fromEntries(members.map((m,i)=>['f'+i,{searchQuery:m.en}]));
 const response=await fetcher('https://apis.justwatch.com/graphql',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(25000)});if(!response.ok)throw Error('系列串流資料暫時無法核對');const body=await response.json();if(!body.data)throw Error('未能取得系列串流對應資料');
 return {rootId,items:members.map((m,i)=>{const sections=['TW','US','JP'].map(country=>body.data['m'+i+'_'+country]);const candidates=sections.flatMap(s=>(s?.edges||[]).map(e=>e.node)).filter(n=>exactSeriesMatch(n,m));if(!candidates.length)return {...m,metadataStatus:sections.some(Boolean)?'unmatched':'failed'};const node=candidates[0],f=normalize(node,'TW');return {...f,offers:[],country:null,metadataCountry:'TW',seriesMemberId:m.seriesMemberId,seriesRootId:rootId,seriesEvidence:m.seriesEvidence,seriesRole:m.seriesRole,seriesSpecial:m.seriesSpecial,metadataStatus:'matched',identityMatch:node.content.externalIds.imdbId===m.imdbId?'IMDb ID':'TMDB ID + movie/series type'};}),checkedAt:new Date().toISOString()};}
