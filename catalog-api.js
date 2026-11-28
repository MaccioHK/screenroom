export async function requestJSON(url,options={},fetcher=fetch){
 const backend=globalThis.SCREENROOM_API_ORIGIN;
 const target=backend?new URL(url,backend).href:url;
 let response;
 try{response=await fetcher(target,{credentials:backend?'omit':'same-origin',...options});}
 catch(error){if(error.name==='AbortError')throw error;throw new Error('無法連接查詢服務，請檢查網路或稍後重試。');}
 if(response.status===404)throw new Error('查詢接口未提供。呢個開發版本需要配套 API；目前未部署到正式網站。');
 if(!(response.headers.get('content-type')||'').includes('application/json'))throw new Error(`查詢服務未能回傳資料（HTTP ${response.status}）。`);
 let data;try{data=await response.json();}catch{throw new Error('查詢服務回傳的資料不完整，請重試。');}
 if(!response.ok)throw new Error(data.error||`查詢服務發生錯誤（HTTP ${response.status}）。`);
 return data;
}
export async function requestCatalogue(url,options={},fetcher=fetch){const data=await requestJSON(url,options,fetcher);if(!data||!['movies','shows','trendingMovies','trendingShows'].every(key=>Array.isArray(data[key])))throw new Error('片單資料格式不完整，請重新載入。');return data;}
