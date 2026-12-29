import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, CalendarDays, ChartNoAxesCombined,
  ChevronDown, CircleHelp, Command, Download, ExternalLink, FileText, Filter,
  Gauge, LayoutDashboard, Menu, MoreHorizontal, Newspaper, Plus, RefreshCw,
  Search, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, TrendingUp,
  Upload, Wallet, X, Zap
} from 'lucide-react';
import { ParticleAgent, type ParticleAgentState } from './components/ParticleAgent';
import CosmicIntro from './components/CosmicIntro';
import PlasmaWeb from './components/PlasmaWeb';

type Trade = {
  id: number; pair: string; position: 'LONG'|'SHORT'; pnl: number; entry_price?: number|null;
  exit_price?: number|null; lot_size?: number|null; notes?: string; opened_at: string;
  closed_at?: string|null; timezone?: string; session: string;
};
type NewsItem = { title: string; link: string; source: string; category: string; publishedAt?: string; summary?: string; importanceScore?: number };
type Page = 'overview'|'journal'|'analytics'|'calendar'|'pnlcalendar'|'news'|'watch'|'jarvis';
const NAV: {id:Page;label:string;icon:any;group:string}[] = [
  {id:'overview',label:'Overview',icon:LayoutDashboard,group:'Workspace'},
  {id:'journal',label:'Trade journal',icon:FileText,group:'Workspace'},
  {id:'analytics',label:'Analytics',icon:ChartNoAxesCombined,group:'Workspace'},
  {id:'calendar',label:'Economic calendar',icon:CalendarDays,group:'Markets'},
  {id:'pnlcalendar',label:'PnL Calendar',icon:CalendarDays,group:'Workspace'},
  {id:'news',label:'Market news',icon:Newspaper,group:'Markets'},
  {id:'watch',label:'High-impact watch',icon:Activity,group:'Markets'},
  {id:'jarvis',label:'JARVIS',icon:Sparkles,group:'Intelligence'}
];
const money = (n:number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const dateLabel = (s:string) => { const d=new Date(s); return Number.isNaN(d.getTime())?'—':d.toLocaleString([], {month:'short',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}); };

const DB_NAME='btrade-local', DB_VERSION=1, STORE_NAME='trades';
function openTradeDB():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in window)){reject(new Error('IndexedDB is unavailable in this browser.'));return;}
    const request=indexedDB.open(DB_NAME,DB_VERSION);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE_NAME))db.createObjectStore(STORE_NAME,{keyPath:'id'});};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error('Could not open local database.'));
  });
}
async function readLocalTrades():Promise<Trade[]>{
  const db=await openTradeDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readonly'),request=tx.objectStore(STORE_NAME).getAll();request.onsuccess=()=>{db.close();resolve((request.result||[]) as Trade[]);};request.onerror=()=>{db.close();reject(request.error);};});
}
async function writeLocalTrade(trade:Trade):Promise<void>{
  const db=await openTradeDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readwrite');tx.objectStore(STORE_NAME).put(trade);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});
}
async function removeLocalTrade(id:number):Promise<void>{
  const db=await openTradeDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readwrite');tx.objectStore(STORE_NAME).delete(id);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});
}
async function replaceLocalTrades(trades:Trade[]):Promise<void>{
  const db=await openTradeDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readwrite'),store=tx.objectStore(STORE_NAME);store.clear();trades.forEach(t=>store.put(t));tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});
}

export default function App(){
  const [page,setPage]=useState<Page>('overview');
  const [trades,setTrades]=useState<Trade[]>([]);
  const [news,setNews]=useState<NewsItem[]>([]);
  const [calendar,setCalendar]=useState<any[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [modal,setModal]=useState(false);
  const [query,setQuery]=useState('');
  const [toast,setToast]=useState('');
  const [jarvisState,setJarvisState]=useState<ParticleAgentState>('idle');
  const [report,setReport]=useState<any>(null);
  const [opportunities,setOpportunities]=useState<any[]>([]);
  const [scanTime,setScanTime]=useState('Not run yet');
  const [strategy,setStrategy]=useState({style:'trend',session:'ANY',risk:'moderate'});
  const dark=true;
  const [showIntro,setShowIntro]=useState(()=>!sessionStorage.getItem('btrade-intro-seen'));
  const [pairOpen,setPairOpen]=useState(false);
  const [pairActive,setPairActive]=useState(0);
  const pairInput=useRef<HTMLInputElement>(null);
  const [pnlMode,setPnlMode]=useState<'month'|'year'>('month');
  const [startingBalance,setStartingBalance]=useState(()=>{const raw=localStorage.getItem('btrade-starting-balance');const v=raw===null?0:Number(raw);return Number.isFinite(v)?v:0;});
  const [calendarYear,setCalendarYear]=useState(new Date().getFullYear());
  const importInput=useRef<HTMLInputElement>(null);
  useEffect(()=>{localStorage.setItem('btrade-starting-balance',String(startingBalance));},[startingBalance]);
  useEffect(()=>{if(!loading){try{localStorage.setItem('btrade-trades-cache',JSON.stringify(trades));}catch(e){console.error('Trade backup failed',e);}}},[trades,loading]);
  const [form,setForm]=useState({pair:'EURUSD',position:'LONG',pnl:'',lot_size:'',opened_at:new Date().toLocaleDateString('en-US')});
  const notify=useCallback((s:string)=>{setToast(s);window.setTimeout(()=>setToast(''),2800)},[]);
  const refresh=useCallback(async()=>{
    setLoading(true);
    let backup:Trade[]=[];
    try{const raw=localStorage.getItem('btrade-trades-cache');if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed))backup=parsed;}}catch(e){console.error('Legacy browser backup could not be read',e);}
    try{
      let local=await readLocalTrades();
      if(!local.length&&backup.length){await replaceLocalTrades(backup);local=backup;notify('Your previous browser backup has been moved into local storage.');}
      setTrades(local);
    }catch(e){console.error('IndexedDB unavailable; using browser backup.',e);setTrades(backup);notify('Local database unavailable. Showing the browser backup.');}
    try{
      const [n,c]=await Promise.all([fetch('/api/news'),fetch('/api/calendar')]);
      if(n.ok){const d=await n.json();setNews(d.items||[])}
      if(c.ok){const d=await c.json();setCalendar(d.events||[])}
    }catch{notify('Market feeds are temporarily unavailable. Your local journal remains available.');}
    finally{setLoading(false)}
  },[notify]);
  useEffect(()=>{refresh()},[refresh]);
  const stats=useMemo(()=>{
    const total=trades.reduce((s,t)=>s+Number(t.pnl||0),0),wins=trades.filter(t=>t.pnl>0),losses=trades.filter(t=>t.pnl<0);
    const grossWin=wins.reduce((s,t)=>s+t.pnl,0),grossLoss=Math.abs(losses.reduce((s,t)=>s+t.pnl,0));
    return {total,count:trades.length,wins:wins.length,rate:trades.length?wins.length/trades.length*100:0,pf:grossLoss?grossWin/grossLoss:grossWin?Infinity:0,best:trades.length?Math.max(...trades.map(t=>t.pnl)):0,worst:trades.length?Math.min(...trades.map(t=>t.pnl)):0,avgWin:wins.length?grossWin/wins.length:0,avgLoss:losses.length?grossLoss/losses.length:0};
  },[trades]);
  const filtered=useMemo(()=>trades.filter(t=>`${t.pair} ${t.position} ${t.session}`.toLowerCase().includes(query.toLowerCase())),[trades,query]);
  const addTrade=async(e:React.FormEvent)=>{
    e.preventDefault();setBusy(true);
    try{
      const dateMatch=form.opened_at.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if(!dateMatch)throw new Error('Enter the date as MM/DD/YYYY.');
      const month=Number(dateMatch[1]),day=Number(dateMatch[2]),year=Number(dateMatch[3]);
      const opened=new Date(year,month-1,day,12,0,0);
      if(opened.getFullYear()!==year||opened.getMonth()!==month-1||opened.getDate()!==day)throw new Error('Please enter a valid date.');
      const payload={...form,pnl:Number(form.pnl),lot_size:form.lot_size?Number(form.lot_size):null,opened_at:opened.toISOString(),closed_at:null,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,session:sessionFor(opened)};
      const d:Trade={...payload,position:form.position as 'LONG'|'SHORT',id:Date.now()};
      await writeLocalTrade(d);
      setTrades(v=>[d,...v]);setModal(false);setForm(v=>({...v,pnl:'',lot_size:''}));notify('Trade saved on this device.');
    }catch(err:any){notify(err.message||'Could not save trade.')}finally{setBusy(false)}
  };
  const deleteTrade=async(id:number)=>{if(!confirm('Delete this journal entry?'))return;try{await removeLocalTrade(id);setTrades(v=>v.filter(t=>t.id!==id));notify('Trade deleted from this device.')}catch{notify('Could not delete this trade.')}};
  const exportBackup=()=>{const blob=new Blob([JSON.stringify({app:'BTrade',version:1,exportedAt:new Date().toISOString(),trades},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`btrade-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);notify('Backup exported. Keep the file somewhere safe.');};
  const importBackup=async(file?:File)=>{if(!file)return;try{const parsed=JSON.parse(await file.text());const incoming=Array.isArray(parsed)?parsed:parsed.trades;if(!Array.isArray(incoming))throw new Error('This file is not a valid BTrade backup.');if(!confirm(`Import ${incoming.length} trades? This will replace the current local journal.`))return;const valid=incoming.filter((t:any)=>t&&Number.isFinite(Number(t.id))&&typeof t.pair==='string'&&['LONG','SHORT'].includes(t.position)&&Number.isFinite(Number(t.pnl))&&t.opened_at&&t.session).map((t:any)=>({...t,id:Number(t.id),pnl:Number(t.pnl)})) as Trade[];await replaceLocalTrades(valid);setTrades(valid);notify(`Imported ${valid.length} trades successfully.`);}catch(e:any){notify(e.message||'Could not import this backup.');}finally{if(importInput.current)importInput.current.value='';}};
  const runScan=async()=>{
    setJarvisState('thinking');setBusy(true);
    try{
      const r=await fetch('/api/jarvis/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({strategy,news,events:calendar})});
      if(!r.ok)throw new Error('JARVIS could not complete the scan.');const d=await r.json();setReport(d.report);setOpportunities(d.opportunities||[]);setScanTime(new Date().toLocaleTimeString());setJarvisState('speaking');
      window.setTimeout(()=>setJarvisState('idle'),4500);notify('Market context review completed.');
    }catch(err:any){setJarvisState('error');notify(err.message||'Scan failed.')}finally{setBusy(false)}
  };
  const go=(id:Page)=>{setPage(id);if(id==='jarvis')setJarvisState('idle')};
  const title=page==='overview'?'Overview':page==='journal'?'Trade journal':page==='analytics'?'Analytics':page==='calendar'?'Economic calendar':page==='pnlcalendar'?'PnL Calendar':page==='news'?'Market news':page==='watch'?'High-impact watch':'JARVIS';
  return <div className="app-shell theme-dark">
    <div className="home-accretion-bg"><PlasmaWeb/><div className="home-accretion-shade"/></div>
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><span>B</span></div><div><b>BTrade</b><small>MARKET WORKSPACE</small></div></div>
      <div className="side-scroll">
        {['Workspace','Markets','Intelligence'].map(group=><div className="nav-group" key={group}><div className="nav-caption">{group}</div>{NAV.filter(n=>n.group===group).map(n=>{const Icon=n.icon;return <button key={n.id} className={`nav-link ${page===n.id?'active':''}`} onClick={()=>go(n.id)}><Icon size={17}/><span>{n.label}</span>{n.id==='jarvis'&&<i className="nav-live"/>}</button>})}</div>)}
      </div>
      <div className="sidebar-bottom"><div className="plan-card"><div className="plan-icon"><ShieldCheck size={16}/></div><b>Personal workspace</b><p>Your trade journal is stored locally on this device.</p><span>LOCAL DATA · V2</span></div><div className="profile-row"><div className="avatar">GB</div><div><b>Workspace owner</b><small>Personal account</small></div><MoreHorizontal size={18}/></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><b>{title}</b></div><div className="top-actions"><button className="icon-btn" title="Export local backup" aria-label="Export backup" onClick={exportBackup}><Download size={16}/></button><button className="icon-btn" title="Import local backup" aria-label="Import backup" onClick={()=>importInput.current?.click()}><Upload size={16}/></button><input ref={importInput} type="file" accept="application/json,.json" style={{display:'none'}} onChange={e=>importBackup(e.target.files?.[0])}/><div className="global-search"><Search size={16}/><input placeholder="Search your journal..." value={query} onChange={e=>setQuery(e.target.value)}/><kbd>⌘ K</kbd></div><button className="icon-btn" aria-label="Refresh data" onClick={refresh}><RefreshCw size={17}/></button><button className="icon-btn" aria-label="Notifications"><Bell size={17}/><i/></button><div className="top-avatar">GB</div></div></header>
      <div className={"page-content page-enter page-"+page} key={page}>
        <div className="page-head"><div><div className="eyebrow">{page==='jarvis'?'INTELLIGENCE SYSTEM':page==='overview'?'MONDAY / MARKET DESK':'BTRADE / '+title.toUpperCase()}</div><h1>{title}<span className="title-period">.</span></h1><p>{page==='overview'?'A clearer view of your trading activity and market context.':page==='jarvis'?'A focused intelligence layer for reviewing market context.':'A structured view of your trading workspace.'}</p></div><div className="head-actions"><span className="sync-label"><i/> {loading?'Loading':'Saved on this device'}</span>{page!=='jarvis'&&<button className="btn-primary" onClick={()=>setModal(true)}><Plus size={16}/> Record a trade</button>}</div></div>
        {page==='overview'&&<Overview stats={stats} trades={trades} news={news} onGo={go} onAdd={()=>setModal(true)} startingBalance={startingBalance} setStartingBalance={setStartingBalance} dark={dark}/>}
        {page==='journal'&&<Journal trades={filtered} query={query} setQuery={setQuery} onDelete={deleteTrade} onAdd={()=>setModal(true)}/>}
        {page==='analytics'&&<Analytics stats={stats} trades={trades}/>}
        {page==='calendar'&&<CalendarPage dark={dark}/>}
        {page==='pnlcalendar'&&<PnLCalendar trades={trades} year={calendarYear} setYear={setCalendarYear} mode={pnlMode} setMode={setPnlMode}/>} 
        {page==='news'&&<NewsPage news={news}/>}
        {page==='watch'&&<WatchPage news={news} events={calendar}/>}
        {page==='jarvis'&&<Jarvis state={jarvisState} setState={setJarvisState} busy={busy} onScan={runScan} report={report} opportunities={opportunities} scanTime={scanTime} newsCount={news.length} eventCount={calendar.length}/>}
        <footer className="footer"><span>© 2026 BTrade Workspace</span><span><span className="footer-dot"/> Built for thoughtful market research</span></footer>
      </div>
    </main>
    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}><form className="trade-modal" onSubmit={addTrade}><div className="modal-head"><div><div className="eyebrow">TRADE MANAGEMENT</div><h2>Record a trade</h2></div><button type="button" className="icon-btn" onClick={()=>setModal(false)}><X size={18}/></button></div><div className="form-grid trade-form-grid"><label className="pair-field">Currency pair<div className="pair-autocomplete"><input ref={pairInput} required maxLength={8} autoComplete="off" value={form.pair} placeholder="Type e.g. EU" onFocus={()=>setPairOpen(true)} onChange={e=>{setForm({...form,pair:e.target.value.toUpperCase()});setPairActive(0);setPairOpen(true)}} onKeyDown={e=>{const matches=["AUDCAD","AUDCHF","AUDJPY","AUDNZD","AUDUSD","CADCHF","CADJPY","CHFJPY","EURAUD","EURCAD","EURCHF","EURGBP","EURJPY","EURNZD","EURUSD","GBPAUD","GBPCAD","GBPCHF","GBPJPY","GBPNZD","GBPUSD","NZDCAD","NZDCHF","NZDJPY","NZDUSD","USDCAD","USDCHF","USDCNH","USDJPY","USDMXN","USDNOK","USDSEK","XAUUSD","XAGUSD"].filter(p=>p.startsWith(form.pair.toUpperCase()));if(e.key==='ArrowDown'&&matches.length){e.preventDefault();setPairOpen(true);setPairActive(v=>(v+1)%matches.length)}else if(e.key==='ArrowUp'&&matches.length){e.preventDefault();setPairOpen(true);setPairActive(v=>(v-1+matches.length)%matches.length)}else if(e.key==='Enter'&&pairOpen&&matches.length){e.preventDefault();setForm({...form,pair:matches[pairActive]||matches[0]});setPairOpen(false)}else if(e.key==='Escape')setPairOpen(false)}}/><ChevronDown size={15}/>{pairOpen&&form.pair&&<div className="pair-options">{["AUDCAD","AUDCHF","AUDJPY","AUDNZD","AUDUSD","CADCHF","CADJPY","CHFJPY","EURAUD","EURCAD","EURCHF","EURGBP","EURJPY","EURNZD","EURUSD","GBPAUD","GBPCAD","GBPCHF","GBPJPY","GBPNZD","GBPUSD","NZDCAD","NZDCHF","NZDJPY","NZDUSD","USDCAD","USDCHF","USDCNH","USDJPY","USDMXN","USDNOK","USDSEK","XAUUSD","XAGUSD"].filter(p=>p.startsWith(form.pair.toUpperCase())).slice(0,9).map((p,i)=><button type="button" key={p} className={i===pairActive?'active':''} onMouseDown={e=>e.preventDefault()} onClick={()=>{setForm({...form,pair:p});setPairOpen(false);pairInput.current?.blur()}}>{p}</button>)}{["AUDCAD","AUDCHF","AUDJPY","AUDNZD","AUDUSD","CADCHF","CADJPY","CHFJPY","EURAUD","EURCAD","EURCHF","EURGBP","EURJPY","EURNZD","EURUSD","GBPAUD","GBPCAD","GBPCHF","GBPJPY","GBPNZD","GBPUSD","NZDCAD","NZDCHF","NZDJPY","NZDUSD","USDCAD","USDCHF","USDCNH","USDJPY","USDMXN","USDNOK","USDSEK","XAUUSD","XAGUSD"].filter(p=>p.startsWith(form.pair.toUpperCase())).length===0&&<span>No matching pair</span>}</div>}</div></label><label>Position<select value={form.position} onChange={e=>setForm({...form,position:e.target.value})}><option value="LONG">LONG</option><option value="SHORT">SHORT</option></select></label><label>Net P&amp;L (USD)<input required type="number" step="0.01" value={form.pnl} onChange={e=>setForm({...form,pnl:e.target.value})}/></label><label>Lot size<input required type="number" min="0" step="any" value={form.lot_size} onChange={e=>setForm({...form,lot_size:e.target.value})}/></label><label className="full-field">Date (MM/DD/YYYY)<input required type="text" inputMode="numeric" maxLength={10} placeholder="MM/DD/YYYY" value={form.opened_at} onChange={e=>{const digits=e.target.value.replace(/\D/g,'').slice(0,8);const formatted=digits.length>4?digits.slice(0,2)+'/'+digits.slice(2,4)+'/'+digits.slice(4):digits.length>2?digits.slice(0,2)+'/'+digits.slice(2):digits;setForm({...form,opened_at:formatted})}}/></label></div><div className="modal-actions"><button type="button" className="btn-secondary" onClick={()=>setModal(false)}>Cancel</button><button className="btn-primary" disabled={busy}>{busy?'Saving...':'Save trade'}</button></div></form></div>}
    {showIntro&&<CosmicIntro onEnter={()=>{sessionStorage.setItem('btrade-intro-seen','1');setShowIntro(false)}}/>}
    {toast&&<div className="toast"><span>✓</span>{toast}</div>}
  </div>;
}
function sessionFor(d:Date){const h=Number(new Intl.DateTimeFormat('en-US',{hour:'2-digit',hour12:false,timeZone:'UTC'}).format(d));return h>=0&&h<8?'ASIA':h>=7&&h<16?'LONDON':'NEW YORK'}

function StatCard({label,value,sub,icon,trend,negative=false}:any){const Icon=icon;return <article className="stat-card"><div className="stat-label">{label}<span className="stat-icon"><Icon size={16}/></span></div><div className="stat-value">{value}</div><div className="stat-bottom"><span>{sub}</span>{trend&&<span className={`trend ${negative?'down':''}`}>{negative?<ArrowDownRight size={13}/>:<ArrowUpRight size={13}/>} {trend}</span>}</div></article>}
function ForexTicker({dark=false}:any){const host=useRef<HTMLDivElement>(null);useEffect(()=>{if(!host.current)return;const el=document.createElement('tv-ticker-tape');el.setAttribute('symbols','FX:EURUSD,FX:GBPUSD,FX:USDJPY,FX:USDCHF,FX:USDCAD,FX:AUDUSD,FX:NZDUSD,FX:EURJPY,FX:GBPJPY');el.setAttribute('color-theme',dark?'dark':'light');el.setAttribute('display-mode','adaptive');host.current.replaceChildren(el);if(!document.querySelector('script[data-tv-ticker]')){const script=document.createElement('script');script.src='https://widgets.tradingview-widget.com/w/en/tv-ticker-tape.js';script.type='module';script.async=true;script.dataset.tvTicker='true';document.head.appendChild(script);}return()=>{host.current?.replaceChildren()};},[dark]);return <section className="forex-ticker-panel"><div className="ticker-heading"><span><i/> FX MARKET TICKER</span><small>Quotes supplied by TradingView · availability and delay vary by feed</small></div><div className="ticker-widget" ref={host}/></section>}
function Overview({stats,trades,news,onGo,onAdd,startingBalance,setStartingBalance,dark}:any){
  const sorted=[...trades].sort((a:Trade,b:Trade)=>new Date(b.opened_at).getTime()-new Date(a.opened_at).getTime()).slice(0,6);const cumulative=[...trades].sort((a:Trade,b:Trade)=>new Date(a.opened_at).getTime()-new Date(b.opened_at).getTime()).reduce((a:number[],t:Trade)=>[...a,(a[a.length-1]??startingBalance)+t.pnl],[startingBalance]);return <>
  <ForexTicker dark={dark}/><div className="stats-grid"><StatCard label="NET P&L" value={money(stats.total)} sub="All recorded trades" icon={Wallet} trend={stats.count?`${stats.count} entries`:''} negative={stats.total<0}/><StatCard label="WIN RATE" value={`${stats.rate.toFixed(1)}%`} sub={`${stats.wins} winning trades`} icon={Gauge} trend={stats.count?`${stats.wins} / ${stats.count}`:''}/><StatCard label="TOTAL TRADES" value={stats.count.toLocaleString()} sub="Journal entries" icon={Activity}/><StatCard label="PROFIT FACTOR" value={stats.pf===Infinity?'∞':stats.pf.toFixed(2)} sub="Gross profit / gross loss" icon={TrendingUp}/></div>
  <div className="overview-grid"><section className="panel chart-panel"><div className="panel-heading"><div><div className="eyebrow">PERFORMANCE</div><h2>Equity curve</h2><p>Accumulated result across recorded trades</p></div><span className="pill">ALL TIME</span></div><div className="balance-control"><label>Starting balance (USD)<input type="number" step="0.01" value={startingBalance} onChange={e=>setStartingBalance(Number(e.target.value)||0)}/></label></div><EquityChart values={cumulative}/><div className="chart-foot"><span><i className="legend-line"/> Cumulative P&amp;L</span><b>{money(stats.total)} total</b></div></section><section className="panel session-panel"><div className="panel-heading"><div><div className="eyebrow">GLOBAL MARKETS</div><h2>Session monitor</h2><p>Local market hours · indicative</p></div><span className="live-pill"><i/> LIVE CLOCK</span></div><SessionClock/></section></div>
  <div className="overview-grid lower-overview"><section className="panel table-panel"><div className="panel-heading"><div><div className="eyebrow">LATEST ACTIVITY</div><h2>Recent trades</h2></div><button className="text-link" onClick={()=>onGo('journal')}>View journal <ExternalLink size={13}/></button></div><TradeTable trades={sorted} compact/></section><section className="panel news-preview"><div className="panel-heading"><div><div className="eyebrow">MARKET CONTEXT</div><h2>Latest headlines</h2></div><button className="text-link" onClick={()=>onGo('news')}>All news <ExternalLink size={13}/></button></div>{news.slice(0,4).map((n:NewsItem,i:number)=><a className="headline-row" href={n.link||'#'} target="_blank" rel="noreferrer" key={i}><span className="headline-index">0{i+1}</span><span><b>{n.title}</b><small>{n.source} · {n.category}</small></span><ExternalLink size={13}/></a>)}{!news.length&&<Empty text="Headlines will appear when a news feed is available."/>}</section></div>
  <div className="jarvis-banner"><div className="banner-orb"><Sparkles size={22}/></div><div><div className="eyebrow">JARVIS INTELLIGENCE</div><h2>Make room for context.</h2><p>Review macro headlines, event exposure and the wider currency landscape in one place.</p></div><button className="btn-dark" onClick={()=>onGo('jarvis')}>Open JARVIS <ArrowUpRight size={16}/></button></div>
</>}
function EquityChart({values}: {values:number[]}){const min=Math.min(...values),max=Math.max(...values),range=max-min||1;const y=(v:number)=>94-((v-min)/range)*82;const x=(i:number)=>values.length<2?0:i/(values.length-1)*100;const up=values[values.length-1]>=values[0];const color=up?'#20b978':'#e05252';return <div className="equity-chart"><div className="chart-y"><span>{money(max)}</span><span>{money((max+min)/2)}</span><span>{money(min)}</span></div><svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="equityFillDynamic" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".3"/><stop offset="100%" stopColor={color} stopOpacity="0"/></linearGradient><filter id="equityGlow"><feGaussianBlur stdDeviation="1.7" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>{[15,50,85].map(v=><line key={v} x1="0" x2="100" y1={v} y2={v} stroke="currentColor" opacity=".1" strokeDasharray="2 2"/>)}<line x1="0" x2="100" y1={y(values[0])} y2={y(values[0])} stroke="currentColor" opacity=".35" strokeDasharray="3 2"/><polygon points={'0,100 '+values.map((v,i)=>x(i)+','+y(v)).join(' ')+' 100,100'} fill="url(#equityFillDynamic)"/>{values.slice(1).map((v,i)=><line key={i} x1={x(i)} y1={y(values[i])} x2={x(i+1)} y2={y(v)} stroke={v>=values[i]?'#20b978':'#e05252'} strokeWidth="2.1" strokeLinecap="round" filter="url(#equityGlow)" vectorEffect="non-scaling-stroke"/>)}{values.length===1&&<circle cx="0" cy={y(values[0])} r="1.5" fill={color}/>}</svg></div>}
function SessionClock(){const [now,setNow]=useState(new Date());useEffect(()=>{const t=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(t)},[]);const sessions=[['Sydney','Australia/Sydney','21:00–06:00'],['Tokyo','Asia/Tokyo','00:00–09:00'],['London','Europe/London','08:00–17:00'],['New York','America/New_York','08:00–17:00']];return <div className="session-list">{sessions.map(([name,tz,hours])=>{const time=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:tz}).format(now);const h=Number(new Intl.DateTimeFormat('en-US',{hour:'2-digit',hour12:false,timeZone:tz}).format(now));const active=h>=8&&h<17;return <div className="session-row" key={name}><span className={`session-status ${active?'on':''}`}/><b>{name}</b><small>{hours}</small><strong>{time}</strong></div>})}</div>}
function Journal({trades,query,setQuery,onDelete,onAdd}:any){return <section className="panel table-panel full-panel"><div className="panel-heading"><div><div className="eyebrow">EXECUTION LOG</div><h2>All trades</h2><p>A chronological record of your market decisions.</p></div><button className="btn-primary" onClick={onAdd}><Plus size={15}/> New trade</button></div><div className="table-tools"><div className="inline-search"><Search size={15}/><input placeholder="Search pair or session..." value={query} onChange={e=>setQuery(e.target.value)}/></div><button className="btn-secondary"><Filter size={14}/> Filters</button></div><TradeTable trades={trades} onDelete={onDelete}/></section>}
function TradeTable({trades,onDelete,compact=false}:any){return <div className="table-scroll"><table className="data-table"><thead><tr><th>PAIR</th><th>POSITION</th><th>SESSION</th><th>{compact?'DATE':'OPENED AT'}</th>{!compact&&<><th>ENTRY / EXIT</th><th>LOT</th></>}<th className="align-right">P&amp;L</th>{onDelete&&<th/>}</tr></thead><tbody>{trades.map((t:Trade)=><tr key={t.id}><td><b className="pair-cell">{t.pair}</b></td><td><span className={`position-tag ${t.position==='LONG'?'long':'short'}`}>{t.position}</span></td><td><span className="session-tag">{t.session}</span></td><td>{dateLabel(t.opened_at)}</td>{!compact&&<><td>{t.entry_price??'—'} / {t.exit_price??'—'}</td><td>{t.lot_size??'—'}</td></>}<td className={`align-right pnl-cell ${t.pnl>=0?'positive':'negative'}`}>{money(t.pnl)}</td>{onDelete&&<td><button className="row-action" title="Delete trade" onClick={()=>onDelete(t.id)}><Trash2 size={14}/></button></td>}</tr>)}</tbody></table>{!trades.length&&<Empty text="No trades found. Record your first entry to begin."/>}</div>}
function Analytics({stats,trades}:any){const pairs=Object.entries(trades.reduce((a:any,t:Trade)=>{a[t.pair]??={pnl:0,count:0};a[t.pair].pnl+=t.pnl;a[t.pair].count++;return a},{})).sort((a:any,b:any)=>b[1].pnl-a[1].pnl);const sessions=Object.entries(trades.reduce((a:any,t:Trade)=>{a[t.session]??={pnl:0,count:0};a[t.session].pnl+=t.pnl;a[t.session].count++;return a},{})).sort((a:any,b:any)=>b[1].pnl-a[1].pnl);return <><div className="stats-grid four"><StatCard label="AVERAGE WIN" value={money(stats.avgWin)} sub="Per winning trade" icon={ArrowUpRight}/><StatCard label="AVERAGE LOSS" value={money(-stats.avgLoss)} sub="Per losing trade" icon={ArrowDownRight} negative/><StatCard label="BEST TRADE" value={money(stats.best)} sub="Highest recorded P&L" icon={TrendingUp}/><StatCard label="WORST TRADE" value={money(stats.worst)} sub="Lowest recorded P&L" icon={Activity} negative/></div><div className="overview-grid"><Breakdown title="Performance by pair" eyebrow="PAIR BREAKDOWN" rows={pairs}/><Breakdown title="Performance by session" eyebrow="SESSION BREAKDOWN" rows={sessions}/></div><section className="panel insight-panel"><div className="eyebrow">PERFORMANCE SNAPSHOT</div><h2>Consistency over time</h2><p>{stats.count?`You have recorded ${stats.count} trades, with ${stats.wins} profitable entries. Your current win rate is ${stats.rate.toFixed(1)}% and your profit factor is ${stats.pf===Infinity?'infinite':stats.pf.toFixed(2)}.`:'Your analytics will develop as you add journal entries. Focus on recording complete, consistent information.'}</p></section></>}
function Breakdown({title,eyebrow,rows}:any){return <section className="panel breakdown-panel"><div className="panel-heading"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div></div>{rows.length?rows.map(([name,v]:any)=><div className="breakdown-row" key={name}><div><b>{name}</b><small>{v.count} trades</small></div><strong className={v.pnl>=0?'positive':'negative'}>{money(v.pnl)}</strong><div className="bar-track"><i style={{width:`${Math.max(3,Math.abs(v.pnl)/(Math.max(...rows.map((x:any)=>Math.abs(x[1].pnl)),1))*100)}%`}}/></div></div>):<Empty text="Not enough trade data yet."/>}</section>}
function CalendarPage({dark}:any){
  const host=useRef<HTMLDivElement|null>(null);
  useEffect(()=>{
    if(!host.current)return;
    host.current.innerHTML='';
    const script=document.createElement('script');
    script.src='https://s3.tradingview.com/external-embedding/embed-widget-events.js';
    script.async=true;
    script.type='text/javascript';
    script.innerHTML=JSON.stringify({colorTheme:dark?'dark':'light',isTransparent:true,width:'100%',height:'680',locale:'en',importanceFilter:'0,1',currencyFilter:'USD,EUR,GBP,JPY,AUD,CAD,CHF,NZD',dateRange:'1M'});
    host.current.appendChild(script);
    return()=>{if(host.current)host.current.innerHTML='';};
  },[dark]);
  return <section className="tv-calendar-page">
    <div className="panel tv-calendar-header">
      <div><div className="eyebrow">TRADINGVIEW / ECONOMIC EVENTS</div><h2>Economic calendar</h2><p>Track scheduled macroeconomic releases and central-bank events. Data is provided by TradingView.</p></div>
      <div className="calendar-source-note"><CalendarDays size={16}/><span>Upcoming events</span></div>
    </div>
    <div className="tv-calendar-shell">
      <div className="tv-calendar-caption"><span><i/> LIVE SOURCE · TRADINGVIEW</span><small>Upcoming economic releases</small></div>
      <div className="tradingview-widget-container tv-calendar-custom" ref={host}><div className="tradingview-widget-container__widget"/></div>
      <div className="tv-calendar-footer"><span>Events, times and impact classifications are supplied by TradingView.</span><a href="https://www.tradingview.com/economic-calendar/" target="_blank" rel="noreferrer">Open TradingView calendar <ExternalLink size={13}/></a></div>
    </div>
  </section>
}
function NewsPage({news}:any){return <div className="news-grid">{news.map((n:NewsItem,i:number)=><a className="panel news-card" href={n.link||'#'} target="_blank" rel="noreferrer" key={i}><div className="news-card-top"><span>{n.source}</span><span>{n.category}</span></div><h2>{n.title}</h2><p>{n.summary||'Open the original source for the full report.'}</p><div className="news-card-foot"><span>{n.publishedAt?dateLabel(n.publishedAt):'Recently published'}</span><ExternalLink size={15}/></div></a>)}{!news.length&&<section className="panel"><Empty text="News feeds are currently unavailable. Try refreshing later."/></section>}</div>}
function WatchPage({news,events}:any){const items=[...events.map((e:any)=>({title:e.title,sub:(e.currency||'FX')+' · '+(e.time?new Date(e.time).toLocaleString():'Scheduled event'),level:String(e.impact||'MEDIUM').toUpperCase(),score:e.impact==='HIGH'?5:3})),...news.map((n:NewsItem)=>({title:n.title,sub:n.source+' · '+(n.publishedAt?dateLabel(n.publishedAt):'Publication time unavailable'),level:(n.importanceScore||0)>=5?'HIGH':(n.importanceScore||0)>=3?'MEDIUM':'LOW',score:n.importanceScore||0}))].filter((x:any)=>x.level==='HIGH'||x.level==='CRITICAL'||x.level==='MEDIUM').sort((x:any,y:any)=>y.score-x.score);const high=items.filter((x:any)=>x.level==='HIGH'||x.level==='CRITICAL'),medium=items.filter((x:any)=>x.level==='MEDIUM');const group=(title:string,rows:any[],level:string)=><section className="watch-group"><div className="watch-group-head"><h3>{title}</h3><span className="pill">{rows.length} ITEMS</span></div>{rows.map((x:any,i:number)=><div className="watch-row" key={x.title+i}><span className={'watch-mark '+level.toLowerCase()}/><div><b>{x.title}</b><small>{x.sub}</small></div><span className={'impact-tag '+level.toLowerCase()}>{level}</span></div>)}</section>;return <section className="panel full-panel"><div className="panel-heading"><div><div className="eyebrow">RISK & EVENT CONTEXT</div><h2>High-impact watch</h2><p>Highest-impact market headlines first, followed by medium-impact developments.</p></div><span className="pill">{items.length} ITEMS</span></div>{group('Highest impact on FX',high,'HIGH')}{group('Medium impact on FX',medium,'MEDIUM')}{!items.length&&<Empty text="No high- or medium-impact items are currently available from connected feeds."/>}<div className="notice-note"><ShieldCheck size={16}/> Impact tiers are headline classifications, not guaranteed market outcomes. Check publication sources and timestamps.</div></section>}
function Jarvis({state,setState,busy,onScan,report,scanTime,newsCount,eventCount}:any){
  const pairMeta:any={USD:['🇺🇸','United States'],EUR:['🇪🇺','Eurozone'],GBP:['🇬🇧','United Kingdom'],JPY:['🇯🇵','Japan'],CHF:['🇨🇭','Switzerland'],CAD:['🇨🇦','Canada'],AUD:['🇦🇺','Australia'],NZD:['🇳🇿','New Zealand']};
  const pairsFor=(currencies:string[])=>{const out:string[]=[];for(let i=0;i<currencies.length;i++)for(let j=i+1;j<currencies.length;j++)out.push(currencies[i]+currencies[j],currencies[j]+currencies[i]);return [...new Set(out)].slice(0,8)};
  const reports=report?.topNews||[];
  return <>
    <div className="jarvis-hero"><div className="jarvis-copy"><div className="jarvis-status"><i/> CORE {state==='thinking'?'PROCESSING':state==='error'?'ATTENTION':'ONLINE'}</div><div className="eyebrow">JUST A RATHER VERY INTELLIGENT SYSTEM</div><h2>Market context,<br/><em>in focus.</em></h2><p>JARVIS reviews published market news and verified calendar information, then explains which currency pairs may be affected. It does not issue buy/sell instructions.</p><div className="jarvis-actions"><button className="btn-primary" onClick={onScan} disabled={busy}><Sparkles size={16}/>{busy?'Reviewing live headlines...':'Refresh intelligence report'}</button><span>Last scan · {scanTime}</span></div></div><div className="particle-wrap"><ParticleAgent state={state} className="particle-agent-root"/><div className="particle-label"><span>J.A.R.V.I.S</span><small>{state==='thinking'?'PROCESSING DATA':state==='speaking'?'BRIEFING READY':state==='error'?'SYSTEM NOTICE':'AWAITING INPUT'}</small></div></div></div>
    <section className="panel full-panel intelligence-report"><div className="panel-heading"><div><div className="eyebrow">JARVIS / INTELLIGENCE REPORT</div><h2>Currency impact assessment</h2><p>News-linked pairs, evidence, event risk and conditional scenarios.</p></div><span className="pill">{reports.length?reports.length+' DEVELOPMENTS':'AWAITING SCAN'}</span></div>
      {reports.length? <div className="intelligence-cards">{reports.map((entry:any,i:number)=>{const item=entry.item||entry,rating=entry.rating||entry,currencies=(rating.currencies||[]).filter((x:string)=>pairMeta[x]);const pairs=pairsFor(currencies);const risk=rating.impact||'UNASSESSED';return <article className="intelligence-card" key={item.link||item.title||i}>
        <div className="intelligence-card-top"><span className={'impact-tag '+String(risk).toLowerCase()}>{risk} RISK</span><small>{item.source||'News source'} · {item.publishedAt?dateLabel(item.publishedAt):'Publication time unavailable'}</small></div>
        <h3>{item.title||'Market development'}</h3><p className="intelligence-summary">{item.summary||rating.why||'Open the original source to review the full context.'}</p>
        <div className="currency-impact-row"><b>Affected currencies</b><div>{currencies.map((c:string)=><span className="currency-chip" key={c}>{pairMeta[c][0]} {c}</span>)}</div></div>
        <div className="currency-impact-row"><b>Related FX pairs</b><div>{pairs.length?pairs.map((pair:string)=><span className="fx-pair-chip" key={pair}>{pairMeta[pair.slice(0,3)]?.[0]} {pair} {pairMeta[pair.slice(3)]?.[0]}</span>):<span className="muted-inline">No specific pair can be established from this headline.</span>}</div></div>
        <div className="intelligence-reason"><b>Why JARVIS selected this</b><p>{rating.why||'The headline contains a macroeconomic topic that may be relevant to currency expectations.'}</p></div>
        <div className="intelligence-scenario"><b>Conditional outlook — not a price prediction</b><p>{rating.effect||'The direction and size of any FX reaction cannot be established from the headline alone.'} Review the actual release against consensus, revisions and central-bank guidance before drawing conclusions.</p></div>
        {item.link&&<a className="text-link source-link" href={item.link} target="_blank" rel="noreferrer">Read original source <ExternalLink size={13}/></a>}
      </article>})}</div>:<Empty text="No report yet. Refresh the report to classify the latest available published headlines. If feeds are unavailable, JARVIS will say so rather than inventing market events."/>}
      <div className="notice-note"><ShieldCheck size={16}/> Risk labels describe potential event volatility, not the probability of a loss. The conditional outlook is scenario analysis, not a forecast or trade recommendation.</div>
    </section>
    <div className="jarvis-footnote"><Zap size={15}/> News feeds are refreshed by the server cache. FX quotes and economic-event availability depend on the external provider and its market-data licensing; verify source timestamps.</div>
  </>;
}
function PnLCalendar({trades,year,setYear,mode,setMode}:any){
  const [month,setMonth]=useState(new Date().getMonth());
  const daily=useMemo(()=>{
    const result:any={};
    trades.forEach((t:Trade)=>{
      const d=new Date(t.opened_at);
      if(Number.isNaN(d.getTime()))return;
      const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
      result[key]??={pnl:0,count:0,profit:0,loss:0};
      result[key].pnl+=Number(t.pnl||0);result[key].count++;
      if(t.pnl>0)result[key].profit+=t.pnl;
      if(t.pnl<0)result[key].loss+=Math.abs(t.pnl);
    });
    return result;
  },[trades]);
  const monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const weekdays=['M','T','W','T','F','S','S'];
  const shownTrades=trades.filter((t:Trade)=>{const d=new Date(t.opened_at);return !Number.isNaN(d.getTime())&&d.getFullYear()===year&&(mode==='year'||d.getMonth()===month);});
  const shownPnl=shownTrades.reduce((s:number,t:Trade)=>s+Number(t.pnl||0),0);
  const changeMonth=(delta:number)=>{const next=new Date(year,month+delta,1);setYear(next.getFullYear());setMonth(next.getMonth());};
  const renderMonth=(m:number)=><section className="panel pnl-month" key={m}>
    <h3>{monthNames[m]} {year}</h3>
    <div className="pnl-weekdays">{weekdays.map((d,i)=><span key={i}>{d}</span>)}</div>
    <div className="pnl-days">
      {Array.from({length:(new Date(year,m,1).getDay()+6)%7},(_,i)=><span className="pnl-day empty" key={'e'+i}/>)}
      {Array.from({length:new Date(year,m+1,0).getDate()},(_,i)=>{
        const day=i+1,key=year+'-'+String(m+1).padStart(2,'0')+'-'+String(day).padStart(2,'0'),v=daily[key];
        const cls=v?(v.pnl>0?'profit-day':v.pnl<0?'loss-day':'flat-day'):'no-trade-day';
        return <div className={'pnl-day '+cls} key={day} title={v?key+' · '+money(v.pnl)+' · '+v.count+' trades · Profit '+money(v.profit)+' · Loss '+money(-v.loss):key}><b>{day}</b>{v&&<small>{money(v.pnl)}</small>}</div>;
      })}
    </div>
  </section>;
  return <section className="pnl-calendar-page">
    <div className="panel pnl-summary">
      <div><div className="eyebrow">PERSONAL PERFORMANCE</div><h2>{mode==='year'?year+' P&L calendar':monthNames[month]+' '+year+' P&L calendar'}</h2><p>Daily net results grouped by trade opening date.</p></div>
      <div className="pnl-calendar-controls">
        <div className="calendar-mode-switch">
          <button className={mode==='month'?'selected':''} onClick={()=>setMode('month')}><CalendarDays size={15}/> Month</button>
          <button className={mode==='year'?'selected':''} onClick={()=>setMode('year')}><CalendarDays size={15}/> Year</button>
        </div>
        <div className="year-controls">
          {mode==='month'&&<button className="btn-secondary" aria-label="Previous month" onClick={()=>changeMonth(-1)}>‹</button>}
          <b>{mode==='month'?monthNames[month]+' '+year:year}</b>
          <button className="btn-secondary" aria-label={mode==='month'?'Next month':'Next year'} onClick={()=>mode==='month'?changeMonth(1):setYear(year+1)}>›</button>
          {mode==='year'&&<button className="btn-secondary" aria-label="Previous year" onClick={()=>setYear(year-1)}>‹</button>}
        </div>
      </div>
      <div className="pnl-year-total"><span>NET P&amp;L</span><strong className={shownPnl>=0?'positive':'negative'}>{money(shownPnl)}</strong><small>{shownTrades.length} recorded trades</small></div>
    </div>
    <div className="pnl-legend"><span><i className="profit-day"/> Net profit</span><span><i className="loss-day"/> Net loss</span><span><i className="flat-day"/> Break-even</span></div>
    <div className={'pnl-month-grid '+(mode==='month'?'single':'')}>{mode==='month'?renderMonth(month):monthNames.map((_,m)=>renderMonth(m))}</div>
    <section className="panel pnl-detail"><div className="panel-heading"><div><div className="eyebrow">{mode==='year'?'YEARLY':'MONTHLY'} BREAKDOWN</div><h2>Trading days</h2></div></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>DATE</th><th>TRADES</th><th>GROSS PROFIT</th><th>GROSS LOSS</th><th className="align-right">NET P&amp;L</th></tr></thead><tbody>
        {Object.entries(daily).filter(([k]:any)=>mode==='year'?k.startsWith(String(year)):k.startsWith(year+'-'+String(month+1).padStart(2,'0')+'-')).sort(([a]:any,[b]:any)=>b.localeCompare(a)).map(([k,v]:any)=><tr key={k}><td>{k}</td><td>{v.count}</td><td className="positive">{money(v.profit)}</td><td className="negative">{money(-v.loss)}</td><td className={'align-right pnl-cell '+(v.pnl>=0?'positive':'negative')}>{money(v.pnl)}</td></tr>)}
      </tbody></table>{!shownTrades.length&&<Empty text={mode==='year'?'No trades recorded for this year yet.':'No trades recorded for this month yet.'}/>}</div>
    </section>
  </section>;
}
function Empty({text}: {text:string}){return <div className="empty-state"><div className="empty-icon"><FileText size={18}/></div><b>Nothing to show yet</b><span>{text}</span></div>}
