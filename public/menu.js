document.querySelector('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{});
fetch('/api/state',{cache:'no-store'}).then(r=>r.json()).then(s=>{if(s.phase!=='lobby'){document.querySelector('.entry-play span').textContent='Продолжить';document.querySelector('.entry-editor').hidden=true;}}).catch(()=>{});
