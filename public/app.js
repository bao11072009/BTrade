const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const state = { trades: [], news: [], events: [], timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" };
const money = n => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(n)||0);
const fmtDate = d => new Date(d).toLocaleString([], {month:"short",day:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2600)}
function getZonedParts(date, zone){const parts=new Intl.DateTimeFormat("en-US",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23",weekday:"short"}).formatToParts(date);return Object.fromEntries(parts.map(p=>[p.type,p.value]));}
function zoneMinutes(date, zone){const p=getZonedParts(date,zone);return Number(p.hour)*60+Number(p.minute)}
function isWithin(min,start,end){return start<=end ? min>=start&&min<end : min>=start||min<end}
function sessionAt(date){
  // Session windows are defined in each financial centre's own local wall-clock time.
  // Intl/IANA conversion automatically applies UK/US DST transitions.
  const windows=[
    {name:"ASIA",zone:"Asia/Tokyo",start:8*60,end:17*60,city:"Tokyo"},
    {name:"LONDON",zone:"Europe/London",start:8*60,end:17*60,city:"London"},
    {name:"NEW YORK",zone:"America/New_York",start:8*60,end:17*60,city:"New York"}
  ];
  const open=windows.filter(w=>isWithin(zoneMinutes(date,w.zone),w.start,w.end));
  if(open.length>1)return open.map(x=>x.name).join(" / ")+" OVERLAP";
  return open[0]?.name || "OFF-SESSION";
}
function localInputDate(d=new Date()){const pad=n=>String(n).padStart(2,"0");return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`}
function sessionRender(){
  const now=new Date();
  const windows=[{name:"ASIA",zone:"Asia/Tokyo",city:"TOKYO",start:8,end:17},{name:"LONDON",zone:"Europe/London",city:"UNITED KINGDOM",start:8,end:17},{name:"NEW YORK",zone:"America/New_York",city:"UNITED STATES",start:8,end:17}];
  $("#session-list").innerHTML=windows.map(w=>{
    const p=getZonedParts(now,w.zone),m=Number(p.hour)*60+Number(p.minute),open=isWithin(m,w.start*60,w.end*60);
    const progress=((m-w.start*60+1440)%1440)/(9*60)*100;
    return `<div class="session-row ${open?"open":""}"><div class="session-name"><b>${w.name}</b><small>${w.city}</small></div><div><div class="session-bar"><i style="width:${Math.min(100,Math.max(2,progress))}%"></i></div></div><div class="session-time">${p.hour}:${p.minute} <small>${open?"OPEN":"CLOSED"}</small></div></div>`;
  }).join("");
}
function drawEquity(){
  const canvas=$("#equity-chart"),ctx=canvas.getContext("2d"),rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  canvas.width=rect.width*dpr;canvas.height=rect.height*dpr;ctx.scale(dpr,dpr);
  const w=rect.width,h=rect.height,pad=18,values=[0,...state.trades.slice().reverse().map((t,i,a)=>a.slice(0,i+1).reduce((s,x)=>s+Number(x.pnl),0))];
  if(!state.trades.length){$("#chart-empty").style.display="grid";return}
  $("#chart-empty").style.display="none";
  const min=Math.min(0,...values),max=Math.max(0,...values),range=max-min||1;
  ctx.strokeStyle="#263441";ctx.lineWidth=1;for(let i=0;i<4;i++){let y=pad+(h-pad*2)*i/3;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(w-pad,y);ctx.stroke()}
  const pts=values.map((v,i)=>({x:pad+(w-pad*2)*i/Math.max(1,values.length-1),y:h-pad-(v-min)/range*(h-pad*2)}));
  const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,"rgba(99,217,232,.22)");grad.addColorStop(1,"rgba(99,217,232,0)");
  ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.lineTo(pts.at(-1).x,h-pad);ctx.lineTo(pts[0].x,h-pad);ctx.closePath();ctx.fillStyle=grad;ctx.fill();
  ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.strokeStyle="#63d9e8";ctx.lineWidth=2;ctx.stroke();
  const last=pts.at(-1);ctx.beginPath();ctx.arc(last.x,last.y,3,0,Math.PI*2);ctx.fillStyle="#a5f4f5";ctx.fill();
}
function renderTrades(){
  const t=state.trades,net=t.reduce((s,x)=>s+Number(x.pnl),0),wins=t.filter(x=>x.pnl>0),losses=t.filter(x=>x.pnl<0),grossWin=wins.reduce((s,x)=>s+x.pnl,0),grossLoss=Math.abs(losses.reduce((s,x)=>s+x.pnl,0)),wr=t.length?wins.length/t.length*100:0,pf=grossLoss?grossWin/grossLoss:(grossWin?"∞":"—");
  $("#stat-pnl").textContent=money(net);$("#stat-pnl").className="stat-value "+(net>=0?"positive":"negative");
  $("#pnl-sub").textContent=t.length?`${net>=0?"+":""}${money(net)}`:"—";$("#stat-win").textContent=wr.toFixed(1)+"%";$("#win-sub").textContent=`${wins.length} / ${t.length}`;$("#stat-count").textContent=t.length;$("#stat-pf").textContent=pf;
  $("#chart-total").textContent=money(net)+" total";
  const rows=t.slice(0,6).map(x=>`<tr><td class="pair-cell">${escapeHtml(x.pair)}</td><td><span class="position-tag ${x.position.toLowerCase()}">${x.position}</span></td><td class="session-tag">${escapeHtml(x.session)}</td><td>${fmtDate(x.opened_at)}</td><td class="right ${x.pnl>=0?"positive":"negative"}">${x.pnl>=0?"+":""}${money(x.pnl)}</td></tr>`).join("");
  $("#recent-body").innerHTML=rows;$("#recent-empty").style.display=t.length?"none":"block";
  const q=($("#trade-search")?.value||"").toLowerCase();
  const filtered=t.filter(x=>`${x.pair} ${x.session}`.toLowerCase().includes(q));
  $("#journal-body").innerHTML=filtered.map(x=>`<tr><td class="pair-cell">${escapeHtml(x.pair)}</td><td><span class="position-tag ${x.position.toLowerCase()}">${x.position}</span></td><td class="session-tag">${escapeHtml(x.session)}</td><td>${fmtDate(x.opened_at)}</td><td>${x.entry_price??"—"} / ${x.exit_price??"—"}</td><td class="right ${x.pnl>=0?"positive":"negative"}">${x.pnl>=0?"+":""}${money(x.pnl)}</td><td><button class="text-btn delete-trade" data-id="${x.id}">DELETE</button></td></tr>`).join("");
  $("#journal-empty").style.display=filtered.length?"none":"block";
  $("#avg-win").textContent=money(wins.length?grossWin/wins.length:0);$("#avg-loss").textContent=money(losses.length?losses.reduce((s,x)=>s+x.pnl,0)/losses.length:0);
  $("#best-trade").textContent=money(t.length?Math.max(...t.map(x=>x.pnl)):0);$("#worst-trade").textContent=money(t.length?Math.min(...t.map(x=>x.pnl)):0);
  breakdown("#pair-breakdown",groupBy(t,"pair"));breakdown("#session-breakdown",groupBy(t,"session"));
  drawEquity();
}
function groupBy(arr,key){const o={};arr.forEach(x=>(o[x[key]]??=[]).push(x));return Object.entries(o).map(([name,items])=>({name,pnl:items.reduce((s,x)=>s+x.pnl,0),count:items.length})).sort((a,b)=>b.pnl-a.pnl)}
function breakdown(sel,groups){const max=Math.max(1,...groups.map(x=>Math.abs(x.pnl)));$(sel).innerHTML=groups.length?groups.map(g=>`<div class="break-row"><b>${escapeHtml(g.name)}</b><div class="break-track"><i style="width:${Math.max(2,Math.abs(g.pnl)/max*100)}%;background:${g.pnl<0?"var(--red)":"var(--cyan)"}"></i></div><span class="${g.pnl<0?"negative":"positive"}">${money(g.pnl)}</span></div>`).join(""):'<div class="table-empty" style="display:block">No data yet.</div>'}
async function loadTrades(){try{const r=await fetch("/api/trades");state.trades=await r.json();renderTrades()}catch(e){toast("Cannot reach local database. Is the server running?")}}
function openModal(){ $("#trade-modal").classList.add("show");$("#opened-at").value=localInputDate();updateSessionPreview()}
function closeModal(){$("#trade-modal").classList.remove("show")}
function updateSessionPreview(){const raw=$("#opened-at").value,date=raw?new Date(raw):new Date();$("#session-preview").textContent=sessionAt(date);$("#timezone-preview").textContent=state.timezone}
async function saveTrade(e){e.preventDefault();const f=new FormData(e.target),opened=new Date(f.get("opened_at"));const payload={pair:f.get("pair").toUpperCase().replace("/",""),position:f.get("position"),pnl:f.get("pnl"),lot_size:f.get("lot_size"),entry_price:f.get("entry_price"),exit_price:f.get("exit_price"),notes:f.get("notes"),opened_at:opened.toISOString(),timezone:state.timezone,session:sessionAt(opened)};
  try{const r=await fetch("/api/trades",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}),data=await r.json();if(!r.ok)throw new Error(data.error||"Could not save trade");closeModal();e.target.reset();await loadTrades();toast("Trade saved to your journal.")}catch(err){toast(err.message)}}
function showView(name){if(name==="jarvis")startParticleAgent();$$(".view").forEach(v=>v.classList.toggle("active",v.id===`view-${name}`));$$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===name));$("#page-name").textContent=name.replace("-"," ").toUpperCase();if(name==="analytics")renderTrades();if(name==="jarvis")renderIntelMini()}

function renderEvents(){
  const now=Date.now(),end=now+7*86400000;
  const events=state.events.filter(e=>new Date(e.time).getTime()>=now-3600000&&new Date(e.time).getTime()<=end).sort((a,b)=>new Date(a.time)-new Date(b.time));
  const high=events.filter(e=>["HIGH","CRITICAL"].includes(String(e.impact).toUpperCase()));
  $("#jarvis-events").innerHTML=high.slice(0,5).map(e=>`<div class="event-item"><b>${escapeHtml(e.title)}</b><div class="event-meta"><span class="impact ${String(e.impact).toLowerCase()}">${escapeHtml(e.impact)}</span><span>${escapeHtml(e.currency)}</span><span>${fmtDate(e.time)}</span></div></div>`).join("")||'<div class="table-empty" style="display:block">No high-impact events in the current feed.</div>';
  $("#calendar-range").textContent=`${new Date().toLocaleDateString([], {month:"short",day:"numeric"})} — ${new Date(end).toLocaleDateString([], {month:"short",day:"numeric"})} · YOUR LOCAL TIME`;
  $("#calendar-list").innerHTML=events.map(e=>`<div class="calendar-row"><div class="calendar-date">${fmtDate(e.time)}</div><div class="calendar-title"><b>${escapeHtml(e.title)}</b><small>${escapeHtml(e.note||"")}</small></div><div class="calendar-currency">${escapeHtml(e.currency)}</div><span class="impact ${String(e.impact).toLowerCase()}">${escapeHtml(e.impact)}</span></div>`).join("")||'<div class="table-empty" style="display:block">No events supplied for the next seven days.</div>';
}
function renderNews(){
  const ranked=state.news.slice().sort((a,b)=>(b.importanceScore||0)-(a.importanceScore||0));
  $("#jarvis-news").innerHTML=ranked.filter(n=>(n.importanceScore||0)>=3).slice(0,5).map(n=>`<div class="headline-item"><b>${escapeHtml(n.title)}</b><div class="headline-meta">${escapeHtml(n.source)} · ${n.publishedAt?fmtDate(n.publishedAt):"Time unavailable"}</div></div>`).join("")||'<div class="table-empty" style="display:block">No high-priority headlines identified.</div>';
  $("#news-grid").innerHTML=ranked.map(n=>`<article class="news-card"><div class="source">${escapeHtml(n.source)} / ${escapeHtml(n.category||"MARKETS")}</div><h3>${escapeHtml(n.title)}</h3><div class="time">${n.publishedAt?fmtDate(n.publishedAt):"Publication time unavailable"}</div><p>${escapeHtml(n.summary||"No summary supplied by feed.")}</p>${n.link?`<a href="${escapeHtml(n.link)}" target="_blank" rel="noopener">OPEN ORIGINAL SOURCE ↗</a>`:""}</article>`).join("")||'<div class="panel">No RSS headlines available. Check server connectivity.</div>';
}
function renderIntelMini(){$("#source-count").textContent=state.news.length;$("#event-count").textContent=state.events.length}
async function loadIntel(){try{const [n,c]=await Promise.all([fetch("/api/news").then(r=>r.json()),fetch("/api/calendar").then(r=>r.json())]);state.news=n.items||[];state.events=c.events||[];renderNews();renderEvents();renderIntelMini()}catch(e){toast("Market feeds could not be loaded.")}}
function renderOpportunities(items){
  $("#opportunities-body").innerHTML=(items||[]).map(x=>`<tr><td class="pair-cell">${escapeHtml(x.pair)}</td><td><span class="opportunity-bar"><i style="width:${Math.max(2,Math.min(100,x.score))}%"></i></span><span class="opportunity-score">${x.score}</span></td><td class="${x.bias==="Positive"?"bias-positive":x.bias==="Negative"?"bias-negative":"bias-neutral"}">${escapeHtml(x.bias)}</td><td>${escapeHtml(x.volatility)}</td><td>${escapeHtml(x.catalyst)}</td><td>${escapeHtml(x.priority)}</td></tr>`).join("")||'<tr><td colspan="6" class="table-empty">No pair ranking available.</td></tr>';
}
function renderJarvisReport(report){
  const news=(report.topNews||[]).map(n=>`<div class="report-item"><b>${escapeHtml(n.title)}</b><p><strong>Why it matters:</strong> ${escapeHtml(n.why)}<br><strong>Potential market effect:</strong> ${escapeHtml(n.effect)}<br><strong>What to watch:</strong> ${escapeHtml(n.watch)}</p><div class="report-meta"><span class="report-tag ${String(n.impact).toLowerCase()}">${escapeHtml(n.impact)} IMPACT</span><span class="report-tag">AFFECTED: ${escapeHtml((n.currencies||[]).join(" / ")||"Not identified")}</span><span class="report-tag">${escapeHtml(n.source)}</span>${n.link?`<a class="report-tag" href="${escapeHtml(n.link)}" target="_blank" rel="noopener">SOURCE ↗</a>`:""}</div></div>`).join("")||'<div class="report-empty">No material headlines were identified in the available feed.</div>';
  const exposure=(report.currencyImpact||[]).map(c=>`<div class="report-item"><b>${escapeHtml(c.currency)} · ${escapeHtml(c.level)} EXPOSURE</b><p>${escapeHtml(c.reason)}</p><div class="report-meta"><span class="report-tag">MOST EXPOSED PAIRS: ${escapeHtml((c.pairs||[]).join(", "))}</span></div></div>`).join("")||'<div class="report-empty">No clear currency concentration identified.</div>';
  $("#jarvis-output").innerHTML=`<div class="intel-report"><div class="report-intro">${escapeHtml(report.summary||"Scan complete. Review the prioritized developments below.")}</div><div class="report-section"><h3>TOP MARKET DEVELOPMENTS</h3>${news}</div><div class="report-section"><h3>CURRENCY EXPOSURE MAP</h3>${exposure}</div><div class="report-section"><h3>SCAN METHODOLOGY & LIMITATIONS</h3><p class="report-intro">${escapeHtml(report.limitations||"Based on available RSS headlines and calendar data.")}</p></div></div>`;
}
async function runScan(){
  setAgentState("thinking");
  const btn=$("#run-scan");btn.disabled=true;btn.textContent="SCANNING…";
  $("#jarvis-output").innerHTML='<div class="output-placeholder"><span>✳</span><b>Prioritizing market intelligence…</b><p>Filtering material developments, mapping currency exposure and ranking the FX universe.</p></div>';
  try{
    const payload={strategy:{style:$("#strategy-style").value,session:$("#strategy-session").value,risk:$("#strategy-risk").value},news:state.news,events:state.events};
    const response=await fetch("/api/jarvis/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Analysis failed");
    renderJarvisReport(data.report);renderOpportunities(data.opportunities);setAgentState("review");
    $("#last-scan").textContent=new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
    toast("JARVIS scan complete · "+data.mode);
  }catch(e){$("#jarvis-output").textContent=e.message;setAgentState("error");toast("JARVIS scan failed.")}
  finally{btn.disabled=false;btn.textContent="✳ Scan market with JARVIS"}
}
let particleFrame=0, particleRunning=false, particleState="idle", particlePoints=[];
function setAgentState(next){particleState=next;const label=document.getElementById("agent-state-label");if(label)label.textContent=({idle:"STANDING BY",thinking:"THINKING",review:"REVIEWING INTELLIGENCE",error:"SYSTEM INTERRUPTED"})[next]||next.toUpperCase();}
function startParticleAgent(){const canvas=document.getElementById("jarvis-particles");if(!canvas||particleRunning)return;particleRunning=true;const ctx=canvas.getContext("2d");if(!ctx)return;
 const makePoints=()=>{particlePoints=[];const w=canvas.clientWidth||420,h=canvas.clientHeight||360;const count=Math.min(1900,Math.max(900,Math.floor(w*h/95)));for(let i=0;i<count;i++){let y=Math.random()*1.82-.92;let rx,rz;if(y>.03){const t=(y-.03)/.88;rx=.24*Math.sqrt(Math.max(0,1-t*t))*(1+.13*t);rz=.25*Math.sqrt(Math.max(0,1-t*t));}else{const spread=Math.max(.08,Math.min(.66,.12+(-y)*.82));rx=spread;rz=.13+(-y)*.1;}const a=Math.random()*Math.PI*2;const edge=Math.sqrt(Math.random());particlePoints.push({x:Math.cos(a)*rx*edge,y,z:Math.sin(a)*rz*edge,phase:Math.random()*Math.PI*2,size:.55+Math.random()*1.15});}};
 const resize=()=>{const dpr=Math.min(2,window.devicePixelRatio||1),w=canvas.clientWidth||420,h=canvas.clientHeight||360;canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);makePoints();};resize();
 const draw=(time)=>{const w=canvas.clientWidth||420,h=canvas.clientHeight||360;ctx.clearRect(0,0,w,h);const cx=w*.5,cy=h*.49,scale=Math.min(w*.78,h*.40);const t=time*.00045;const thinking=particleState==="thinking"?1:0.25;for(const p of particlePoints){const shimmer=.5+.5*Math.sin(t*2+p.phase);const drift=Math.sin(t+p.phase)*(.8+thinking*2);const x=cx+p.x*scale+drift;const y=cy-p.y*scale+Math.cos(t*.8+p.phase)*1.2;const front=.42+.58*Math.max(0,Math.sin(p.phase+t));ctx.beginPath();ctx.arc(x,y,p.size,0,Math.PI*2);ctx.fillStyle=`rgba(${particleState==="error"?"205,112,112":"89,145,157"},${.22+shimmer*.55*front})`;ctx.fill();}
 // subtle orbital halo
 ctx.beginPath();ctx.ellipse(cx,cy+scale*.02,scale*.47,scale*.56,-.08,0,Math.PI*2);ctx.strokeStyle=`rgba(111,163,170,${.055+thinking*.035})`;ctx.lineWidth=1;ctx.stroke();particleFrame=requestAnimationFrame(draw);};particleFrame=requestAnimationFrame(draw);window.addEventListener("resize",resize,{passive:true});}
function tick(){const now=new Date();$("#clock").textContent=now.toLocaleTimeString([], {hour12:false});sessionRender()}
$$(".nav-item").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));$$("[data-goto]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.goto)));
$("#quick-add").addEventListener("click",openModal);$("#journal-add").addEventListener("click",openModal);$("#close-modal").addEventListener("click",closeModal);$("#trade-modal").addEventListener("click",e=>{if(e.target.id==="trade-modal")closeModal()});
$("#trade-form").addEventListener("submit",saveTrade);$("#opened-at").addEventListener("input",updateSessionPreview);$("#trade-search").addEventListener("input",renderTrades);$("#run-scan").addEventListener("click",runScan);
$("#refresh-btn").addEventListener("click",async()=>{await Promise.all([loadTrades(),loadIntel()]);toast("Workspace refreshed.")});$("#news-refresh").addEventListener("click",async()=>{await loadIntel();toast("RSS feeds refreshed.")});
$("#journal-body").addEventListener("click",async e=>{const b=e.target.closest(".delete-trade");if(!b)return;if(!confirm("Delete this trade record?"))return;await fetch(`/api/trades/${b.dataset.id}`,{method:"DELETE"});await loadTrades();toast("Trade deleted.")});
window.addEventListener("resize",()=>drawEquity());
state.timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";$("#timezone-label").textContent=state.timezone;$("#timezone-preview").textContent=state.timezone;
tick();setInterval(tick,1000);loadTrades();loadIntel();
