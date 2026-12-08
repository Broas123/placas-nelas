/* Placas MOBI Nelas — app de campo */
{
'use strict';
const VERSION='1.2.0';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const NAMES=['Por instalar','Instalada','Problema'];
const COL=['#d1495b','#1f9255','#e39b1b'];
const REASONS=['Poste inexistente','Poste danificado ou caído','Placa antiga não sai','Sem acesso / obra','Placa errada ou danificada','Outro'];

/* ---------- dados ---------- */
const P=window.STOPS.map(([c,n,la,lo,f])=>({c,n,la,lo,f,base:c.replace(/-1$/,''),loc:n.split(' - ')[0].trim(),place:n.split(' - ').slice(1).join(' - ')||n,side:/-1$/.test(c)?'lado B':'lado A'}));
const PC={};P.forEach(p=>PC[p.c]=p);
const R=window.ROUTE;
const G={};P.forEach(p=>{(G[p.base]=G[p.base]||[]).push(p)});
Object.values(G).forEach(g=>g.sort((a,b)=>a.c.localeCompare(b.c)));
const GK=Object.keys(G);
const RI={};R.order.forEach((b,i)=>RI[b]=i+1);
const legOf=i=>R.legs.findIndex(([a,c])=>i-1>=a&&i-1<c)+1;
const gpos=b=>{const g=G[b];return{la:g.reduce((s,p)=>s+p.la,0)/g.length,lo:g.reduce((s,p)=>s+p.lo,0)/g.length}};

/* ---------- armazenamento ---------- */
const KEY='placas-nelas-v2',CFG='placas-nelas-cfg';
const ls={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}};
let S=ls.get(KEY,null);
if(!S){S={};const old=ls.get('nelas-placas-v1',{});Object.entries(old).forEach(([c,s])=>{if(PC[c]&&s)S[c]={s}})}
let cfg=Object.assign({tech:'',wake:false,vib:true,rad:40,navpad:48},ls.get(CFG,{}));
const applyPad=()=>document.documentElement.style.setProperty('--navpad',(+cfg.navpad||0)+'px');applyPad();
const save=()=>ls.set(KEY,S);const saveCfg=()=>ls.set(CFG,cfg);
const st=c=>(S[c]&&S[c].s)||0;
const gstate=b=>{const g=G[b],d=g.filter(p=>st(p.c)===1).length,pr=g.filter(p=>st(p.c)===2).length;return{n:g.length,d,pr,todo:g.length-d-pr,full:d===g.length}};

/* fotos em IndexedDB */
let dbp=null;
function db(){if(dbp)return dbp;dbp=new Promise((res,rej)=>{try{const r=indexedDB.open('placas-nelas',1);r.onupgradeneeded=()=>r.result.createObjectStore('photos');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}});return dbp}
async function photoPut(c,blob){const d=await db();return new Promise((res,rej)=>{const t=d.transaction('photos','readwrite');t.objectStore('photos').put(blob,c);t.oncomplete=res;t.onerror=()=>rej(t.error)})}
async function photoGet(c){try{const d=await db();return await new Promise(res=>{const r=d.transaction('photos').objectStore('photos').get(c);r.onsuccess=()=>res(r.result||null);r.onerror=()=>res(null)})}catch(e){return null}}
async function photoDel(c){try{const d=await db();await new Promise(res=>{const t=d.transaction('photos','readwrite');t.objectStore('photos').delete(c);t.oncomplete=res;t.onerror=res})}catch(e){}}
async function shrink(file){
  const url=URL.createObjectURL(file);
  try{const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url});
    const m=1600,k=Math.min(1,m/Math.max(img.naturalWidth,img.naturalHeight));
    const cv=document.createElement('canvas');cv.width=Math.round(img.naturalWidth*k);cv.height=Math.round(img.naturalHeight*k);
    cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
    return await new Promise(res=>cv.toBlob(b=>res(b||file),'image/jpeg',.72));
  }catch(e){return file}finally{URL.revokeObjectURL(url)}
}

/* ---------- utilidades ---------- */
function dist(a,b,c,d){const R=6371000,t=Math.PI/180,x=(d-b)*t*Math.cos((a+c)/2*t),y=(c-a)*t;return Math.hypot(x,y)*R}
const fmtD=m=>m==null?'':m<1000?Math.round(m/5)*5+' m':(m/1000).toLocaleString('pt-PT',{maximumFractionDigits:1})+' km';
const fmtT=t=>new Date(t).toLocaleString('pt-PT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const today=t=>t&&new Date(t).toDateString()===new Date().toDateString();
const gmapsTo=(la,lo)=>'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination='+la+','+lo;
function gmapsMulti(keys){const c=keys.map(b=>{const p=gpos(b);return p.la.toFixed(6)+','+p.lo.toFixed(6)});
  return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination='+c[c.length-1]+(c.length>1?'&waypoints='+c.slice(0,-1).join('%7C'):'')}
const vib=p=>{try{if(cfg.vib&&navigator.vibrate)navigator.vibrate(p)}catch(e){}};

/* ---------- toast / diálogo ---------- */
let tT=null,undoFn=null;
const relayout=()=>requestAnimationFrame(()=>{if(map)map.invalidateSize({pan:false})});
function toast(msg,undo){$('tmsg').textContent=msg;undoFn=undo||null;$('tundo').style.display=undo?'':'none';const was=$('toast').classList.contains('on');$('toast').classList.add('on');if(!was)relayout();clearTimeout(tT);tT=setTimeout(hideToast,undo?6000:3500)}
function hideToast(){if(!$('toast').classList.contains('on'))return;$('toast').classList.remove('on');relayout()}
$('tundo').addEventListener('click',()=>{const f=undoFn;undoFn=null;hideToast();if(f)f()});
function confirmBox(msg){return new Promise(res=>{$('dmsg').textContent=msg;$('dlg').classList.add('on');const done=v=>{$('dlg').classList.remove('on');$('dyes').onclick=$('dno').onclick=null;res(v)};$('dyes').onclick=()=>done(true);$('dno').onclick=()=>done(false)})}

/* ---------- GPS ---------- */
let me=null,watch=null,lastNear=null,firstFix=true;
function gpsUI(){const el=$('gps');if(!me){el.className='gps';el.lastChild.textContent=watch==null?'GPS desligado':'À procura de GPS…';return}
  const age=(Date.now()-me.t)/1000;el.className='gps '+(me.acc<=30&&age<30?'ok':'weak');el.lastChild.textContent='GPS ±'+Math.round(me.acc)+' m'}
function startGPS(){
  if(!('geolocation' in navigator)){toast('Este navegador não dá acesso ao GPS.');return}
  if(watch!=null)return;
  try{watch=navigator.geolocation.watchPosition(pos=>{me={la:pos.coords.latitude,lo:pos.coords.longitude,acc:pos.coords.accuracy,t:Date.now()};gpsUI();onMove()},
    err=>{watch=null;gpsUI();if(err.code===1)toast('Sem autorização para o GPS. Ativa a localização para esta app nas definições.');},
    {enableHighAccuracy:true,maximumAge:5000,timeout:30000})}catch(e){watch=null}
  gpsUI();
}
setInterval(gpsUI,10000);
function nearestPending(){if(!me)return null;let best=null,bd=1e12;GK.forEach(b=>{const s=gstate(b);if(s.todo===0)return;const p=gpos(b),d=dist(me.la,me.lo,p.la,p.lo);if(d<bd){bd=d;best=b}});return best?{b:best,d:bd}:null}
function nextInRoute(){return R.order.find(b=>gstate(b).todo>0)||null}
function onMove(){
  if(meMk){meMk.setLatLng([me.la,me.lo]);meAcc.setLatLng([me.la,me.lo]).setRadius(me.acc);if(!meMk._map){meAcc.addTo(map);meMk.addTo(map)}}
  if(firstFix&&map){firstFix=false;if(me.la>40.44&&me.la<40.62&&me.lo>-7.98&&me.lo<-7.73)map.setView([me.la,me.lo],15)}
  if(follow&&map)map.panTo([me.la,me.lo],{animate:true});
  // chegada a uma paragem
  let hit=null,hd=1e9;GK.forEach(b=>{const p=gpos(b),d=dist(me.la,me.lo,p.la,p.lo);if(d<hd){hd=d;hit=b}});
  const nb=$('near');
  if(hit&&hd<=cfg.rad&&gstate(hit).todo>0){
    nb.innerHTML='Chegaste: '+esc(G[hit][0].n)+'<small>Toca para marcar as placas · '+esc(fmtD(hd))+'</small>';nb.dataset.b=hit;nb.classList.add('on');
    if(lastNear!==hit){lastNear=hit;vib([120,80,120])}
  }else{nb.classList.remove('on');if(hd>cfg.rad*2)lastNear=null}
  renderNext();
  if(curView==='list'&&sortBy==='near')renderListThrottled();
  if(sheetB)renderSheetMeta();
}
$('near').addEventListener('click',e=>openSheet(e.currentTarget.dataset.b));

/* ---------- mapa ---------- */
let map=null,meMk=null,meAcc=null,follow=false,tiles=null,vecG=null,frPolys=[],routeL=null,legL=null;const mk={};
function dark(){return matchMedia('(prefers-color-scheme: dark)').matches}
function buildMap(){
  if(!window.L){$('map').innerHTML='<p class="empty">Não foi possível carregar o mapa.</p>';return}
  map=L.map('map',{zoomControl:false,maxZoom:19,tap:true});
  map.attributionControl.setPrefix(false).addAttribution('© contribuidores OpenStreetMap · CAOP/DGT');
  map.createPane('base');map.getPane('base').style.zIndex=250;
  const cv=L.canvas({pane:'base',padding:.4}),B=window.BASEMAP,D=dark(),sw=a=>a.map(([x,y])=>[y,x]);
  B.fregs.forEach(f=>f.r.forEach(r=>frPolys.push(L.polygon(sw(r),{renderer:cv,interactive:false,color:D?'#7db8ec':'#0b4f8a',weight:1.5,dashArray:'5 5',opacity:.6,fillColor:D?'#1d2830':'#eef2ea',fillOpacity:.65}).addTo(map))));
  vecG=L.layerGroup().addTo(map);
  B.water.forEach(r=>L.polygon(sw(r),{renderer:cv,interactive:false,stroke:false,fillColor:D?'#24506e':'#a9cfe8',fillOpacity:1}).addTo(vecG));
  B.ww.forEach(l=>L.polyline(sw(l),{renderer:cv,interactive:false,color:D?'#2f6b8f':'#8dc0e0',weight:1.6}).addTo(vecG));
  const rc=D?['#c9a24a','#b8a16a','#7f8c96','#55626c','#3f4a52']:['#e3a43a','#f1c86a','#ffffff','#ffffff','#c9d1d7'];
  const ro=D?['#000','#000','#000','#000','#000']:['#b67a1c','#c99a3a','#a3afb9','#b3bec7','#b8c2ca'];const w=[5,4.5,3.4,2.2,1.2];
  [4,3,2,1,0].forEach(k=>{const ls=B.roads.filter(r=>r[0]===k).map(r=>sw(r[1]));
    if(k<4)L.polyline(ls,{renderer:cv,interactive:false,color:ro[k],weight:w[k]+1.6,lineCap:'round',lineJoin:'round'}).addTo(vecG);
    L.polyline(ls,{renderer:cv,interactive:false,color:rc[k],weight:w[k],dashArray:k===4?'3 3':null,lineCap:'round',lineJoin:'round'}).addTo(vecG)});
  B.rail.forEach(l=>{L.polyline(sw(l),{renderer:cv,interactive:false,color:D?'#9aa5ad':'#5d6770',weight:3}).addTo(vecG);L.polyline(sw(l),{renderer:cv,interactive:false,color:D?'#18222a':'#fff',weight:1.4,dashArray:'6 6'}).addTo(vecG)});
  routeL=L.layerGroup(routeLine(R.path));
  // etiquetas
  const locG=L.layerGroup(),frG=L.layerGroup(),locs={};
  P.forEach(p=>{(locs[p.loc]=locs[p.loc]||[]).push(p)});
  Object.entries(locs).forEach(([n,a])=>L.tooltip({permanent:true,direction:'top',className:'lbl',offset:[0,-12]}).setLatLng([a.reduce((s,p)=>s+p.la,0)/a.length,a.reduce((s,p)=>s+p.lo,0)/a.length]).setContent(esc(n)).addTo(locG));
  B.fregs.forEach(f=>{const big=f.r.reduce((a,r)=>r.length>a.length?r:a,[]);L.tooltip({permanent:true,direction:'center',className:'flbl',pane:'base'}).setLatLng([big.reduce((s,p)=>s+p[1],0)/big.length,big.reduce((s,p)=>s+p[0],0)/big.length]).setContent(esc(f.n)).addTo(frG)});
  const zt=()=>{const z=map.getZoom();if(z>=14){map.addLayer(locG);map.removeLayer(frG)}else{map.removeLayer(locG);map.addLayer(frG)}};
  map.on('zoomend',zt);
  P.forEach(p=>{const m=L.circleMarker([p.la,p.lo],{radius:9,weight:2.5,color:'#fff',fillOpacity:1,fillColor:COL[st(p.c)]}).addTo(map);m.on('click',()=>openSheet(p.base));mk[p.c]=m});
  meAcc=L.circle([0,0],{radius:10,color:'#1a73e8',weight:1,fillColor:'#1a73e8',fillOpacity:.12,interactive:false});
  meMk=L.circleMarker([0,0],{radius:8,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1,interactive:false});
  fitAll();zt();
  if(cfg.route!==false){routeL.addTo(map);routeL.getLayers().reverse().forEach(l=>l.bringToBack())}else $('b-route').setAttribute('aria-pressed','false');
  map.on('dragstart',()=>{follow=false;$('b-loc').setAttribute('aria-pressed','false')});
  setTiles(cfg.tiles!==undefined?cfg.tiles:navigator.onLine);
}
function fitAll(){if(map)map.fitBounds(L.latLngBounds(P.map(p=>[p.la,p.lo])),{padding:[30,30]})}
let tileErr=0;
function setTiles(on){
  if(!map)return;cfg.tiles=on;saveCfg();$('b-tiles').setAttribute('aria-pressed',on?'true':'false');
  if(on){if(!tiles){tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,maxNativeZoom:19,crossOrigin:true});tiles.on('tileerror',()=>{if(++tileErr>8&&cfg.tiles){tileErr=0;setTiles(false);toast('Sem internet: a usar o mapa simples.')}});tiles.on('tileload',()=>tileErr=0)}
    tiles.addTo(map);map.removeLayer(vecG);frPolys.forEach(p=>p.setStyle({fillOpacity:0}))}
  else{if(tiles)map.removeLayer(tiles);vecG.addTo(map);frPolys.forEach(p=>p.setStyle({fillOpacity:.65}))}
}
$('b-tiles').addEventListener('click',()=>setTiles(!cfg.tiles));
$('b-fit').addEventListener('click',()=>{if(legL)clearLeg();follow=false;$('b-loc').setAttribute('aria-pressed','false');fitAll()});
function routeLine(path){const D=dark();return [L.polyline(path,{color:D?'#0b3d91':'#1557b0',weight:10,opacity:1,interactive:false,lineCap:'round',lineJoin:'round'}),L.polyline(path,{color:'#4285f4',weight:6.5,opacity:1,interactive:false,lineCap:'round',lineJoin:'round'})]}
const pinIcon=(k,t)=>L.divIcon({className:'',html:'<div class="pin '+k+'"><b>'+t+'</b></div>',iconSize:[34,34],iconAnchor:[17,40]});
function showLeg(i){
  if(!map)return;clearLeg(true);
  const [a,c]=R.legs[i],pts=R.order.concat([R.order[0]]),path=R.path.slice(a,c).flat(),A=gpos(pts[a]),B=gpos(pts[c]);
  const ln=routeLine(path);
  legL=L.layerGroup(ln.concat([
    L.marker([A.la,A.lo],{icon:pinIcon('s','I'),zIndexOffset:1000,title:'Início'}).bindTooltip('Início: '+esc(G[pts[a]][0].n),{direction:'top',offset:[0,-38]}).on('click',()=>openSheet(pts[a])),
    L.marker([B.la,B.lo],{icon:pinIcon('e','F'),zIndexOffset:1000,title:'Fim'}).bindTooltip('Fim: '+esc(G[pts[c]][0].n),{direction:'top',offset:[0,-38]}).on('click',()=>openSheet(pts[c]))])).addTo(map);
  ln[1].bringToBack();ln[0].bringToBack();
  if(routeL)map.removeLayer(routeL);
  $('legtxt').innerHTML='Troço '+(i+1)+'<small>'+esc(G[pts[a]][0].loc)+' → '+esc(G[pts[c]][0].loc)+' · ~'+R.legs[i][2].toLocaleString('pt-PT')+' km</small>';
  $('legbar').classList.add('on');$('near').style.top='78px';
  follow=false;$('b-loc').setAttribute('aria-pressed','false');
  map.fitBounds(L.latLngBounds(path),{padding:[60,40]});
}
function clearLeg(keep){if(legL){map.removeLayer(legL);legL=null}$('legbar').classList.remove('on');$('near').style.top='';
  if(!keep&&routeL&&cfg.route!==false){routeL.addTo(map);routeL.getLayers().reverse().forEach(l=>l.bringToBack())}}
$('legclose').addEventListener('click',()=>{clearLeg();fitAll()});
$('b-route').addEventListener('click',e=>{if(legL){clearLeg();if(cfg.route===false){cfg.route=true;saveCfg();e.currentTarget.setAttribute('aria-pressed','true');routeL.addTo(map);routeL.getLayers().reverse().forEach(l=>l.bringToBack())}return}
  const on=e.currentTarget.getAttribute('aria-pressed')!=='true';e.currentTarget.setAttribute('aria-pressed',on);cfg.route=on;saveCfg();if(on){routeL.addTo(map);routeL.getLayers().reverse().forEach(l=>l.bringToBack())}else map.removeLayer(routeL)});
$('b-loc').addEventListener('click',e=>{startGPS();follow=true;e.currentTarget.setAttribute('aria-pressed','true');if(me&&map)map.setView([me.la,me.lo],Math.max(map.getZoom(),16));else toast('À procura do sinal GPS…')});
function paint(c){if(mk[c])mk[c].setStyle({fillColor:COL[st(c)]})}

function renderNext(){
  const n=nearestPending(),b=n?n.b:nextInRoute(),el=$('next');
  if(!b){el.innerHTML='Tudo concluído<small>Todas as placas estão marcadas</small>';el.dataset.b='';return}
  el.dataset.b=b;el.innerHTML=(n?'Mais perto por fazer: ':'Próxima da rota: ')+esc(G[b][0].n)+'<small>'+(n?esc(fmtD(n.d))+' · ':'')+'rota #'+RI[b]+' · toca para abrir</small>';
}
$('next').addEventListener('click',e=>{const b=e.currentTarget.dataset.b;if(b){flyTo(b);openSheet(b)}});
function flyTo(b){if(!map)return;const p=gpos(b);follow=false;$('b-loc').setAttribute('aria-pressed','false');map.setView([p.la,p.lo],Math.max(map.getZoom(),17))}

/* ---------- alterações de estado ---------- */
function setMany(changes,label){
  const prev={};changes.forEach(([c])=>prev[c]=S[c]?JSON.parse(JSON.stringify(S[c])):undefined);
  changes.forEach(([c,patch])=>{
    const cur=S[c]||{s:0};const nx=Object.assign({},cur,patch);
    if('s' in patch&&patch.s!==cur.s){nx.t=Date.now();
      if(patch.s===1&&me&&Date.now()-me.t<120000){const p=PC[c];nx.gla=+me.la.toFixed(6);nx.glo=+me.lo.toFixed(6);nx.acc=Math.round(me.acc);nx.gd=Math.round(dist(me.la,me.lo,p.la,p.lo))}
      else if(patch.s!==1){delete nx.gla;delete nx.glo;delete nx.acc;delete nx.gd}
      if(patch.s!==2){delete nx.r}
    }
    if(!nx.s&&!nx.n&&!nx.ph&&!nx.r)delete S[c];else S[c]=nx;
    paint(c);
  });
  save();refresh();
  if(label){vib(40);toast(label,()=>{Object.entries(prev).forEach(([c,v])=>{if(v===undefined)delete S[c];else S[c]=v;paint(c)});save();refresh();toast('Alteração anulada.')})}
}
function refresh(){renderProg();renderNext();if(curView==='list')renderList();if(curView==='route')renderRoute();if(curView==='rep')renderRep();if(sheetB)renderSheet()}

/* ---------- folha da paragem ---------- */
let sheetB=null;const thumbs={};
function openSheet(b){if(!G[b])return;sheetB=b;renderSheet();$('sheet').classList.add('on');$('scrim').classList.add('on');$('sheet').scrollTop=0;history.pushState({sheet:1},'')}
function closeSheet(fromPop){if(!sheetB)return;sheetB=null;$('sheet').classList.remove('on');$('scrim').classList.remove('on');Object.values(thumbs).forEach(u=>URL.revokeObjectURL(u));for(const k in thumbs)delete thumbs[k];if(!fromPop&&history.state&&history.state.sheet)history.back()}
$('scrim').addEventListener('click',()=>closeSheet());
addEventListener('popstate',()=>closeSheet(true));
function renderSheetMeta(){const el=$('sh-meta');if(!el||!sheetB)return;const p=gpos(sheetB);
  el.textContent=G[sheetB][0].f+' · rota #'+RI[sheetB]+', troço '+legOf(RI[sheetB])+(me?' · a '+fmtD(dist(me.la,me.lo,p.la,p.lo)):'')}
function renderSheet(){
  const b=sheetB,g=G[b],s=gstate(b),p=gpos(b);
  let h='<h2 id="sh-t">'+esc(g[0].n)+'</h2><div class="meta" id="sh-meta"></div>';
  h+='<div class="two">'+(s.d<g.length?'<button class="btn green" type="button" data-all="1">'+(g.length>1?'Todas instaladas':'Instalada')+'</button>':'<button class="btn alt" type="button" data-all="0">Desmarcar</button>')+
     '<a class="btn" href="'+gmapsTo(p.la,p.lo)+'" target="_blank" rel="noopener">Navegar</a></div>';
  g.forEach(q=>{const r=S[q.c]||{},v=r.s||0;
    h+='<div class="pole"><div class="hd"><b>'+esc(q.c)+' <span style="font-weight:500;color:var(--mute)">'+q.side+'</span></b><small>'+(r.t&&v?esc(NAMES[v])+' '+esc(fmtT(r.t))+(r.gd!=null?'<br>GPS a '+r.gd+' m':''):'')+'</small></div>'+
      '<div class="seg">'+[0,1,2].map(k=>'<button type="button" data-c="'+esc(q.c)+'" data-s="'+k+'" class="'+(v===k?'on':'')+'">'+NAMES[k]+'</button>').join('')+'</div>'+
      '<div class="extra'+(v===2||r.n?' on':'')+'">'+(v===2?'<select data-r="'+esc(q.c)+'" aria-label="Motivo do problema"><option value="">Escolhe o motivo…</option>'+REASONS.map(x=>'<option'+(r.r===x?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select>':'')+
      '<textarea data-n="'+esc(q.c)+'" rows="2" placeholder="Nota (opcional)">'+esc(r.n||'')+'</textarea></div>'+
      (v!==2&&!r.n?'<button type="button" class="btn alt" style="min-height:40px;margin-top:8px;font-weight:600" data-shownote="'+esc(q.c)+'">Adicionar nota</button>':'')+
      '<div class="ph" id="ph-'+esc(q.c)+'">'+(r.ph?'<img alt="Foto da placa '+esc(q.c)+'" data-img="'+esc(q.c)+'">':'')+
      '<label>'+(r.ph?'Trocar foto':'Tirar foto')+'<input type="file" accept="image/*" capture="environment" data-photo="'+esc(q.c)+'"></label>'+(r.ph?'<button type="button" class="rm" data-rmph="'+esc(q.c)+'">Apagar</button>':'')+'</div></div>'});
  $('shc').innerHTML=h;renderSheetMeta();
  g.forEach(async q=>{if(!(S[q.c]&&S[q.c].ph))return;const img=$('shc').querySelector('[data-img="'+q.c+'"]');if(!img)return;
    if(!thumbs[q.c]){const bl=await photoGet(q.c);if(!bl)return;thumbs[q.c]=URL.createObjectURL(bl)}img.src=thumbs[q.c]});
}
$('shc').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.s!==undefined&&t.dataset.c){const c=t.dataset.c,s=+t.dataset.s;if(st(c)!==s)setMany([[c,{s}]],c+': '+NAMES[s]);return}
  if(t.dataset.all!==undefined){const s=+t.dataset.all;setMany(G[sheetB].filter(q=>st(q.c)!==s).map(q=>[q.c,{s}]),s?G[sheetB][0].loc+': placas instaladas':'Paragem desmarcada');if(s){const nb=nextAfter(sheetB);if(nb)setTimeout(()=>toast('Próxima: '+G[nb][0].n+' ('+(me?fmtD(dist(me.la,me.lo,gpos(nb).la,gpos(nb).lo)):'rota')+')'),6200)}return}
  if(t.dataset.shownote){const ex=t.previousElementSibling;ex.classList.add('on');ex.querySelector('textarea').focus();t.remove();return}
  if(t.dataset.rmph){const c=t.dataset.rmph;confirmBox('Apagar a foto de '+c+'?').then(async ok=>{if(!ok)return;await photoDel(c);if(thumbs[c]){URL.revokeObjectURL(thumbs[c]);delete thumbs[c]}setMany([[c,{ph:false}]])})}
});
$('shc').addEventListener('change',async e=>{
  const t=e.target;
  if(t.dataset.r){setMany([[t.dataset.r,{r:t.value}]]);return}
  if(t.dataset.n!==undefined){setMany([[t.dataset.n,{n:t.value.trim()}]]);toast('Nota guardada.');return}
  if(t.dataset.photo&&t.files&&t.files[0]){const c=t.dataset.photo;toast('A guardar a foto…');
    try{const bl=await shrink(t.files[0]);await photoPut(c,bl);if(thumbs[c]){URL.revokeObjectURL(thumbs[c]);delete thumbs[c]}
      const patch={ph:true};if(st(c)===0)patch.s=1;setMany([[c,patch]],patch.s?c+': foto guardada e marcada como instalada':'Foto guardada.')}
    catch(err){toast('Não foi possível guardar a foto (espaço cheio?).')}}
});
function nextAfter(b){const n=nearestPending();if(n&&n.b!==b)return n.b;const i=R.order.indexOf(b);for(let k=1;k<=R.order.length;k++){const x=R.order[(i+k)%R.order.length];if(gstate(x).todo>0)return x}return null}

/* ---------- progresso ---------- */
function renderProg(){const n=P.length,d=P.filter(p=>st(p.c)===1).length,pr=P.filter(p=>st(p.c)===2).length;
  $('pct').textContent=Math.round(d/n*100)+'%';$('cnt').textContent=d+'/'+n+' placas';
  $('meter').innerHTML='<i style="width:'+d/n*100+'%;background:#3ce08a"></i><i style="width:'+pr/n*100+'%;background:#f2b33d"></i>'}

/* ---------- lista ---------- */
let flt='todo',sortBy='fr',Q='',lT=null;
const norm=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
function rowHtml(b,showLoc){const g=G[b],s=gstate(b),p=gpos(b),c=s.full?COL[1]:s.pr?COL[2]:s.d?'#7a8a96':COL[0];
  return '<button class="row" type="button" data-b="'+esc(b)+'"><span class="pill" style="background:'+c+'">'+s.d+'/'+s.n+'</span><span><b>'+esc(showLoc?g[0].n:g[0].place)+'</b><small>'+esc(b)+' · rota #'+RI[b]+(s.pr?' · '+s.pr+' com problema':'')+'</small></span><span class="d">'+(me?esc(fmtD(dist(me.la,me.lo,p.la,p.lo))):'')+'</span></button>'}
function renderList(){
  const q=norm(Q);
  let keys=GK.filter(b=>{const s=gstate(b);if(flt==='todo'&&s.todo===0)return false;if(flt==='done'&&!s.full)return false;if(flt==='prob'&&!s.pr)return false;return !q||norm(G[b][0].n+' '+b+' '+G[b][0].f).includes(q)});
  if(!keys.length){$('list').innerHTML='<p class="empty">'+(flt==='todo'&&!q?'Não falta nenhuma paragem.':'Nenhuma paragem com estes filtros.')+'</p>';return}
  if(sortBy==='near'){if(!me){$('list').innerHTML='<p class="empty">À espera do GPS para ordenar por distância…</p>';startGPS();return}
    keys.sort((a,b)=>{const A=gpos(a),B=gpos(b);return dist(me.la,me.lo,A.la,A.lo)-dist(me.la,me.lo,B.la,B.lo)});$('list').innerHTML=keys.map(b=>rowHtml(b,true)).join('');return}
  if(sortBy==='route'){keys.sort((a,b)=>RI[a]-RI[b]);$('list').innerHTML=keys.map(b=>rowHtml(b,true)).join('');return}
  const fr={};keys.forEach(b=>{const g=G[b][0];((fr[g.f]=fr[g.f]||{})[g.loc]=fr[g.f][g.loc]||[]).push(b)});
  $('list').innerHTML=Object.keys(fr).sort((a,b)=>a.localeCompare(b,'pt')).map(f=>{
    const all=GK.filter(b=>G[b][0].f===f),dp=all.flatMap(b=>G[b]).filter(p=>st(p.c)===1).length,tp=all.flatMap(b=>G[b]).length;
    return '<h2 class="fr">'+esc(f)+'<span>'+dp+'/'+tp+' placas</span></h2>'+Object.keys(fr[f]).sort((a,b)=>a.localeCompare(b,'pt')).map(l=>'<h3 class="loc">'+esc(l)+'</h3>'+fr[f][l].sort((a,b)=>G[a][0].n.localeCompare(G[b][0].n,'pt')).map(b=>rowHtml(b,false)).join('')).join('')}).join('');
}
const renderListThrottled=()=>{if(lT)return;lT=setTimeout(()=>{lT=null;renderList()},4000)};
$('list').addEventListener('click',e=>{const r=e.target.closest('[data-b]');if(r)openSheet(r.dataset.b)});
$('q').addEventListener('input',e=>{Q=e.target.value;renderList()});
const chipGroup=(id,attr,set)=>$(id).addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;$(id).querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b?'true':'false'));set(b.dataset[attr]);renderList()});
chipGroup('flt','f',v=>flt=v);chipGroup('srt','s',v=>{sortBy=v;if(v==='near')startGPS()});

/* ---------- rota ---------- */
function renderRoute(){
  const pts=R.order.concat([R.order[0]]),tot=R.legs.reduce((s,l)=>s+l[2],0);
  $('rsum').textContent='Volta de cerca de '+Math.round(tot)+' km pelas '+R.order.length+' paragens, a começar e a acabar na Av. da Liberdade, em Nelas. Cada troço abre no Google Maps a partir de onde estás e só com as paragens que ainda faltam.';
  const nb=nextInRoute();$('b-nextroute').textContent=nb?'Próxima da rota: #'+RI[nb]+' '+G[nb][0].n:'Rota concluída';$('b-nextroute').dataset.b=nb||'';
  $('legs').innerHTML=R.legs.map(([a,c,km],i)=>{
    const own=pts.slice(a===0?0:a+1,c+1).filter((b,k,arr)=>!(c===R.order.length&&k===arr.length-1));
    const poles=own.flatMap(b=>G[b]),done=poles.filter(p=>st(p.c)===1).length,pend=own.filter(b=>gstate(b).todo>0);
    return '<div class="leg'+(done===poles.length?' done':'')+'"><h3>Troço '+(i+1)+'<span>'+done+'/'+poles.length+' placas</span></h3>'+
      '<p>'+esc(G[own[0]][0].loc)+' → '+esc(G[own[own.length-1]][0].loc)+' · ~'+km.toLocaleString('pt-PT')+' km · '+own.length+' paragens</p>'+
      '<details><summary>Ver paragens (#'+RI[own[0]]+' a #'+RI[own[own.length-1]]+')</summary><ol start="'+RI[own[0]]+'">'+own.map(b=>'<li class="'+(gstate(b).todo?'':'ok')+'"><button type="button" data-b="'+esc(b)+'">'+esc(G[b][0].n)+'</button></li>').join('')+'</ol></details>'+
      (pend.length?'<a class="btn" href="'+gmapsMulti(pend)+'" target="_blank" rel="noopener">Abrir no Google Maps ('+pend.length+' por fazer)</a>':'<div class="btn alt" style="cursor:default">Troço concluído</div>')+
      '<button class="btn alt" type="button" data-leg="'+i+'">Ver no mapa</button></div>'}).join('');
}
$('v-route').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
  if(t.dataset.leg!==undefined){show('map');setTimeout(()=>showLeg(+t.dataset.leg),30);return}
  if(t.dataset.b){openSheet(t.dataset.b);return}
  if(t.id==='b-nextroute'&&t.dataset.b){show('map');flyTo(t.dataset.b);openSheet(t.dataset.b)}});

/* ---------- relatório ---------- */
function stats(){const n=P.length,d=P.filter(p=>st(p.c)===1),pr=P.filter(p=>st(p.c)===2);
  return{n,d:d.length,pr:pr.length,todo:n-d.length-pr.length,today:d.filter(p=>today(S[p.c].t)).length,gdone:GK.filter(b=>gstate(b).full).length,ph:P.filter(p=>S[p.c]&&S[p.c].ph).length,probs:pr}}
function renderRep(){const s=stats();
  $('stats').innerHTML=[[s.d+'/'+s.n,'placas instaladas'],[s.today,'instaladas hoje'],[s.todo,'por instalar'],[s.pr,'com problema'],[s.gdone+'/'+GK.length,'paragens concluídas'],[s.ph,'fotos tiradas']].map(([b,t])=>'<div class="stat"><b>'+esc(b)+'</b><span>'+t+'</span></div>').join('');
  const fr={};P.forEach(p=>{const o=fr[p.f]=fr[p.f]||{n:0,d:0,pr:0};o.n++;if(st(p.c)===1)o.d++;if(st(p.c)===2)o.pr++});
  $('frbars').innerHTML=Object.keys(fr).sort((a,b)=>a.localeCompare(b,'pt')).map(f=>{const o=fr[f];return '<div class="frbar"><div><span>'+esc(f)+'</span><b>'+o.d+'/'+o.n+'</b></div><div class="tr"><i style="width:'+o.d/o.n*100+'%;background:var(--done)"></i><i style="width:'+o.pr/o.n*100+'%;background:var(--prob)"></i></div></div>'}).join('');
  $('tech').value=cfg.tech||'';$('wake').checked=!!cfg.wake;$('vib').checked=cfg.vib!==false;$('rad').value=String(cfg.rad);$('navpad').value=String(cfg.navpad);
}
$('tech').addEventListener('change',e=>{cfg.tech=e.target.value.trim();saveCfg()});
$('vib').addEventListener('change',e=>{cfg.vib=e.target.checked;saveCfg()});
$('rad').addEventListener('change',e=>{cfg.rad=+e.target.value;saveCfg()});
$('navpad').addEventListener('change',e=>{cfg.navpad=+e.target.value;saveCfg();applyPad();relayout()});
function summaryText(){const s=stats(),d=new Date().toLocaleDateString('pt-PT');
  let t='Placas MOBI Nelas — '+d+(cfg.tech?' — '+cfg.tech:'')+'\nInstaladas: '+s.d+'/'+s.n+' ('+Math.round(s.d/s.n*100)+'%)\nHoje: '+s.today+'\nPor instalar: '+s.todo+'\nCom problema: '+s.pr;
  if(s.probs.length)t+='\n\nProblemas:\n'+s.probs.map(p=>'• '+p.c+' '+p.n+': '+((S[p.c].r||'sem motivo')+(S[p.c].n?' — '+S[p.c].n:''))).join('\n');
  return t}
function csv(){const q=v=>{v=String(v??'');return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  return '﻿'+['codigo;paragem;freguesia;rota;estado;motivo;nota;data_hora;gps_lat;gps_lon;gps_precisao_m;distancia_paragem_m;foto;paragem_lat;paragem_lon;tecnico'].concat(
    P.slice().sort((a,b)=>RI[a.base]-RI[b.base]||a.c.localeCompare(b.c)).map(p=>{const r=S[p.c]||{};return[p.c,p.n,p.f,RI[p.base],NAMES[r.s||0],r.r||'',r.n||'',r.t&&r.s?fmtT(r.t):'',r.gla??'',r.glo??'',r.acc??'',r.gd??'',r.ph?'fotos/'+p.c+'.jpg':'',p.la,p.lo,cfg.tech||''].map(q).join(';')})).join('\n')}
const stamp=()=>new Date().toISOString().slice(0,10);
async function deliver(blob,name,text){
  const f=new File([blob],name,{type:blob.type});
  try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:name,text:text||name});return}}catch(e){if(e&&e.name==='AbortError')return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast('Ficheiro guardado nas Transferências.');
}
$('b-share').addEventListener('click',async()=>{const t=summaryText();
  try{if(navigator.share){await navigator.share({text:t});return}}catch(e){if(e&&e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(t);toast('Resumo copiado. Cola no WhatsApp.')}catch(e){toast('Não foi possível partilhar neste navegador.')}});
$('b-csv').addEventListener('click',()=>deliver(new Blob([csv()],{type:'text/csv'}),'placas-nelas-'+stamp()+'.csv'));
$('b-zip').addEventListener('click',async()=>{
  if(!window.JSZip){toast('A preparar… tenta de novo dentro de segundos.');return}
  toast('A preparar o ZIP…');const z=new JSZip();z.file('relatorio.csv',csv());z.file('resumo.txt',summaryText());
  for(const p of P){if(S[p.c]&&S[p.c].ph){const bl=await photoGet(p.c);if(bl)z.file('fotos/'+p.c+'.jpg',bl)}}
  const blob=await z.generateAsync({type:'blob'});deliver(blob,'placas-nelas-'+stamp()+'.zip',summaryText())});
$('b-bak').addEventListener('click',()=>deliver(new Blob([JSON.stringify({app:'placas-nelas',v:1,exportado:new Date().toISOString(),tecnico:cfg.tech,estado:S})],{type:'application/json'}),'placas-nelas-copia-'+stamp()+'.json'));
$('b-imp').addEventListener('click',()=>$('impf').click());
$('impf').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const j=JSON.parse(await f.text());if(j.app!=='placas-nelas'||!j.estado)throw 0;let n=0;
    Object.entries(j.estado).forEach(([c,r])=>{if(!PC[c]||!r)return;const cur=S[c];if(!cur||(r.t||0)>(cur.t||0)){S[c]=Object.assign({},r,{ph:cur&&cur.ph||false});n++;paint(c)}});
    save();refresh();toast(n+' postes atualizados a partir da cópia'+(j.tecnico?' de '+j.tecnico:'')+'.')}
  catch(err){toast('Este ficheiro não é uma cópia desta app.')}});
$('b-reset').addEventListener('click',async()=>{if(!(await confirmBox('Apagar o estado de todas as 154 placas e todas as fotos? Não dá para anular.')))return;
  S={};save();try{const d=await db();d.transaction('photos','readwrite').objectStore('photos').clear()}catch(e){}P.forEach(p=>paint(p.c));refresh();toast('Progresso apagado.')});

/* ecrã ligado */
let lock=null;
async function wake(on){cfg.wake=on;saveCfg();try{if(on&&'wakeLock' in navigator){lock=await navigator.wakeLock.request('screen')}else if(lock){await lock.release();lock=null}}catch(e){if(on)toast('Este telemóvel não deixa manter o ecrã ligado.')}}
$('wake').addEventListener('change',e=>wake(e.target.checked));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&cfg.wake)wake(true)});

/* ---------- navegação entre ecrãs ---------- */
let curView='map';
function show(v){curView=v;document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id==='v-'+v));
  document.querySelectorAll('#tabs button').forEach(b=>{if(b.dataset.v===v)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  if(v==='map'&&map)setTimeout(()=>map.invalidateSize(),0);if(v==='list')renderList();if(v==='route')renderRoute();if(v==='rep')renderRep()}
$('tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b)show(b.dataset.v)});

/* ---------- arranque ---------- */
$('ver').textContent='Versão '+VERSION+'.';
buildMap();renderProg();renderNext();startGPS();if(cfg.wake)wake(true);
if('serviceWorker' in navigator&&location.protocol==='https:'){
  const had=!!navigator.serviceWorker.controller;let reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had||reloaded)return;
    if(sheetB){toast('Há uma versão nova da app. Aplica-se quando voltares a abrir.');return}
    reloaded=true;location.reload()});
  navigator.serviceWorker.register('sw.js').catch(()=>{})}
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){}
}
