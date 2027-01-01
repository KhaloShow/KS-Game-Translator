const CATALOG_PUBLIC_KEY="Fn4T6waie/dbjESh66D48GmG8AtQ+6E+OnypIa74+0k=";
(()=>{"use strict";
const raw="https://raw.githubusercontent.com/KhaloShow/KS-Game-Translator/main/", art="https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/";
const b64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const validID=s=>typeof s==="string"&&/^[1-9][0-9]{0,9}$/.test(s)&&Number(s)<=4294967295;
const validVersion=s=>typeof s==="string"&&/^[0-9][A-Za-z0-9._-]{0,31}$/.test(s)&&!s.includes("..");
const text=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;};
function valid(g){
 if(!g||g.schema!==1||!validID(g.id)||!validVersion(g.version)||typeof g.name!=="string"||!g.name.trim()||Array.from(g.name).length>160||/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(g.name)||!Number.isSafeInteger(g.size)||g.size<=0||g.size>90*1024*1024||typeof g.sha256!=="string"||!(/^[a-f0-9]{64}$/).test(g.sha256)||typeof g.adapter!=="string"||!(/^[a-z0-9][a-z0-9-]{0,63}$/).test(g.adapter))return false;
 if(typeof g.image!=="string"||(g.image&&g.image!==art+g.id+"/library_600x900.jpg"))return false;
 const fields=["schema","id","name","version","size","sha256","url","status","image","adapter"];
 const owner=g.status==="ready-for-owner-upload";
 if(owner)fields.push("activation","file");
 if(Object.keys(g).length!==fields.length||fields.some(k=>!Object.hasOwn(g,k)))return false;
 // Adapter availability and exact canonical file are verified by the owner-only
 // GitHub generator. The viewer independently restricts the signed filename
 // to a single safe basename; it never follows a user-provided URL.
 if(owner){
  const suffix="-v"+g.version+".kspack";
  return g.activation==="trusted-owner-upload"&&g.url===""&&typeof g.file==="string"&&g.file.endsWith(suffix)&&/^KS[A-Za-z0-9_]{1,48}$/.test(g.file.slice(0,-suffix.length));
 }
 return g.status==="published"&&g.url===raw+"packages/"+g.id+".kspack";
}
async function verify(e,key){
 if(!e||Object.keys(e).length!==2||typeof e.payload!=="string"||typeof e.signature!=="string"||e.payload.length>87000||e.signature.length>100)throw Error("bad envelope");
 const p=b64(e.payload);
 if(!await crypto.subtle.verify("Ed25519",key,b64(e.signature),p))throw Error("bad signature");
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(p));
}
async function get(){
 // A fresh query token prevents edge-cache reuse after owner uploads/removes
 // a package. No game names, local data or credentials are sent.
 const url=new URL(raw+"packages/index.json");
 url.searchParams.set("ks",String(Date.now()));
 const r=await fetch(url,{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("unavailable");
 const length=Number(r.headers.get("content-length")||0);if(length>2*1024*1024)throw Error("catalog too large");
 const body=await r.text();if(body.length>2*1024*1024)throw Error("catalog too large");
 return JSON.parse(body);
}
function card(g,published=true){
 const item=document.createElement("article");item.className="game";
 const visual=document.createElement("div");visual.className="game-art";visual.append(text("span","", "game-rings"),text("span","🎮"),text("i",published?"متاح":"قيد التطوير"));
 if(g.image){
  const img=document.createElement("img");img.className="catalog-cover";img.alt="";img.loading="lazy";img.referrerPolicy="no-referrer";img.addEventListener("error",()=>img.remove(),{once:true});img.src=g.image;visual.append(img);
 }
 const content=document.createElement("div");content.className="game-content";
 const status=text("span","", "status");status.append(document.createElement("span"),document.createTextNode(published?" حزمة تعريب منشورة":" قيد التطوير"));
 const h=text("h3",g.name);h.dir="auto";const p=text("p",published?"النسخة "+g.version+" متاحة داخل أداة KS المتوافقة.":"نعمل على تجهيز التعريب واختباره.");
 content.append(status,h,p,text("span",published?"افتح مكتبة KS لتثبيت الحزمة المتوافقة":"حزمة التعريب غير متاحة بعد","locked"));item.append(visual,content);return item;
}
function empty(title,description){
 const node=document.createElement("div");node.className="catalog-empty";
 const icon=text("span","◇","empty-icon");icon.setAttribute("aria-hidden","true");
 node.append(icon,text("h3",title),text("p",description));return node;
}
function validDevelopment(g){
 if(!g||Object.keys(g).length!==3||!Object.hasOwn(g,"id")||!Object.hasOwn(g,"name")||!Object.hasOwn(g,"image"))return false;
 if(typeof g.name!=="string"||!g.name.trim()||Array.from(g.name).length>160||/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(g.name)||/[\/\\]/.test(g.name)||/https?:|www\./i.test(g.name))return false;
 if(typeof g.id!=="string"||(g.id&&!validID(g.id))||typeof g.image!=="string")return false;
 return !g.image||(validID(g.id)&&g.image===art+g.id+"/library_600x900.jpg");
}
const norm=s=>s.normalize("NFC").trim().replace(/\s+/g," ").toLocaleLowerCase("en");
function display(games,developing=[],error=false){
 const summary=document.getElementById("catalog-summary"),grid=document.getElementById("game-catalog");
 const count=(n,label)=>{const el=document.createElement("span");el.append(text("strong",error?"—":String(n)),document.createTextNode(" "+label));return el;};
 summary.replaceChildren(count(developing.length,"ألعاب قيد التطوير"),count(games.length,"حزم متاحة للتنزيل العام"));
 if(error){grid.replaceChildren(empty("تعذّر التحقق من قائمة الألعاب","حدّث الصفحة للمحاولة مرة أخرى. لا تُعرض قائمة غير مؤكدة."));return;}
 if(!games.length&&!developing.length){grid.replaceChildren(empty("لا توجد ألعاب مدرجة حالياً","ستظهر هنا الألعاب قيد التطوير والحزم المعتمدة بعد إضافتها."));return;}
 grid.replaceChildren(...games.map(g=>card(g,true)),...developing.map(g=>card(g,false)));
}
let busy=false,last=0;
async function run(){
 if(busy||document.hidden)return;
 busy=true;last=Date.now();
 try{
  if(!crypto.subtle||location.protocol!=="https:"&&location.hostname!=="localhost")throw Error();
  const key=await crypto.subtle.importKey("raw",b64(CATALOG_PUBLIC_KEY),{name:"Ed25519"},false,["verify"]);
  const ix=await get();
  if(ix.schema!==1||!Array.isArray(ix.records)||ix.records.length>500)throw Error("bad index");
  const verified=await Promise.all(ix.records.map(e=>verify(e,key)));
  const seen=new Set();for(const g of verified){if(!valid(g)||seen.has(g.id))throw Error("bad record");seen.add(g.id);}
  const pending=ix.developing===undefined?[]:ix.developing;
  if(!Array.isArray(pending)||pending.length>500||pending.some(g=>!validDevelopment(g)))throw Error("bad development list");
  const markers=new Set(),activePending=[];
  for(const g of pending){
   const key=norm(g.name)+":"+g.id;
   if(markers.has(key))continue;markers.add(key);
   const matches=verified.filter(v=>norm(v.name)===norm(g.name)&&(!g.id||v.id===g.id));
   if(matches.length!==1)activePending.push(g);
  }
  display(verified,activePending);
 }catch{display([],[],true)}finally{busy=false}
}
run();
window.addEventListener("pageshow",e=>{if(e.persisted)run()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-last>15000)run()});
window.setInterval(()=>{if(!document.hidden&&Date.now()-last>60000)run()},65000);
})();