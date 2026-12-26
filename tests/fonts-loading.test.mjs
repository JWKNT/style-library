import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const script=await readFile(new URL('../assets/app.js',import.meta.url),'utf8');
function setup({observer=true}={}){
 const handlers=new Map();
 const element=(props={})=>({hidden:false,tabIndex:0,attrs:{},...props,setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,fn){const a=this.events??={};(a[k]??=[]).push(fn);},focus(){document.activeElement=this;}});
 const tabs=[element({hash:'#fonts'}),element({hash:'#icons'}),element({hash:'#dropcaps'})];
 const panels=[element({id:'fonts'}),element({id:'icons'}),element({id:'dropcaps'})];const bar=element();const sample=element(), filter=element(), status=element();
 const groups=element({querySelector:()=>({value:''})});
 const examples=[['Wrenfold Text','Wrenfold Display'],['i0063: Ruffle','i0901: City bus'],['Thornwood']];
 panels.forEach((panel,i)=>{
   panel.items=examples[i].map(name=>element({dataset:{group:'serif'},querySelector(selector){
     if (selector==='h2') return i===1 ? null : {textContent:name};
     return {getAttribute:()=>`Download ${name} SVG`};
   }}));
   panel.querySelectorAll=()=>panel.items;
 });
 const items=Array.from({length:100},(_,i)=>element({dataset:{fontFamily:`Family ${i}`,fontUrl:`assets/Webfonts/font${i}.woff2`,fontFallback:'serif'},preview:{style:{},textContent:''},querySelector(){return this.preview;},getBoundingClientRect(){return {top:i*200,bottom:i*200+180};}}));
 const fontSet=[];const requested=[];let onIntersection;const observed=new Set();
 const document={activeElement:tabs[0],fonts:{add(f){fontSet.push(f);}},querySelector(s){return ({'.tabs':bar,'#font-groups':groups,'#find-asset':filter,'#matches':status,'#fonts':panels[0],'#icons':panels[1],'#dropcaps':panels[2],'#sample':sample})[s];},querySelectorAll(s){return ({'.tabs a':tabs,'.font-item':items,'.font-preview':items.map(i=>i.preview)})[s];}};
 const location={hash:''};const window={innerHeight:800,addEventListener(k,fn){handlers.set(k,fn);}};
 class IO{constructor(fn){onIntersection=fn;}observe(x){observed.add(x);}unobserve(x){observed.delete(x);}}
 class FontFace{constructor(family,url){this.family=family;this.url=url;}async load(){requested.push(this.url);return this;}}
 if(observer)window.IntersectionObserver=IO;
 const context={document,window,location,FontFace,IntersectionObserver:IO,requestAnimationFrame(fn){queueMicrotask(fn);},history:{replaceState(a,b,hash){location.hash=hash;},pushState(a,b,hash){location.hash=hash;}}};
 vm.runInNewContext(script,context);
 return {items,tabs,panels,groups,bar,sample,filter,status,document,location,requested,fontSet,observed,intersect:(index)=>onIntersection([{target:items[index],isIntersecting:true}])};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('font requests wait for an intersecting preview and load once',async()=>{
 const s=setup();assert.equal(s.requested.length,0);assert.equal(s.observed.size,100);
 s.intersect(3);await settle();assert.equal(s.requested.length,1);assert.equal(s.fontSet.length,1);
 assert.equal(s.items[3].dataset.fontStatus,'loaded');assert.match(s.items[3].preview.style.fontFamily,/Family 3/);
 s.intersect(3);await settle();assert.equal(s.requested.length,1);assert.equal(s.observed.size,99);
});
test('shared sample updates every preview, including fonts not loaded yet',()=>{
 const s=setup();s.sample.events.input[0]({target:{value:'Sphinx 0O1lI AV fi'}});
 assert.ok(s.items.every(i=>i.preview.textContent==='Sphinx 0O1lI AV fi'));assert.equal(s.requested.length,0);
});
test('tab clicks and keyboard keep panels and focus synchronized',()=>{
 const s=setup();s.tabs[1].events.click[0]({preventDefault(){}});assert.equal(s.location.hash,'#icons');assert.ok(s.panels[0].hidden);assert.ok(!s.panels[1].hidden);
 s.document.activeElement=s.tabs[1];s.bar.events.keydown[0]({key:'Home',preventDefault(){}});assert.equal(s.location.hash,'#fonts');assert.ok(!s.panels[0].hidden);assert.equal(s.document.activeElement,s.tabs[0]);
 s.bar.events.keydown[0]({key:'End',preventDefault(){}});assert.equal(s.location.hash,'#dropcaps');assert.ok(s.panels[0].hidden);assert.ok(!s.panels[2].hidden);
 s.bar.events.keydown[0]({key:'ArrowRight',preventDefault(){}});assert.equal(s.location.hash,'#fonts');assert.ok(s.panels[2].hidden);
});
test('browsers without IntersectionObserver load only nearby previews',async()=>{
 const s=setup({observer:false});await settle();assert.ok(s.requested.length>0);assert.ok(s.requested.length<10);
});
test('font loading is script-controlled with a no-script CSS fallback',async()=>{
 const page=await readFile(new URL('../index.html',import.meta.url),'utf8');
 assert.match(page,/<noscript><link rel="stylesheet" href="assets\/Webfonts\/fonts.css[^\"]*"><\/noscript>/);
 assert.doesNotMatch(page.replace(/<noscript>.*?<\/noscript>/gs,''),/rel="stylesheet" href="assets\/Webfonts\/fonts.css/);
 assert.match(script,/IntersectionObserver/);assert.match(script,/new FontFace/);
 assert.match(page,/data-font-family=/);assert.match(page,/data-font-url=/);
});

test('each tab keeps its own search and clears unmatched items on reset',()=>{
 const {filter,status,tabs,panels}=setup();
 function find(text) { filter.value=text; filter.events.input[0](); }
 function choose(i) { tabs[i].events.click[0]({preventDefault(){}}); }
 find('Wrenfold');
 assert.equal(status.textContent,'2 matches');
 choose(1);
 assert.equal(filter.value,'');
 assert.equal(filter.attrs['aria-controls'],'icons');
 find('i0063');
 assert.deepEqual(panels[1].items.map(item=>item.hidden),[false,true]);
 find('bus CITY');
 assert.deepEqual(panels[1].items.map(item=>item.hidden),[true,false]);
 choose(2);
 find('missing');
 assert.match(status.textContent,/No matches/);
 find('');
 assert.equal(status.textContent,'');
 assert.equal(panels[2].items[0].hidden,false);
 choose(0);
 assert.equal(filter.value,'Wrenfold');
 choose(1);
 assert.equal(filter.value,'bus CITY');
 assert.equal(status.textContent,'1 match');
 find('');
 assert.ok(panels[1].items.every(item=>!item.hidden));
});

test('typeface style combines with a name query and only applies to fonts',()=>{
 const {groups,filter,status,tabs,panels}=setup();
 const choose=value=>groups.events.change[0]({target:{value}});
 filter.value='Text';
 choose('mono');
 assert.match(status.textContent,/No matches in this style/);
 tabs[1].events.click[0]({preventDefault(){}});
 assert.ok(panels[1].items.every(item=>!item.hidden));
 tabs[0].events.click[0]({preventDefault(){}});
 assert.ok(panels[0].items.every(item=>item.hidden));
 choose('serif');
 assert.equal(status.textContent,'1 match');
 choose('');
 assert.equal(status.textContent,'1 match');
});
