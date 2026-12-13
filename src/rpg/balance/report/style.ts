// The report page's style sheet and script (owner: REPORTS), inlined into every HTML report: no outside hosts, no
// fonts or scripts from the net. Colours are the dataviz reference palette (light and dark chosen, not flipped):
// sequential blue for magnitude, blue and red with a grey midpoint for above and below a reference, status colours
// only with an icon and a word. Browser-safe: plain strings.

export const CSS = `
:root{color-scheme:light;
--page:#f9f9f9;--surface:#ffffff;--ink:#191919;--ink2:#666666;--grid:#e7e7e7;--axis:#c2c2c2;--ring:rgba(11,11,11,.10);--wash:rgba(37,125,224,.08);
--s1:#257de0;--s2:#f47230;--s3:#00b894;--s4:#f2a600;
--q0:#cce3fd;--q1:#9dc8f7;--q2:#6aabf1;--q3:#338ced;--q4:#2370cd;--q5:#1757ac;--q6:#0e3d7e;
--qt0:#191919;--qt1:#191919;--qt2:#191919;--qt3:#ffffff;--qt4:#ffffff;--qt5:#ffffff;--qt6:#ffffff;
--blue:#257de0;--red:#ec4647;--mid:#efefef;
--good:#0aac23;--warn:#fbb315;--serious:#f18a59;--critical:#dc3c3d;--goodText:#006c10}
@media (prefers-color-scheme:dark){:root:where(:not([data-theme="light"])){color-scheme:dark;
--page:#0b0b0b;--surface:#191919;--ink:#efefef;--ink2:#9c9c9c;--grid:#303030;--axis:#474747;--ring:rgba(255,255,255,.10);--wash:rgba(51,140,237,.12);
--s1:#338ced;--s2:#e76624;--s3:#00a888;--s4:#d28e05;
--q0:#0e3d7e;--q1:#1757ac;--q2:#2370cd;--q3:#338ced;--q4:#6aabf1;--q5:#9dc8f7;--q6:#cce3fd;
--qt0:#ffffff;--qt1:#ffffff;--qt2:#ffffff;--qt3:#ffffff;--qt4:#191919;--qt5:#191919;--qt6:#191919;
--blue:#338ced;--red:#eb6263;--mid:#383838;--goodText:#53c556}}
:root[data-theme="dark"]{color-scheme:dark;
--page:#0b0b0b;--surface:#191919;--ink:#efefef;--ink2:#9c9c9c;--grid:#303030;--axis:#474747;--ring:rgba(255,255,255,.10);--wash:rgba(51,140,237,.12);
--s1:#338ced;--s2:#e76624;--s3:#00a888;--s4:#d28e05;
--q0:#0e3d7e;--q1:#1757ac;--q2:#2370cd;--q3:#338ced;--q4:#6aabf1;--q5:#9dc8f7;--q6:#cce3fd;
--qt0:#ffffff;--qt1:#ffffff;--qt2:#ffffff;--qt3:#ffffff;--qt4:#191919;--qt5:#191919;--qt6:#191919;
--blue:#338ced;--red:#eb6263;--mid:#383838;--goodText:#53c556}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--page);color:var(--ink);font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
a{color:inherit}
code,pre{font:12.5px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
pre{white-space:pre-wrap;word-break:break-all;background:var(--page);border:1px solid var(--ring);border-radius:6px;padding:6px 8px;margin:4px 0}
header.top{background:var(--surface);border-bottom:1px solid var(--ring);padding:14px 16px 10px}
header.top h1{font-size:22px;line-height:1.2;margin:0 0 4px}
header.top .sub{color:var(--ink2);font-size:13px;margin:0}
.theme{float:right;display:flex;gap:2px;border:1px solid var(--ring);border-radius:8px;padding:2px;margin-left:8px}
.theme button{font:inherit;font-size:12px;border:0;background:none;color:var(--ink2);padding:3px 8px;border-radius:6px;cursor:pointer}
.theme button[aria-pressed="true"]{background:var(--page);color:var(--ink);font-weight:600}
nav.toc{position:sticky;top:0;z-index:5;background:var(--surface);border-bottom:1px solid var(--ring);overflow-x:auto;white-space:nowrap;padding:6px 10px;scrollbar-width:thin}
nav.toc a{display:inline-block;font-size:13px;color:var(--ink2);text-decoration:none;padding:4px 8px;border-radius:6px}
nav.toc a:hover,nav.toc a:focus{background:var(--wash);color:var(--ink)}
nav.toc a.missing{opacity:.55}
main{max-width:1360px;margin:0 auto;padding:8px 12px 40px}
section.s{background:var(--surface);border:1px solid var(--ring);border-radius:10px;padding:14px 14px 10px;margin:14px 0}
section.s>h2{font-size:18px;margin:0 0 6px}
.missingline{color:var(--ink2);margin:0}
article.res{border-top:1px solid var(--grid);padding-top:12px;margin-top:12px}
article.res:first-of-type{border-top:0;margin-top:4px;padding-top:0}
article.res h3{font-size:16px;margin:0 0 2px}
.meta{color:var(--ink2);font-size:12.5px;margin:0 0 6px;overflow-wrap:anywhere}
.meta code{font-size:12px}
p.sum{margin:6px 0 8px;max-width:75ch}
figure.tb{margin:12px 0 4px}
figure.tb h4{font-size:14.5px;margin:0 0 2px}
figure.tb .desc{color:var(--ink2);font-size:13px;margin:0 0 6px;max-width:80ch}
.ctl{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:4px 0 6px;font-size:13px;color:var(--ink2)}
.ctl input[type=search]{font:inherit;font-size:14px;padding:5px 8px;border:1px solid var(--axis);border-radius:6px;background:var(--surface);color:var(--ink);min-width:0;width:200px;max-width:100%}
.ctl label{display:inline-flex;gap:4px;align-items:center}
.scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--grid);border-radius:8px;max-width:100%;overscroll-behavior-x:contain}
table.g{font-variant-ligatures:none;border-collapse:separate;border-spacing:0;font-size:13px;font-variant-numeric:tabular-nums;width:max-content;min-width:100%}
table.g th,table.g td{padding:5px 8px;border-bottom:1px solid var(--grid);text-align:right;vertical-align:top;background:var(--surface)}
table.g th{position:sticky;top:0;z-index:2;font-weight:600;text-align:right;vertical-align:bottom;background:var(--surface);border-bottom:1px solid var(--axis)}
table.g th:first-child,table.g td:first-child{position:sticky;left:0;z-index:1;text-align:left;max-width:180px;min-width:110px;box-shadow:1px 0 0 var(--grid)}
table.g th:first-child{z-index:3}
table.g td.t,table.g th.t{text-align:left}
table.g td:first-child .grp{display:block;color:var(--ink2);font-size:11.5px;font-weight:400}
th button.sort{font:inherit;font-weight:600;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:inherit;display:inline-flex;flex-direction:column;align-items:flex-end;gap:1px}
th.t button.sort,th:first-child button.sort{align-items:flex-start}
th button.sort .arrow{font-size:10px;color:var(--ink2);min-height:10px}
th .unit{font-weight:400;color:var(--ink2);font-size:11.5px}
.pv{display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:500;color:var(--ink2);border:1px solid var(--axis);border-radius:9px;padding:0 6px;line-height:16px;white-space:nowrap}
.pv-target{border-style:dashed}
.pv-hypothesis{border-style:dotted;font-style:italic}
.pv-derived{border-color:var(--grid)}
.pv-game{border-style:double;border-width:3px;line-height:12px}
td.pt,td.ph{font-style:italic;color:var(--ink2)}
.gl{font-style:normal;margin-right:2px}
.iv{display:block;color:var(--ink2);font-size:11px;white-space:nowrap}
.bd{display:block;font-size:11px;color:var(--ink2);white-space:normal}
.tg{display:block;font-size:11px;white-space:nowrap}
.mk{font-weight:700}
table.heat td.hc{min-width:76px;max-width:110px;text-align:center;vertical-align:middle;border-right:2px solid var(--surface);border-bottom:2px solid var(--surface);background:var(--cbg,var(--surface));color:var(--cfg,var(--ink))}
table.heat td.hc .iv,table.heat td.hc .bd,table.heat td.hc .tg{color:inherit;opacity:.88}
table.heat td.hc .v{font-weight:600;font-size:13.5px}
table.heat td.miss{outline:2px dashed var(--ink);outline-offset:-4px}
table.heat td.hc.none{background:var(--surface);color:var(--ink2)}
table.heat th{text-align:center}
table.heat th button.sort{align-items:center}
td[tabindex]:focus{outline:2px solid var(--ink);outline-offset:-2px}
.q0{--cbg:var(--q0);--cfg:var(--qt0)}.q1{--cbg:var(--q1);--cfg:var(--qt1)}.q2{--cbg:var(--q2);--cfg:var(--qt2)}.q3{--cbg:var(--q3);--cfg:var(--qt3)}.q4{--cbg:var(--q4);--cfg:var(--qt4)}.q5{--cbg:var(--q5);--cfg:var(--qt5)}.q6{--cbg:var(--q6);--cfg:var(--qt6)}
.dm3{--cbg:var(--red);--cfg:#ffffff}.dm2{--cbg:color-mix(in oklab,var(--red) 55%,var(--surface))}.dm1{--cbg:color-mix(in oklab,var(--red) 25%,var(--surface))}
.d0{--cbg:var(--mid)}
.dp1{--cbg:color-mix(in oklab,var(--blue) 25%,var(--surface))}.dp2{--cbg:color-mix(in oklab,var(--blue) 55%,var(--surface))}.dp3{--cbg:var(--blue);--cfg:#ffffff}
.scale{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:12px;color:var(--ink2);margin:6px 0 2px}
.scale .sw{display:inline-flex;align-items:center;gap:4px}
.scale .sw i{display:inline-block;width:18px;height:12px;border-radius:3px;background:var(--cbg);box-shadow:inset 0 0 0 1px var(--ring)}
.legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px 18px;font-size:13px}
.legend dt{font-weight:600;margin:0}
.legend dd{margin:0 0 6px;color:var(--ink2)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:8px 0}
.tile{border:1px solid var(--ring);border-radius:8px;padding:8px 10px;background:var(--surface)}
.tile .l{font-size:12px;color:var(--ink2)}
.tile .n.sm{font-size:15px;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:500}
.tile .n{font-size:22px;font-weight:600;line-height:1.2;overflow-wrap:anywhere}
.tile .x{font-size:12px;color:var(--ink2);overflow-wrap:anywhere}
.warnbox{border:1px solid var(--axis);border-left:4px solid var(--serious);border-radius:6px;padding:6px 10px;margin:8px 0;font-size:13.5px}
ul.tight{margin:4px 0;padding-left:20px}
ul.tight li{margin:2px 0}
.sev{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600;border-radius:10px;padding:1px 8px;border:1px solid var(--axis);white-space:nowrap}
.sev i{font-style:normal}
.sev-serious i,.sev-critical i,.sev-high i{color:var(--critical)}
.sev-look i{color:var(--serious)}
.sev-medium i,.sev-major i,.sev-moderate i{color:var(--serious)}
.sev-low i,.sev-minor i{color:var(--warn)}
.finding,ol.heads,main p,main li,main dd,main h3,main h4{overflow-wrap:anywhere}
main .scroll p,main .scroll li{overflow-wrap:normal}
details.fold{margin:6px 0}details.fold>summary{cursor:pointer;font-size:14px;font-weight:600;padding:8px 10px;border:1px solid var(--axis);border-radius:8px;background:var(--page);list-style-position:inside}
details.fold[open]>summary{margin-bottom:6px}
nav.toc{max-width:100vw}
.finding{border:1px solid var(--ring);border-radius:8px;padding:8px 10px;margin:8px 0}
.finding h4{margin:4px 0;font-size:14.5px}
.finding dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 10px;font-size:13px;margin:6px 0}
.finding dt{color:var(--ink2)}
.finding dd{margin:0;overflow-wrap:anywhere}
.bars{display:grid;grid-template-columns:minmax(90px,30%) 1fr;gap:4px 10px;align-items:center;font-size:13px;margin:6px 0}
.bars .bl{overflow-wrap:anywhere}
.bars .bl .grp{color:var(--ink2);font-size:11.5px;display:block}
.bars .tr{position:relative;height:26px;display:flex;align-items:center}
.bars .track{position:relative;flex:1;height:100%}
.bars .bar{position:absolute;top:7px;height:12px;background:var(--s1);border-radius:0 4px 4px 0}
.bars .bar.neg{border-radius:4px 0 0 4px}
.bars .whisk{position:absolute;top:12px;height:2px;background:var(--ink);opacity:.55}
.bars .zero{position:absolute;top:0;bottom:0;width:1px;background:var(--axis)}
.bars .tgt{position:absolute;top:2px;bottom:2px;width:0;border-left:1.5px dashed var(--ink2)}
.bars .bv{min-width:64px;padding-left:6px;font-variant-numeric:tabular-nums;white-space:nowrap}
.bars .bv .mk{margin-left:3px}
.chart{position:relative;margin:6px 0}
.chart svg{display:block;width:100%;height:auto;overflow:visible}
.chart .lg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--ink2);margin:0 0 4px}
.chart .lg span{display:inline-flex;align-items:center;gap:5px}
.chart .lg svg{width:22px;height:8px;display:inline}
#tip{position:fixed;z-index:20;pointer-events:none;background:var(--surface);color:var(--ink);border:1px solid var(--axis);border-radius:8px;padding:6px 9px;font-size:12.5px;max-width:320px;box-shadow:0 4px 16px rgba(0,0,0,.18);display:none}
#tip b{font-size:14px}
#tip .r{color:var(--ink2)}
details.tw{margin:4px 0 8px}
.cmd{position:relative}.cmd pre{padding-right:58px}
.cmd .copy{position:absolute;top:4px;right:4px;font:inherit;font-size:11.5px;border:1px solid var(--axis);border-radius:6px;background:var(--surface);color:var(--ink2);padding:2px 7px;cursor:pointer}
details.fgroup{border:1px solid var(--grid);border-radius:8px;padding:4px 10px;margin:6px 0}details.fgroup summary{cursor:pointer;font-size:14px}
.regress{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13.5px}
details.tw summary{cursor:pointer;font-size:13px;color:var(--ink2)}
details.repro summary{cursor:pointer;font-size:13px;color:var(--ink2)}
.notes{font-size:13px;color:var(--ink2)}
.chg-up .mk,.chg-down .mk{font-weight:700}
tr.chg-clear td{background:var(--wash)}
ol.heads{margin:6px 0;padding-left:22px}ol.heads li{margin:0 0 10px}ol.heads li p{margin:0}ol.heads li .meta{margin-top:2px}
table.g.heat.compact td.hc{min-width:38px;max-width:46px;width:42px;padding:3px 2px;line-height:1.15}
table.compact td.hc b{font-size:13px}
table.compact td.hc .tg,table.compact td.hc .st{display:block;font-size:10px;white-space:nowrap}
table.compact td.hc .st{font-weight:700}
table.compact th{vertical-align:bottom;padding:4px 2px}
table.compact th .vl{writing-mode:vertical-rl;transform:rotate(180deg);font-size:11.5px;font-weight:500;white-space:nowrap;max-height:96px;overflow:hidden;text-overflow:ellipsis}
table.g.compact td:first-child{font-size:12px;padding:3px 6px;min-width:92px;max-width:128px}
table.compact td.miss{outline-offset:-3px;outline-width:1.5px}
table.g.compact{min-width:0}
h4.rule{font-size:14px;margin:10px 0 2px}
tr.lz td{color:var(--ink2);font-style:italic;text-align:left}
.hidden{display:none!important}
@media (max-width:600px){body{font-size:14.5px}main{padding:4px 6px 30px}section.s{padding:10px 10px 8px;border-radius:8px}header.top h1{font-size:19px}
table.g th:first-child,table.g td:first-child{max-width:120px;min-width:92px}
table.heat td.hc{min-width:70px}.bars{grid-template-columns:minmax(80px,34%) 1fr}}
@media print{nav.toc,.theme,.ctl{display:none}section.s{break-inside:avoid-page}}
@media (forced-colors:active){table.heat td.miss{outline:2px dashed CanvasText}}
`;

/** The page's script: theme switch, sorting and filtering of every table, tooltips on cells, the curves drawn at the
 *  width of the screen. Labels come from the report's own data and are escaped before they enter the page. */
export const JS = `
(function(){
var d=document,root=d.documentElement;
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
// theme
var tb=d.querySelectorAll('.theme button');
function setTheme(t){if(t==='auto')root.removeAttribute('data-theme');else root.setAttribute('data-theme',t);
for(var i=0;i<tb.length;i++)tb[i].setAttribute('aria-pressed',String(tb[i].getAttribute('data-t')===t));
try{localStorage.setItem('bfg-report-theme',t);}catch(e){}drawAll();}
for(var i=0;i<tb.length;i++)tb[i].addEventListener('click',function(){setTheme(this.getAttribute('data-t'));});
var saved=null;try{saved=localStorage.getItem('bfg-report-theme');}catch(e){}
if(saved&&saved!=='auto'){root.setAttribute('data-theme',saved);}
for(var i=0;i<tb.length;i++)tb[i].setAttribute('aria-pressed',String(tb[i].getAttribute('data-t')===(saved||'auto')));
// folds: open on a desktop, folded on a phone; a section link opens the folds of its section
if(window.matchMedia&&window.matchMedia('(max-width: 700px)').matches)d.querySelectorAll('details[data-fold]').forEach(function(x){x.open=false;});
function openTo(id){var t=id&&d.getElementById(id);if(!t)return;t.querySelectorAll('details[data-fold]').forEach(function(x){x.open=true;});var p=t.closest&&t.closest('details[data-fold]');if(p)p.open=true;}
d.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(a)openTo(a.getAttribute('href').slice(1));});
if(location.hash)openTo(location.hash.slice(1));
// lazy rows: tables with many rows carry their cells as JSON; the rows are built when the table is shown
var GL={target:'\u25CE'};
function lzCell(col,c){var cls=[];if(c.h)cls.push('hc '+c.h);if(col.p==='target')cls.push('pt');else if(col.p==='hypothesis')cls.push('ph');if(c.m===0)cls.push('miss');if(col.t)cls.push('t');
 var s=c.v===null?'<span class="v" title="no value">\u2014</span>':'<span class="v">'+(col.g?'<span class="gl" aria-hidden="true">'+col.g+'</span>':'')+esc(c.v)+'</span>';
 if(c.i)s+='<span class="iv">'+esc(c.i)+'</span>';if(c.b&&c.b!==c.v)s+='<span class="bd">'+esc(c.b)+'</span>';
 if(c.t!==undefined)s+='<span class="tg">'+GL.target+' '+esc(c.t)+(c.m===2?'<span class="mk" title="meets through the other gun of the shared column"> \u2713*</span>':c.m===1?'<span class="mk" title="meets the target"> \u2713</span>':c.m===0?'<span class="mk" title="does not meet the target"> \u2715</span>':'')+'</span>';
 else if(c.m===0)s+='<span class="tg"><span class="mk">\u2715</span> misses</span>';
 if(c.r)s+='<span class="bd">'+esc(c.r)+'</span>';if(!c.h&&c.o&&c.v===null)s+='<span class="bd">'+esc(c.o)+'</span>';
 return {cls:cls.join(' '),html:s};}
function lzAria(row,col,c){var b=[row+', '+col.l,(c.v===null?'no value':c.v)+' ('+col.p+')'];if(c.i)b.push('interval '+c.i);var m=[];if(c.n!==undefined)m.push(c.n+' runs');if(c.d!==undefined)m.push('sd '+c.d);if(m.length)b.push(m.join(', '));
 if(c.b)b.push('band '+c.b);if(c.t!==undefined)b.push('target '+c.t+(c.m===2?', met through the other gun':c.m===1?', met':c.m===0?', not met':''));else if(c.m===0)b.push('does not meet its target');if(c.r)b.push('STATS: '+c.r);if(c.o)b.push(String(c.o).replace(/;/g,','));return b.join('; ');}
function build(tb){if(!tb||!tb.getAttribute('data-lazy'))return;var el2=d.getElementById(tb.getAttribute('data-lazy'));tb.removeAttribute('data-lazy');if(!el2)return;
 var data=JSON.parse(el2.textContent),out=[];
 data.rows.forEach(function(r){var h='<tr data-row="'+esc(r[0]+' '+r[1]+' '+r[2])+'"><td class="t"><span>'+esc(r[0])+'</span>'+(r[1]?'<span class="grp">'+esc(r[1])+'</span>':'')+'</td>';
  for(var i=0;i<data.cols.length;i++){var col=data.cols[i],c=r[i+3],x=lzCell(col,c);var more=(c.n!==undefined||c.i||c.b||c.t!==undefined||c.m!==undefined||c.r||c.o);
   h+='<td'+(x.cls?' class="'+x.cls+'"':'')+(c.s!==undefined?' data-v="'+c.s+'"':'')+(more?' tabindex="0" aria-label="'+esc(lzAria(r[0],col,c))+'"':'')+'>'+x.html+'</td>';}
  out.push(h+'</tr>');});
 tb.innerHTML=out.join('');}
function buildHtml(el){var id=el.getAttribute('data-lazyhtml');if(!id)return;el.removeAttribute('data-lazyhtml');var el3=d.getElementById(id);if(el3)el.innerHTML=JSON.parse(el3.textContent);}
function buildIn(el){if(!el)return;if(el.matches&&el.matches('tbody[data-lazy]'))build(el);if(el.matches&&el.matches('[data-lazyhtml]'))buildHtml(el);
 if(el.querySelectorAll){el.querySelectorAll('[data-lazyhtml]').forEach(buildHtml);el.querySelectorAll('tbody[data-lazy]').forEach(build);}}
d.querySelectorAll('details').forEach(function(x){x.addEventListener('toggle',function(){if(x.open)buildIn(x);});});
var LZ='tbody[data-lazy],[data-lazyhtml]';
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){io.unobserve(e.target);if(!e.target.closest('details:not([open])'))buildIn(e.target);}});},{rootMargin:'800px 0px'});
 d.querySelectorAll(LZ).forEach(function(x){io.observe(x);});}
else d.querySelectorAll(LZ).forEach(function(x){if(!x.closest('details:not([open])'))buildIn(x);});
// sorting
function key(td){if(!td)return '';var v=td.getAttribute('data-v');if(v!==null&&v!==''&&!isNaN(+v))return +v;return (td.textContent||'').trim().toLowerCase();}
d.querySelectorAll('table.g').forEach(function(tbl){
 var ths=tbl.querySelectorAll('thead th');
 ths.forEach(function(th,ci){var b=th.querySelector('button.sort');if(!b)return;
  b.addEventListener('click',function(){
   var dir=th.getAttribute('aria-sort')==='ascending'?'descending':'ascending';
   ths.forEach(function(o){o.removeAttribute('aria-sort');var a=o.querySelector('.arrow');if(a)a.textContent='';});
   th.setAttribute('aria-sort',dir);var ar=th.querySelector('.arrow');if(ar)ar.textContent=dir==='ascending'?'\\u25B2 low first':'\\u25BC high first';
   build(tbl.tBodies[0]);var body=tbl.tBodies[0],rows=Array.prototype.slice.call(body.rows);
   rows.sort(function(x,y){var a=key(x.cells[ci]),b2=key(y.cells[ci]);
    var ae=a===''||a===undefined,be=b2===''||b2===undefined;if(ae&&be)return 0;if(ae)return 1;if(be)return -1;
    var r=(typeof a==='number'&&typeof b2==='number')?a-b2:String(a).localeCompare(String(b2));return dir==='ascending'?r:-r;});
   rows.forEach(function(r){body.appendChild(r);});
  });});
});
// filtering
d.querySelectorAll('[data-filter-for]').forEach(function(inp){
 var tgt=d.getElementById(inp.getAttribute('data-filter-for'));if(!tgt)return;
 var count=d.getElementById(inp.getAttribute('data-filter-for')+'-n');
 inp.addEventListener('input',function(){buildIn(tgt);var q=inp.value.trim().toLowerCase(),shown=0;
  var items=tgt.querySelectorAll('[data-row]');
  items.forEach(function(r){var ok=!q||(r.getAttribute('data-row')||'').toLowerCase().indexOf(q)>=0;r.classList.toggle('hidden',!ok);if(ok)shown++;});
  if(count)count.textContent=shown+' of '+items.length+' shown';});
});
// severity filter of the findings
var sevs=d.querySelectorAll('input[data-sev]');
function sevFilter(){var on={};sevs.forEach(function(c){on[c.getAttribute('data-sev')]=c.checked;});
 d.querySelectorAll('.finding[data-severity]').forEach(function(f){f.classList.toggle('hidden',on[f.getAttribute('data-severity')]===false);});}
sevs.forEach(function(c){c.addEventListener('change',sevFilter);});
// tooltips
var tip=d.createElement('div');tip.id='tip';tip.setAttribute('role','tooltip');d.body.appendChild(tip);
function place(x,y){var w=tip.offsetWidth,h=tip.offsetHeight,vw=window.innerWidth,vh=window.innerHeight;
 var l=x+14,t=y+14;if(l+w>vw-6)l=Math.max(6,x-w-14);if(t+h>vh-6)t=Math.max(6,y-h-14);tip.style.left=l+'px';tip.style.top=t+'px';}
function showTip(html,x,y){tip.innerHTML=html;tip.style.display='block';place(x,y);}
function hideTip(){tip.style.display='none';}
var SEL='[data-tip],[aria-label][tabindex]';
function tipHtml(el){var t=el.getAttribute('data-tip');if(t)return t;var p=(el.getAttribute('aria-label')||'').split('; ');
 return p.map(function(x,i){return i===0?'<div class="r">'+esc(x)+'</div>':i===1?'<div><b>'+esc(x)+'</b></div>':'<div>'+esc(x)+'</div>';}).join('');}
function tipTarget(e){return e.target.closest?e.target.closest(SEL):null;}
d.addEventListener('pointerover',function(e){var el=tipTarget(e);if(!el||el.tagName==='BUTTON'||el.tagName==='INPUT')return;showTip(tipHtml(el),e.clientX,e.clientY);});
d.addEventListener('pointermove',function(e){if(tip.style.display==='block'&&tipTarget(e))place(e.clientX,e.clientY);});
d.addEventListener('pointerout',function(e){if(tipTarget(e))hideTip();});
d.addEventListener('focusin',function(e){var el=tipTarget(e);if(!el||el.tagName==='BUTTON'||el.tagName==='INPUT')return;var r=el.getBoundingClientRect();showTip(tipHtml(el),r.right,r.bottom);});
d.addEventListener('focusout',hideTip);
window.addEventListener('scroll',hideTip,{passive:true});
// copy buttons
d.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button.copy');if(!b)return;var pre=b.parentNode.querySelector('pre');var t=pre.textContent;
 function done(ok){b.textContent=ok?'Copied':'Select';setTimeout(function(){b.textContent='Copy';},1500);}
 function sel(){var r=d.createRange();r.selectNodeContents(pre);var s=window.getSelection();s.removeAllRanges();s.addRange(r);}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(function(){done(true);}).catch(function(){sel();done(false);});else{sel();done(false);}}catch(err){sel();done(false);}});
// curves
function nice(lo,hi,n){if(lo===hi){lo-=1;hi+=1;}var span=hi-lo,step=Math.pow(10,Math.floor(Math.log10(span/n))),err=span/n/step;
 if(err>=7.5)step*=10;else if(err>=3.5)step*=5;else if(err>=1.5)step*=2;var a=Math.floor(lo/step)*step,b=Math.ceil(hi/step)*step,t=[];
 for(var v=a;v<=b+step/2;v+=step)t.push(+v.toPrecision(12));return t;}
function fmt(v,u){if(v===null||v===undefined)return 'none';var a=Math.abs(v),s;
 if(Number.isInteger(v))s=a>=10000?v.toLocaleString('en-GB'):String(v);else if(a>=1000)s=Math.round(v).toLocaleString('en-GB');else if(a>=100)s=v.toFixed(0);else if(a>=10)s=v.toFixed(1);else if(a>=1)s=v.toFixed(2);else s=String(+v.toPrecision(2));
 return u==='%'?s+'%':u==='x'?s+'x':s;}
function css(n){return getComputedStyle(root).getPropertyValue(n).trim();}
function draw(box){
 var data=JSON.parse(box.querySelector('script[type="application/json"]').textContent);
 var host=box.querySelector('.plot');var W=Math.max(280,host.clientWidth||600);var phone=W<520;
 var H=phone?220:280,ml=phone?44:56,mr=phone?10:18,mt=10,mb=phone?40:34;var pw=W-ml-mr,ph=H-mt-mb;
 var xs=data.x.slice(),n=xs.length;var all=[];
 var pre=data.xLabel?String(data.xLabel)+' ':'';if(pre&&xs.every(function(x){return String(x).indexOf(pre)===0;}))xs=xs.map(function(x){return String(x).slice(pre.length);});
 var maxL=Math.max.apply(null,xs.map(function(x){return String(x).length;}));
 data.series.forEach(function(s){s.values.forEach(function(v,i){if(v!==null)all.push(v);if(s.low&&s.low[i]!==null)all.push(s.low[i]);if(s.high&&s.high[i]!==null)all.push(s.high[i]);});});
 if(!all.length){host.innerHTML='';return;}
 var vmin=Infinity;data.series.forEach(function(s){s.values.forEach(function(v){if(v!==null&&v<vmin)vmin=v;});});
 var lo=Math.min.apply(null,all),hi=Math.max.apply(null,all);if(vmin>=0&&lo<0)lo=0;if(lo>0&&lo<hi*0.5)lo=0;var ticks=nice(lo,hi,phone?4:5);lo=ticks[0];hi=ticks[ticks.length-1];
 function X(i){return ml+(n<=1?pw/2:i*pw/(n-1));}function Y(v){if(v<lo)v=lo;return mt+ph-(v-lo)/(hi-lo)*ph;}
 var o='<svg viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" role="img" aria-label="'+esc(data.title)+'">';
 ticks.forEach(function(t){o+='<line x1="'+ml+'" x2="'+(W-mr)+'" y1="'+Y(t)+'" y2="'+Y(t)+'" stroke="'+css('--grid')+'" stroke-width="1"/>';
  o+='<text x="'+(ml-6)+'" y="'+(Y(t)+4)+'" text-anchor="end" font-size="11" fill="'+css('--ink2')+'" style="font-variant-numeric:tabular-nums">'+esc(fmt(t,data.unit))+'</text>';});
 o+='<line x1="'+ml+'" x2="'+(W-mr)+'" y1="'+(mt+ph)+'" y2="'+(mt+ph)+'" stroke="'+css('--axis')+'" stroke-width="1"/>';
 var every=Math.max(1,Math.ceil(n/Math.max(2,Math.floor(pw/(maxL*6.5+12)))));
 for(var i=0;i<n;i+=every){o+='<text x="'+X(i)+'" y="'+(mt+ph+16)+'" text-anchor="middle" font-size="11" fill="'+css('--ink2')+'">'+esc(xs[i])+'</text>';}
 if(data.xLabel)o+='<text x="'+(ml+pw/2)+'" y="'+(H-4)+'" text-anchor="middle" font-size="11" fill="'+css('--ink2')+'">'+esc(data.xLabel)+'</text>';
 var mk={};(data.marks||[]).forEach(function(i){mk[i]=1;o+='<line x1="'+X(i)+'" x2="'+X(i)+'" y1="'+(mt+8)+'" y2="'+(mt+ph)+'" stroke="'+css('--axis')+'" stroke-width="1"/><text x="'+X(i)+'" y="'+(mt+7)+'" text-anchor="middle" font-size="9" fill="'+css('--ink2')+'">\u25BC</text>';});
 data.series.forEach(function(s){var col=s.slot?css('--s'+s.slot):css('--ink2');
  if(s.low&&s.high){var up=[],dn=[];for(var i=0;i<n;i++){if(s.low[i]!==null&&s.high[i]!==null){up.push(X(i)+','+Y(s.high[i]));dn.unshift(X(i)+','+Y(s.low[i]));}}
   if(up.length>1)o+='<polygon points="'+up.concat(dn).join(' ')+'" fill="'+col+'" opacity="0.12"/>';}
  var seg=[],paths=[];for(var i=0;i<n;i++){var v=s.values[i];if(v===null){if(seg.length)paths.push(seg);seg=[];}else seg.push(X(i)+','+Y(v));}if(seg.length)paths.push(seg);
  var dash=s.prov==='target'?' stroke-dasharray="6 4"':s.prov==='hypothesis'?' stroke-dasharray="2 3"':s.prov==='game'?' stroke-dasharray="1 3"':'';
  paths.forEach(function(p){o+='<polyline points="'+p.join(' ')+'" fill="none" stroke="'+col+'" stroke-width="'+(s.slot?2:1.5)+'" stroke-linejoin="round" stroke-linecap="round"'+dash+'/>';});
  if(s.slot)for(var i=0;i<n;i++){if(s.values[i]!==null&&n<=16)o+='<circle cx="'+X(i)+'" cy="'+Y(s.values[i])+'" r="3" fill="'+col+'" stroke="'+css('--surface')+'" stroke-width="1.5"/>';}
 });
 o+='<line class="xh" x1="0" x2="0" y1="'+mt+'" y2="'+(mt+ph)+'" stroke="'+css('--axis')+'" stroke-width="1" visibility="hidden"/>';
 o+='<rect x="'+ml+'" y="'+mt+'" width="'+pw+'" height="'+ph+'" fill="transparent" class="hit"/></svg>';
 host.innerHTML=o;
 var svg=host.querySelector('svg'),xh=svg.querySelector('.xh'),hit=svg.querySelector('.hit');
 function at(e){var r=svg.getBoundingClientRect();var px=(e.clientX-r.left)*W/r.width;var i=Math.round((px-ml)/(n<=1?1:pw/(n-1)));return Math.max(0,Math.min(n-1,i));}
 hit.addEventListener('pointermove',function(e){var i=at(e);xh.setAttribute('x1',X(i));xh.setAttribute('x2',X(i));xh.setAttribute('visibility','visible');
  var h='<div class="r">'+esc(data.x[i])+(mk[i]?' \u00B7 '+esc(data.markLabel||''):'')+'</div>';
  data.series.forEach(function(s){var v=s.values[i];var iv=(s.low&&s.low[i]!==null&&s.high[i]!==null)?' <span class="r">('+esc(fmt(s.low[i],data.unit))+' to '+esc(fmt(s.high[i],data.unit))+')</span>':'';
   h+='<div><b>'+esc(fmt(v,data.unit))+'</b>'+iv+' <span class="r">'+esc(s.glyph)+' '+esc(s.name)+' ('+esc(s.prov)+')</span></div>';});
  showTip(h,e.clientX,e.clientY);});
 hit.addEventListener('pointerleave',function(){xh.setAttribute('visibility','hidden');hideTip();});
}
function drawAll(){d.querySelectorAll('.chart[data-curve]').forEach(function(b){try{draw(b);}catch(e){}});}
var rt=null;window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(drawAll,120);});
if(window.matchMedia)window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',drawAll);
drawAll();
})();
`;
