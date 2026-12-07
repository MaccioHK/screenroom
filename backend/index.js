import {fetchEnglishTitles,validateEnglishTitleIds} from './titles.js';
import {fetchSeasons,fetchSeasonAvailability,validateSeasonParams} from './seasons.js';
import {findSeries,seriesMembers,resolveSeriesMembers} from './series.js';
import {searchTitles,fetchAvailability,validateAvailability} from './discovery.js';
import {parseParams, fetchCatalogue} from './api.js';
const origin='https://macciohk.github.io';
const headers={'content-type':'application/json; charset=utf-8','access-control-allow-origin':origin,'access-control-allow-methods':'GET, OPTIONS','vary':'Origin','cache-control':'no-store'};
export default {async fetch(request){
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='GET')return Response.json({error:'Method not allowed'},{status:405,headers});
 const url=new URL(request.url);
 if(url.pathname==='/')return Response.json({service:'Screenroom regional catalogue API',status:'ok'},{headers});
 if(url.pathname==='/api/series'){
  try{return Response.json(await findSeries(url.searchParams.get('q')||'',fetch,{titleId:url.searchParams.get('title')}),{headers});}catch(e){return Response.json({error:e.message},{status:e.name==='SeriesRateLimitError'?429:502,headers:e.retryAfter?{...headers,'retry-after':e.retryAfter}:headers});}
 }
 if(url.pathname==='/api/series/members'){
  try{return Response.json(await seriesMembers(url.searchParams.get('id')||'',Number(url.searchParams.get('page')||'0')),{headers});}catch(e){return Response.json({error:e.message},{status:e.name==='SeriesRateLimitError'?429:502,headers:e.retryAfter?{...headers,'retry-after':e.retryAfter}:headers});}
 }
 if(url.pathname==='/api/series/resolve'){
  try{return Response.json(await resolveSeriesMembers(url.searchParams.get('id')||'',(url.searchParams.get('members')||'').split(',')),{headers});}catch(e){return Response.json({error:e.message},{status:e.name==='SeriesRateLimitError'?429:502,headers:e.retryAfter?{...headers,'retry-after':e.retryAfter}:headers});}
 }
 if(url.pathname==='/api/titles/english'){
  const ids=(url.searchParams.get('ids')||'').split(',');try{validateEnglishTitleIds(ids);}catch(e){return Response.json({error:e.message},{status:400,headers});}
  try{return Response.json(await fetchEnglishTitles(ids),{headers});}catch(e){return Response.json({error:e.message},{status:502,headers});}
 }
 if(url.pathname==='/api/search'){
  try{return Response.json(await searchTitles((url.searchParams.get('q')||'').trim()),{headers});}catch(e){return Response.json({error:e.message},{status:502,headers});}
 }
 if(url.pathname==='/api/seasons'){
  const id=url.searchParams.get('id')||'';try{validateSeasonParams(id);}catch(e){return Response.json({error:e.message},{status:400,headers});}
  try{return Response.json(await fetchSeasons(id),{headers});}catch(e){return Response.json({error:e.message},{status:502,headers});}
 }
 if(url.pathname==='/api/availability/season'){
  const id=url.searchParams.get('id')||'',seasonId=url.searchParams.get('season')||'',countries=(url.searchParams.get('countries')||'').split(',');
  try{validateSeasonParams(id,seasonId,countries);}catch(e){return Response.json({error:e.message},{status:400,headers});}
  try{return Response.json(await fetchSeasonAvailability(id,seasonId,countries),{headers});}catch(e){return Response.json({error:e.message},{status:502,headers});}
 }
 if(url.pathname==='/api/availability'){
  const id=url.searchParams.get('id')||'',countries=(url.searchParams.get('countries')||'').split(',');
  try{validateAvailability(id,countries);}catch(e){return Response.json({error:e.message},{status:400,headers});}
  try{return Response.json(await fetchAvailability(id,countries),{headers});}catch(e){return Response.json({error:e.message},{status:502,headers});}
 }
 if(url.pathname!=='/api/catalog')return Response.json({error:'Not found'},{status:404,headers});
 try{let params;try{params=parseParams(url)}catch(e){return Response.json({error:e.message},{status:400,headers})}
 const data=await fetchCatalogue(params);return Response.json(data,{headers});
 }catch(e){return Response.json({error:e.message||'無法取得榜單'},{status:502,headers})}
}};
