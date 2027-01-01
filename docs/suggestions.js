(()=>{"use strict";
 const $=id=>document.getElementById(id),dialog=$("ks-request-dialog"),kind=$("ks-request-type"),game=$("ks-request-game"),lang=$("ks-request-language"),row=$("ks-request-language-row"),error=$("ks-request-error");
 const base="https://github.com/KhaloShow/KS-Game-Translator/issues/new";
 function valid(s,n){return !!s&&[...s].length<=n&&!/http|www\.|\.(?:com|net|org|io|me|gg)/i.test(s)&&/^[\p{L}\p{M}\p{N} :'’.+()&–—-]+$/u.test(s)}
 function draft(k,n,l){n=n.trim();l=l.trim();if(!valid(n,100)||(k==="locale"?!valid(l,50):k!=="game"||l))return null;const q=new URLSearchParams(k==="locale"?{title:"طلب لغة أو لهجة: "+n+" — "+l,body:"اسم اللعبة: "+n+"\nاللغة أو اللهجة المطلوبة: "+l+"\nيرجى دراسة إضافة هذه النسخة إن أمكن."}:{title:"اقتراح تعريب لعبة: "+n,body:"اسم اللعبة: "+n+"\nيرجى إضافة تعريب النصوص باللغة العربية إن أمكن."});return base+"?"+q.toString()}
 function toggle(){const active=kind.value==="locale";row.hidden=!active;lang.required=active}
 globalThis.openKSSuggestion=(k,n="")=>{kind.value=k==="locale"?"locale":"game";game.value=n;lang.value="";error.textContent="";toggle();if(!dialog.open)dialog.showModal();(n&&kind.value==="locale"?lang:game).focus()};
 document.querySelectorAll("[data-suggestion]").forEach(b=>b.addEventListener("click",()=>globalThis.openKSSuggestion(b.dataset.suggestion)));
 kind.addEventListener("change",toggle);$("ks-request-cancel").addEventListener("click",()=>dialog.close());
 $("ks-request-form").addEventListener("submit",e=>{e.preventDefault();const target=draft(kind.value,game.value,kind.value==="locale"?lang.value:"");if(!target){error.textContent="اكتب أسماء عامة فقط، دون روابط أو معلومات خاصة.";return}const a=document.createElement("a");a.href=target;a.target="_blank";a.rel="noopener noreferrer";a.click();dialog.close()});
})();
