(()=>{"use strict";
const all=[];
let active=null;
function enhance(select){
  const label=document.querySelector('label[for="'+select.id+'"]');
  if(!label||!select.options.length)return;
  const wrap=document.createElement("div"),button=document.createElement("button"),list=document.createElement("div"),value=document.createElement("span"),arrow=document.createElement("span");
  const id=select.id+"-ks",labelId=id+"-label";
  label.id=labelId; label.htmlFor=id;
  wrap.className="ks-select";
  button.type="button";button.id=id;button.className="ks-select-trigger";button.setAttribute("role","combobox");button.setAttribute("aria-labelledby",labelId+" "+id+"-value");button.setAttribute("aria-haspopup","listbox");button.setAttribute("aria-expanded","false");button.setAttribute("aria-controls",id+"-list");button.setAttribute("aria-readonly","true");
  value.id=id+"-value";value.className="ks-select-value";arrow.className="ks-select-arrow";arrow.setAttribute("aria-hidden","true");
  button.append(value,arrow);list.id=id+"-list";list.className="ks-select-menu";list.setAttribute("role","listbox");list.setAttribute("aria-labelledby",labelId);list.hidden=true;
  const items=Array.from(select.options).map((opt,i)=>{
    const item=document.createElement("button"),caption=document.createElement("span"),check=document.createElement("span");
    item.type="button";item.id=id+"-option-"+i;item.tabIndex=-1;item.setAttribute("role","option");item.className="ks-select-option";caption.textContent=opt.textContent;check.className="ks-option-check";check.setAttribute("aria-hidden","true");item.append(caption,check);item.disabled=opt.disabled;list.append(item);
    item.addEventListener("click",()=>choose(i));return item;
  });
  let cursor=0,open=false;
  function sync(){
    const i=select.selectedIndex;value.textContent=select.options[i]?.textContent||"";
    items.forEach((item,j)=>item.setAttribute("aria-selected",String(j===i)));
    button.disabled=select.disabled;
  }
  function indicate(i){
    if(i<0||i>=items.length||items[i].disabled)return;
    cursor=i;items.forEach((item,j)=>item.classList.toggle("ks-option-active",j===i));
    button.setAttribute("aria-activedescendant",items[i].id);
    const item=items[i],top=item.offsetTop,bottom=top+item.offsetHeight;if(top<list.scrollTop)list.scrollTop=top;else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight;
  }
  function close(focus=false){
    if(!open)return;open=false;list.hidden=true;button.setAttribute("aria-expanded","false");button.removeAttribute("aria-activedescendant");wrap.classList.remove("ks-select-open");
    if(active===api)active=null;
    if(focus)button.focus({preventScroll:true});
  }
  function show(){
    if(open||button.disabled)return;
    if(active&&active!==api)active.close();
    sync();open=true;active=api;list.hidden=false;wrap.classList.add("ks-select-open");button.setAttribute("aria-expanded","true");indicate(select.selectedIndex>=0?select.selectedIndex:items.findIndex(x=>!x.disabled));
  }
  function choose(i){
    if(items[i]?.disabled||!items[i])return;
    if(select.selectedIndex!==i){select.selectedIndex=i;select.dispatchEvent(new Event("input",{bubbles:true}));select.dispatchEvent(new Event("change",{bubbles:true}));}
    sync();close(true);
  }
  function step(dir){let i=cursor;do{i+=dir;}while(items[i]?.disabled);if(i>=0&&i<items.length)indicate(i);}
  button.addEventListener("click",()=>open?close(true):show());
  button.addEventListener("keydown",e=>{
    const k=e.key;
    if(k==="Escape"&&open){e.preventDefault();e.stopPropagation();close(true);return;}
    if(k==="Tab"){close();return;}
    if(k==="ArrowDown"||k==="ArrowUp"){e.preventDefault();if(!open)show();else step(k==="ArrowDown"?1:-1);return;}
    if(k==="Home"||k==="End"){e.preventDefault();if(!open)show();const available=items.map((x,i)=>x.disabled?-1:i).filter(i=>i>=0);indicate(k==="Home"?available[0]:available[available.length-1]);return;}
    if((k==="Enter"||k===" ")&&open){e.preventDefault();choose(cursor);return;}
    if(open&&k.length===1&&k!==" "&&!e.ctrlKey&&!e.metaKey&&!e.altKey){const n=Array.from(select.options).findIndex(x=>!x.disabled&&x.textContent.trim().toLocaleLowerCase().startsWith(k.toLocaleLowerCase()));if(n>=0){e.preventDefault();indicate(n);}}
  });
  select.addEventListener("change",sync);
  wrap.append(button,list);select.insertAdjacentElement("afterend",wrap);select.hidden=true;
  const api={sync,close,element:wrap};all.push(api);sync();
}
["catalog-filter","ks-request-type"].forEach(id=>{const select=document.getElementById(id);if(select)enhance(select);});
function syncAll(){all.forEach(x=>x.sync());}
document.addEventListener("pointerdown",e=>{if(active&&!active.element.contains(e.target))active.close();});
document.addEventListener("focusin",e=>{if(active&&!active.element.contains(e.target))active.close();});
document.addEventListener("click",()=>queueMicrotask(syncAll));
const original=globalThis.openKSSuggestion;
if(typeof original==="function")globalThis.openKSSuggestion=(...args)=>{original(...args);syncAll();};
const dialog=document.getElementById("ks-request-dialog");
if(dialog){dialog.addEventListener("close",()=>{if(active&&dialog.contains(active.element))active.close();});document.getElementById("ks-request-close")?.addEventListener("click",()=>dialog.close());}
})();
