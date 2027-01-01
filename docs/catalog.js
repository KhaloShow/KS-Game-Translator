const CATALOG_PUBLIC_KEY="Fn4T6waie/dbjESh66D48GmG8AtQ+6E+OnypIa74+0k=";
(()=>{"use strict";
const raw="https://raw.githubusercontent.com/KhaloShow/KS-Game-Translator/main/", art="https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/";
const b64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const validID=s=>typeof s==="string"&&/^[1-9][0-9]{0,9}$/.test(s)&&Number(s)<=4294967295;
const variantNames={"":"العربية","ar-IQ":"العربية (العراق)","ar-SA":"العربية (السعودية)","ar-EG":"العربية (مصر)","ar-AE":"العربية (الإمارات)","ar-KW":"العربية (الكويت)","ar-JO":"العربية (الأردن)","ar-QA":"العربية (قطر)","ar-MA":"العربية (المغرب)","ar-LB":"العربية (لبنان)","ar-SY":"العربية (سوريا)","ar-OM":"العربية (عُمان)","ar-BH":"العربية (البحرين)","ar-DZ":"العربية (الجزائر)","ar-TN":"العربية (تونس)","ar-PS":"العربية (فلسطين)","ar-YE":"العربية (اليمن)","ar-LY":"العربية (ليبيا)","ar-SD":"العربية (السودان)","ar-MR":"العربية (موريتانيا)"};
const validVersion=s=>typeof s==="string"&&/^[0-9][A-Za-z0-9._-]{0,31}$/.test(s)&&!s.includes("..");
const text=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;};
function valid(g){
 if(!g||g.schema!==1||!validID(g.id)||!validVersion(g.version)||typeof g.name!=="string"||!g.name.trim()||Array.from(g.name).length>160||/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(g.name)||!Number.isSafeInteger(g.size)||g.size<=0||g.size>90*1024*1024||typeof g.sha256!=="string"||!(/^[a-f0-9]{64}$/).test(g.sha256)||typeof g.adapter!=="string"||!(/^[a-z0-9][a-z0-9-]{0,63}$/).test(g.adapter))return false;
 if(typeof g.image!=="string"||(g.image&&g.image!==art+g.id+"/library_600x900.jpg"))return false;
 const fields=["schema","id","name","version","size","sha256","url","status","image","adapter"];
 const owner=g.status==="ready-for-owner-upload";
 if(owner)fields.push("activation","file");
 if(Object.hasOwn(g,"variant")){if(!owner||!g.variant||!Object.hasOwn(variantNames,g.variant))return false;fields.push("variant");}
 if(Object.keys(g).length!==fields.length||fields.some(k=>!Object.hasOwn(g,k)))return false;
 // Adapter availability and exact canonical file are verified by the owner-only
 // GitHub generator. The viewer independently restricts the signed filename
 // to a single safe basename; it never follows a user-provided URL.
 if(owner){
  const suffix="-v"+g.version+".kspack";
  const prefix=g.id==="238320"&&g.adapter==="outlast-ue3-v1"?"KSOutlast":g.id==="414700"&&g.adapter==="outlast2-ue3-v1"&&g.name==="Outlast 2"?"KSOutlast2":null;return !!prefix&&g.activation==="trusted-owner-upload"&&g.url===""&&g.file===prefix+(g.variant?"-"+g.variant:"")+suffix;
 }
 return !g.variant&&g.id==="238320"&&g.adapter==="outlast-ue3-v1"&&g.status==="published"&&g.url===raw+"packages/"+g.id+".kspack";
}
async function verify(e,key){
 if(!e||Object.keys(e).length!==2||typeof e.payload!=="string"||typeof e.signature!=="string"||e.payload.length>87000||e.signature.length>100)throw Error("bad envelope");
 const p=b64(e.payload);
 if(!await crypto.subtle.verify("Ed25519",key,b64(e.signature),p))throw Error("bad signature");
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(p));
}
async function get(){
 // GitHub raw CDN can retain an outdated main-branch file even with a
 // cache-busting query. The public Contents API returns the exact current
 // branch metadata and content without authentication or user data.
 const url="https://api.github.com/repos/KhaloShow/KS-Game-Translator/contents/packages/index.json?ref=main";
 const r=await fetch(url,{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("unavailable");
 const length=Number(r.headers.get("content-length")||0);
 if(length>2*1024*1024)throw Error("catalog response too large");
 const body=await r.text();if(body.length>2*1024*1024)throw Error("catalog response too large");
 const m=JSON.parse(body);
 if(m.path!=="packages/index.json"||m.name!=="index.json"||m.type!=="file"||m.encoding!=="base64"||!Number.isSafeInteger(m.size)||m.size<1||m.size>1024*1024||typeof m.content!=="string"||!(/^[a-f0-9]{40}$/).test(m.sha||""))throw Error("unexpected index metadata");
 const bytes=b64(m.content.replace(/\s/g,""));
 if(bytes.length!==m.size)throw Error("index byte length mismatch");
 const prefix=new TextEncoder().encode("blob "+bytes.length+"\0"),blob=new Uint8Array(prefix.length+bytes.length);
 blob.set(prefix,0);blob.set(bytes,prefix.length);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1",blob)),n=>n.toString(16).padStart(2,"0")).join("");
 if(hash!==m.sha)throw Error("index blob hash mismatch");
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
function card(g,published=true,stale=false){
 const item=document.createElement("article");item.className="game";
 const visual=document.createElement("div");visual.className="game-art";visual.append(text("span","", "game-rings"),text("span","🎮"),text("i",published?"متاح":stale?"بيانات قديمة":"قيد التطوير"));
 if(g.image){
  const img=document.createElement("img");img.className="catalog-cover";img.alt="";img.loading="lazy";img.referrerPolicy="no-referrer";img.addEventListener("error",()=>img.remove(),{once:true});img.src=g.image;visual.append(img);
 }
 const content=document.createElement("div");content.className="game-content";
 const status=text("span","", published?"status available-status":"status pending-status");status.append(document.createElement("span"),document.createTextNode(published?" حزمة تعريب منشورة":stale?" قيد التطوير (بيانات قديمة)":" قيد التطوير"));
 const h=text("h3",g.name);h.dir="auto";const p=text("p",published?(g.variants?.length>1?"اختر نسختك داخل أداة KS: "+g.variants.map(v=>variantNames[v.variant||""]).join("، "):"النسخة "+g.version+(g.variants?.[0]?.variant?" · "+variantNames[g.variants[0].variant]:"")+" متاحة داخل أداة KS المتوافقة."):stale?"تعذّر تأكيد الحالة الحالية.":"نعمل على تجهيز التعريب واختباره.");
 content.append(status,h,p,text("span",published?"افتح مكتبة KS لتثبيت الحزمة المتوافقة":"حزمة التعريب غير متاحة بعد","locked"));if(published){const ask=text("button","طلب لغة أو لهجة أخرى","secondary ks-request-card-link");ask.type="button";ask.addEventListener("click",()=>globalThis.openKSSuggestion?.("locale",g.name));content.append(ask)}item.append(visual,content);return item;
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
 const grouped=new Map();for(const v of games){if(!grouped.has(v.id))grouped.set(v.id,{...v,variants:[]});grouped.get(v.id).variants.push(v)};const gameCards=[...grouped.values()];
 const count=(n,label)=>{const el=document.createElement("span");el.append(text("strong",error?"—":String(n)),document.createTextNode(" "+label));return el;};
 summary.replaceChildren(count(developing.length,"ألعاب قيد التطوير"),count(gameCards.length,"ألعاب متاحة للتعريب"));
 if(error){grid.replaceChildren(empty("تعذّر التحقق من قائمة الألعاب","حدّث الصفحة للمحاولة مرة أخرى. لا تُعرض قائمة غير مؤكدة."));return;}
 if(!games.length&&!developing.length){grid.replaceChildren(empty("لا توجد ألعاب مدرجة حالياً","ستظهر هنا الألعاب قيد التطوير والحزم المعتمدة بعد إضافتها."));return;}
 grid.replaceChildren(...gameCards.map(g=>card(g,true)),...developing.map(g=>card(g,false)));
}
async function staleFallback(){
 // A stale raw CDN response is NEVER sufficient to show a public package
 // as available. Only well-formed pending marker metadata may be displayed
 // as explicitly outdated, with no downloadable links.
 try{
  const r=await fetch(raw+"packages/index.json",{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw Error();
  const length=Number(r.headers.get("content-length")||0);if(length>1024*1024)throw Error();
  const body=await r.text();if(body.length>1024*1024)throw Error();
  const ix=JSON.parse(body);if(ix.schema!==1||!Array.isArray(ix.developing)||ix.developing.length>500||ix.developing.some(g=>!validDevelopment(g)))throw Error();
  const pending=ix.developing,summary=document.getElementById("catalog-summary"),grid=document.getElementById("game-catalog");
  summary.replaceChildren(text("span","— ألعاب قيد التطوير"),text("span","— حزم متاحة للتنزيل العام"));
  grid.replaceChildren(empty("تعذّر التحقق من آخر تحديث","تُعرض معلومات التطوير الاحتياطية فقط، وقد تكون قديمة. لا تُعرض الحزم المتاحة حتى يتم التحقق من القائمة الحديثة."),...pending.map(g=>card(g,false,true)));
 }catch{display([],[],true)}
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
  const seen=new Set(),names=new Map();for(const g of verified){const k=g.id+"|"+(g.variant||"");if(!valid(g)||seen.has(k)||(names.has(g.id)&&names.get(g.id)!==norm(g.name)))throw Error("bad record");seen.add(k);names.set(g.id,norm(g.name));}
  const pending=ix.developing===undefined?[]:ix.developing;
  if(!Array.isArray(pending)||pending.length>500||pending.some(g=>!validDevelopment(g)))throw Error("bad development list");
  const markers=new Set(),activePending=[];
  for(const g of pending){
   const key=norm(g.name)+":"+g.id;
   if(markers.has(key))continue;markers.add(key);
   const matches=verified.filter(v=>norm(v.name)===norm(g.name)&&(!g.id||v.id===g.id));
   if(new Set(matches.map(x=>x.id)).size!==1)activePending.push(g);
  }
  display(verified,activePending);
 }catch{await staleFallback()}finally{busy=false}
}
run();
window.addEventListener("pageshow",e=>{if(e.persisted&&Date.now()-last>300000)run()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-last>300000)run()});
window.setInterval(()=>{if(!document.hidden&&Date.now()-last>300000)run()},305000);
})();