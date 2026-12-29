// BTrade v1.1 — Node.js built-ins only. No npm packages, Python, or native builds.
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

const ROOT = __dirname;
const DIST = path.join(ROOT, "dist");
const PUBLIC = fs.existsSync(path.join(DIST, "index.html")) ? DIST : path.join(ROOT, "public");
const DATA_DIR = process.env.BTRADE_DATA_DIR || process.env.RENDER_DISK_PATH || ROOT;
fs.mkdirSync(DATA_DIR,{recursive:true});
const DATA_FILE = path.join(DATA_DIR, "btrade-data.json");
const PORT = Number(process.env.PORT || 3000);
let store = { nextId: 1, trades: [] };

try {
  if (fs.existsSync(DATA_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    if (parsed && Array.isArray(parsed.trades)) store = { nextId: parsed.nextId || 1, trades: parsed.trades };
  }
} catch (e) {
  console.error("Could not read btrade-data.json:", e.message);
  console.error("The original data file was left untouched. Fix or restore it before continuing.");
}
function persist() {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmp, DATA_FILE);
}
function send(res, status, data, type="application/json; charset=utf-8") {
  res.writeHead(status, {"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}
function readBody(req) {
  return new Promise((resolve,reject)=>{
    let raw=""; req.on("data",c=>{raw+=c;if(raw.length>1e6){reject(new Error("Request too large"));req.destroy();}});
    req.on("end",()=>{try{resolve(raw?JSON.parse(raw):{});}catch{reject(new Error("Invalid JSON"));}});
    req.on("error",reject);
  });
}
const FEEDS = [
  {name:"CNBC World",url:"https://www.cnbc.com/id/100727362/device/rss/rss.html",type:"World economy"},
  {name:"MarketWatch",url:"https://feeds.marketwatch.com/marketwatch/topstories/",type:"Markets"},
  {name:"Investing.com",url:"https://www.investing.com/rss/news_25.rss",type:"Forex & economy"}
];
let newsCache={at:0,items:[],errors:[]};
function unescapeXml(s=""){return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/\s+/g," ").trim();}
function tag(item,name){const re=new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`,"i");return item.match(re)?.[1]||"";}
async function loadFeed(feed){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
    const r=await fetch(feed.url,{signal:controller.signal,headers:{"User-Agent":"BTrade/1.1 (local personal journal)"}});
    if(!r.ok)throw new Error("HTTP "+r.status);
    const xml=await r.text();
    return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].slice(0,12).map(m=>{
      const x=m[1],link=tag(x,"link").trim()||((x.match(/<link[^>]*href=["']([^"']+)/i)||[])[1]||"");
      return {title:unescapeXml(tag(x,"title"))||"Untitled",link,source:feed.name,category:feed.type,publishedAt:unescapeXml(tag(x,"pubDate")||tag(x,"dc:date"))||null,summary:unescapeXml(tag(x,"description")||tag(x,"content:encoded")).slice(0,420)};
    });
  } finally {clearTimeout(timer);}
}

const CURRENCY_PAIRS = [
  "EURUSD","GBPUSD","USDJPY","USDCHF","USDCAD","AUDUSD","NZDUSD",
  "EURGBP","EURJPY","EURCHF","EURAUD","EURCAD","EURNZD",
  "GBPJPY","GBPCHF","GBPAUD","GBPCAD","GBPNZD",
  "AUDJPY","AUDCHF","AUDCAD","AUDNZD",
  "NZDJPY","NZDCHF","NZDCAD","CADJPY","CADCHF","CHFJPY"
];
function classifyNews(item){
  const text=(String(item.title||"")+" "+String(item.summary||"")).toLowerCase();
  const rules=[
    {keys:["fomc","federal reserve","fed rate","interest rate decision","rate decision","central bank"],score:5,impact:"CRITICAL",why:"Central-bank policy can reprice interest-rate expectations and currency yields.",effect:"The relevant currency may reprice and volatility may rise. Direction depends on the decision versus what markets already expect.",watch:"Policy statement, rate path, press conference and changes in market expectations.",currencies:["USD","EUR","GBP","JPY","CHF","CAD","AUD","NZD"]},
    {keys:["election","presidential vote","parliament","prime minister","president resign","government collapse","coalition","political crisis","snap election","congress","white house","tariff","trade war","sanctions","geopolitical","military escalation"],score:5,impact:"HIGH",why:"Political decisions and geopolitical shifts can change trade policy, fiscal expectations, sanctions exposure and global risk appetite.",effect:"Currencies may respond through safe-haven flows, trade expectations and repricing of economic policy. The direction depends on the confirmed policy details and what markets had already priced in.",watch:"Official government statements, enacted policy versus campaign rhetoric, implementation dates, diplomatic responses and cross-asset reaction.",currencies:["USD","EUR","GBP","JPY","CHF","CAD","AUD","NZD"]},
    {keys:["gold","bullion","xau","precious metal","gold price"],score:4,impact:"HIGH",why:"Gold often reacts to real yields, the US dollar, inflation expectations and safe-haven demand. Large moves can signal a shift in the same macro forces affecting major FX pairs.",effect:"A gold move may coincide with USD and safe-haven currency repricing, but gold and currencies do not have a fixed one-way relationship.",watch:"Gold spot/futures move, US real yields, broad USD direction and whether the catalyst is rates, inflation or geopolitical risk.",currencies:["USD","JPY","CHF","AUD","CAD"]},
    {keys:["dollar index","dxy","treasury yield","us bond yield","us debt","debt ceiling","federal budget","us government shutdown","us treasury"],score:5,impact:"HIGH",why:"US dollar liquidity, Treasury yields and fiscal credibility influence global funding conditions and the relative return on USD assets.",effect:"A sharp repricing in US yields or confidence can affect USD pairs and global risk sentiment; the reaction depends on the reason behind the move.",watch:"US Treasury yields, real yields, DXY, Fed expectations and official fiscal developments.",currencies:["USD","EUR","GBP","JPY","CHF","CAD","AUD","NZD"]},
    {keys:["inflation","consumer price index"," cpi","producer price","ppi","core prices"],score:5,impact:"HIGH",why:"Inflation data can change expectations for future monetary policy.",effect:"The reported currency may react as markets reassess the likely rate path; the surprise versus consensus is important.",watch:"Actual versus forecast, core inflation and revisions.",currencies:["USD","EUR","GBP","JPY","CHF","CAD","AUD","NZD"]},
    {keys:["nonfarm","payroll","unemployment","jobs report","employment"],score:5,impact:"HIGH",why:"Labour-market data influences growth expectations and central-bank decisions.",effect:"A material surprise may affect the relevant currency and broader risk sentiment.",watch:"Employment, wages, unemployment and revisions.",currencies:["USD","EUR","GBP","JPY","CAD","AUD","NZD"]},
    {keys:["war","sanction","military","conflict","attack","ceasefire","geopolitical"],score:5,impact:"HIGH",why:"Geopolitical developments can affect safe-haven demand, energy prices and risk appetite.",effect:"Safe-haven and commodity-linked currencies may react; direction depends on verified developments.",watch:"Official updates, escalation or de-escalation, and energy-market reaction.",currencies:["USD","JPY","CHF","CAD"]},
    {keys:["oil","crude","opec","energy supply"],score:4,impact:"HIGH",why:"Energy prices can influence inflation expectations and the terms of trade of energy-linked economies.",effect:"CAD and other commodity-linked currencies may be sensitive, alongside broader inflation expectations.",watch:"Brent and WTI prices, supply guidance and inventory data.",currencies:["CAD","USD"]},
    {keys:["gdp","gross domestic product","growth"],score:3,impact:"MEDIUM",why:"Growth data informs the relative strength of an economy.",effect:"A meaningful surprise may shift expectations for the affected currency.",watch:"Actual versus forecast, revisions and component details.",currencies:["USD","EUR","GBP","JPY","CAD","AUD","NZD"]},
    {keys:["retail sales","pmi","business activity","manufacturing"],score:2,impact:"MEDIUM",why:"Activity indicators provide a read on demand and economic momentum.",effect:"The currency response depends on the size of the surprise and the wider policy backdrop.",watch:"Actual versus forecast and whether the trend persists.",currencies:["USD","EUR","GBP","JPY","CAD","AUD","NZD"]}
  ];
  const match=rules.find(rule=>rule.keys.some(key=>text.includes(key)));
  return match||{score:1,impact:"LOW",why:"This headline may provide background context, but no major macro catalyst was detected from its wording.",effect:"Direct FX impact is unclear from the headline alone.",watch:"Review the original article and check whether it changes the macro outlook.",currencies:[]};
}
function rankPairs(strategy,news,events){
  const supported=["USD","EUR","GBP","JPY","CHF","CAD","AUD","NZD"],weights={};
  for(const event of events){
    const currency=String(event.currency||"").toUpperCase(),impact=String(event.impact||"").toUpperCase();
    if(supported.includes(currency))weights[currency]=(weights[currency]||0)+(impact==="HIGH"||impact==="CRITICAL"?22:impact==="MEDIUM"?11:3);
  }
  for(const item of news){
    const rating=classifyNews(item);
    for(const currency of rating.currencies)if(supported.includes(currency))weights[currency]=(weights[currency]||0)+rating.score*2;
  }
  const style=strategy.style||"trend",risk=strategy.risk||"moderate";
  const styleBoost={trend:4,breakout:6,mean:-2,fundamental:10}[style]??0;
  const riskAdjust={conservative:-4,moderate:0,high:4}[risk]??0;
  return CURRENCY_PAIRS.map(pair=>{
    const base=pair.slice(0,3),quote=pair.slice(3,6),baseWeight=weights[base]||0,quoteWeight=weights[quote]||0;
    const total=baseWeight+quoteWeight,score=Math.max(18,Math.min(94,Math.round(34+Math.min(55,Math.abs(baseWeight-quoteWeight)*.45+total*.18)+styleBoost+riskAdjust)));
    const bias=baseWeight-quoteWeight>8?"Positive":quoteWeight-baseWeight>8?"Negative":"Mixed / unclear";
    const volatility=total>=40?"Elevated event risk":total>=16?"Moderate event risk":"No major catalyst flagged";
    const catalyst=total?`${base}: ${baseWeight?"catalyst detected":"limited data"} · ${quote}: ${quoteWeight?"catalyst detected":"limited data"}`:"No material catalyst detected";
    return {pair,score,bias,volatility,catalyst,priority:score>=70?"Priority research":score>=50?"Monitor":"Low priority"};
  }).sort((a,b)=>b.score-a.score);
}
function buildReport(strategy,news,events){
  const now=Date.now(),upcoming=events.filter(event=>new Date(event.time).getTime()>=now-3600000&&new Date(event.time).getTime()<=now+7*86400000);
  const topNews=news.map(item=>({item,rating:classifyNews(item)})).filter(x=>x.rating.score>=3).sort((a,b)=>b.rating.score-a.rating.score).slice(0,5).map(x=>({
    title:x.item.title,source:x.item.source||"RSS",link:x.item.link||"",impact:x.rating.impact,why:x.rating.why,effect:x.rating.effect,watch:x.rating.watch,currencies:x.rating.currencies
  }));
  const exposure={};
  for(const item of news){
    const rating=classifyNews(item);
    for(const currency of rating.currencies){exposure[currency]??={score:0,reasons:[]};exposure[currency].score+=rating.score;exposure[currency].reasons.push(item.title);}
  }
  for(const event of upcoming){
    const currency=String(event.currency||"").toUpperCase();
    if(/^[A-Z]{3}$/.test(currency)){exposure[currency]??={score:0,reasons:[]};exposure[currency].score+=String(event.impact).toUpperCase()==="HIGH"?5:2;exposure[currency].reasons.push(event.title);}
  }
  const currencyImpact=Object.entries(exposure).sort((a,b)=>b[1].score-a[1].score).slice(0,5).map(([currency,value])=>({
    currency,level:value.score>=14?"HIGH":value.score>=6?"MEDIUM":"LOW",
    reason:[...new Set(value.reasons)].slice(0,3).join("; ")||"Limited information available.",
    pairs:CURRENCY_PAIRS.filter(pair=>pair.includes(currency)).slice(0,8)
  }));
  const summary=topNews.length
    ?`JARVIS identified ${topNews.length} material development(s). The strongest detected currency exposure is ${currencyImpact.slice(0,3).map(x=>x.currency).join(", ")||"not yet clear"}. Review event timing and original sources before interpreting market direction.`
    :"No high-priority development was detected in the currently available RSS headlines. This does not mean the market is event-free.";
  return {summary,topNews,currencyImpact,limitations:`Profile: ${strategy.style||"trend following"} / ${strategy.session||"ANY"} session / ${strategy.risk||"moderate"} risk. Pair rankings are macro research-priority estimates based on the available RSS headlines and supplied calendar feed. ${upcoming.length} calendar item(s) fall within the next seven days. This version has no live FX prices, technical indicators, verified consensus estimates or licensed live economic calendar; it cannot identify technical setups or reliably predict direction.`};
}
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".ico":"image/x-icon",".woff":"font/woff",".woff2":"font/woff2",".webp":"image/webp",".mjs":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8",".txt":"text/plain; charset=utf-8"};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,"http://localhost");
  try{
    if(req.method==="GET"&&url.pathname==="/api/health")return send(res,200,{ok:true,version:"3.0.0",storage:"JSON file",dependencies:[]});
    if(req.method==="GET"&&url.pathname==="/api/trades")return send(res,200,store.trades.slice().sort((a,b)=>new Date(b.opened_at)-new Date(a.opened_at)));
    if(req.method==="POST"&&url.pathname==="/api/trades/restore"){
      const body=await readBody(req),incoming=Array.isArray(body.trades)?body.trades:[];
      if(store.trades.length)return send(res,409,{error:"Restore is only allowed when server trade storage is empty."});
      if(incoming.length>50000)return send(res,413,{error:"Too many trade records."});
      const restored=[];
      for(const raw of incoming){
        const pair=String(raw.pair||"").toUpperCase().replace(/[^A-Z0-9_]/g,"").slice(0,12),position=String(raw.position||"").toUpperCase(),pnl=Number(raw.pnl);
        if(!/^[A-Z0-9]{6,8}$/.test(pair)||!["LONG","SHORT"].includes(position)||!Number.isFinite(pnl)||!raw.opened_at||!raw.session)continue;
        const id=Number.isSafeInteger(Number(raw.id))&&Number(raw.id)>0?Number(raw.id):store.nextId++;
        restored.push({...raw,id,pair,position,pnl,notes:String(raw.notes||"").slice(0,2000)});
      }
      store.trades=restored;store.nextId=Math.max(1,...restored.map(t=>Number(t.id)+1));persist();
      return send(res,200,{restored:restored.length});
    }
    if(req.method==="POST"&&url.pathname==="/api/trades"){
      const t=await readBody(req),pair=String(t.pair||"").toUpperCase().replace(/[^A-Z0-9_]/g,"").slice(0,12),position=String(t.position||"").toUpperCase(),pnl=Number(t.pnl);
      if(!/^[A-Z0-9]{6,8}$/.test(pair)||!["LONG","SHORT"].includes(position)||!Number.isFinite(pnl)||!t.opened_at||!t.session)return send(res,400,{error:"Invalid trade. Check pair, position, PnL, date and session."});
      const trade={id:store.nextId++,pair,position,pnl,entry_price:t.entry_price===""||t.entry_price==null?null:Number(t.entry_price),exit_price:t.exit_price===""||t.exit_price==null?null:Number(t.exit_price),lot_size:t.lot_size===""||t.lot_size==null?null:Number(t.lot_size),notes:String(t.notes||"").slice(0,2000),opened_at:String(t.opened_at),closed_at:t.closed_at?String(t.closed_at):null,timezone:String(t.timezone||"UTC").slice(0,80),session:String(t.session).slice(0,30),created_at:new Date().toISOString()};
      store.trades.push(trade);persist();return send(res,201,trade);
    }
    if(req.method==="DELETE"&&url.pathname.startsWith("/api/trades/")){
      const id=Number(url.pathname.split("/").pop()),before=store.trades.length;store.trades=store.trades.filter(t=>t.id!==id);const deleted=store.trades.length<before;if(deleted)persist();return send(res,200,{deleted});
    }
    if(req.method==="GET"&&url.pathname==="/api/news"){
      if(Date.now()-newsCache.at<300000&&newsCache.items.length)return send(res,200,{items:newsCache.items,errors:newsCache.errors,cached:true});
      const results=await Promise.allSettled(FEEDS.map(loadFeed)),items=[],errors=[];
      results.forEach((r,i)=>r.status==="fulfilled"?items.push(...r.value):errors.push(`${FEEDS[i].name}: feed unavailable`));
      items.forEach(item=>{item.importanceScore=classifyNews(item).score;});items.sort((a,b)=>(b.importanceScore-a.importanceScore)||new Date(b.publishedAt||0)-new Date(a.publishedAt||0));newsCache={at:Date.now(),items:items.slice(0,35),errors};return send(res,200,{items:newsCache.items,errors,cached:false});
    }
    if(req.method==="GET"&&url.pathname==="/api/calendar"){
      return send(res,200,{provider:"TradingView Economic Calendar widget",live:true,events:[],note:"Calendar is rendered directly from the external TradingView widget; no fabricated placeholder events are returned by this API."});
    }
    if(req.method==="POST"&&url.pathname==="/api/jarvis/analyze"){
      const body=await readBody(req),strategy=body.strategy||{},news=Array.isArray(body.news)?body.news:[],events=Array.isArray(body.events)?body.events:[];
      return send(res,200,{mode:"Macro prioritization",report:buildReport(strategy,news,events),opportunities:rankPairs(strategy,news,events)});
    }
    if(req.method==="GET"){
      let pathname=decodeURIComponent(url.pathname);if(pathname==="/")pathname="/index.html";
      const file=path.resolve(PUBLIC,"."+pathname);
      if(!file.startsWith(PUBLIC+path.sep)&&file!==PUBLIC)return send(res,403,{error:"Forbidden"});
      if(!fs.existsSync(file)||!fs.statSync(file).isFile())return send(res,404,{error:"Not found"});
      return send(res,200,fs.readFileSync(file),mime[path.extname(file)]||"application/octet-stream");
    }
    send(res,405,{error:"Method not allowed"});
  }catch(e){console.error(e);send(res,500,{error:e.message||"Server error"});}
});
server.listen(PORT,()=>console.log(`BTrade v3.0 running at http://localhost:${PORT}`));
