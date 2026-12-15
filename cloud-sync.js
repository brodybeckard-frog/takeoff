// GitHub saving for The Design Connection Take Off.
// Takeoffs are saved as JSON files (takeoffs/<id>.json) and plan PDFs as
// plans/<projectId>/<planId>.pdf in a PRIVATE GitHub repo of your choosing.
// The access token stays in this browser only (localStorage) and is sent only
// to api.github.com. Without a connection, everything saves in this browser.
window.CloudSync=(()=>{
 const LOCAL='attemptAtTakeOff.v1',CFG='tdc.github.v1',API='https://api.github.com';
 let bridge,cfg=null,enabled=false,meta=blankMeta(),baseline=new Map(),timer,busy=false,notice='',status='Browser-only saving',dialog;
 function blankMeta(){return {shas:{},files:{},dirty:[]};}
 const key=()=>LOCAL+'.github.'+cfg.owner+'/'+cfg.repo,mkey=()=>key()+'.sync';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clone=x=>JSON.parse(JSON.stringify(x));
 const encPath=p=>p.split('/').map(encodeURIComponent).join('/');
 const projectPath=id=>`takeoffs/${id}.json`,planPath=(pid,fid)=>`plans/${pid}/${fid}.pdf`;
 function loadCfg(){try{cfg=JSON.parse(localStorage.getItem(CFG)||'null');}catch{cfg=null;}if(!cfg?.owner||!cfg?.repo||!cfg?.token)cfg=null;}
 function persist(){if(cfg)localStorage.setItem(mkey(),JSON.stringify(meta));}

 function b64text(s){const bytes=new TextEncoder().encode(s);let bin='';for(let i=0;i<bytes.length;i+=0x8000)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(bin);}
 function b64blob(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]||'');r.onerror=()=>reject(r.error||new Error('Could not read the PDF.'));r.readAsDataURL(blob);});}

 async function gh(path,options={},c=cfg){
  const response=await fetch(`${API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}${path?'/'+path:''}`,{...options,cache:'no-store',headers:{Authorization:'Bearer '+c.token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...options.headers}});
  if(!response.ok){let data;try{data=await response.json();}catch{}
   const msg=response.status===401?'GitHub rejected the access token. Reconnect GitHub with a new token.':response.status===404?'Not found on GitHub.':(response.status===403||response.status===429)?(data?.message||'GitHub limit reached. Try again in a few minutes.'):(data?.message||'GitHub connection failed. Your browser copy is kept.');
   const e=new Error(msg);e.status=response.status;throw e;}
  return response;}
 const contents=(p,options)=>gh('contents/'+encPath(p),options);
 const raw=p=>contents(p,{headers:{Accept:'application/vnd.github.raw+json'}});
 async function shaOf(p){try{return (await (await contents(p)).json()).sha;}catch(e){if(e.status===404)return null;throw e;}}
 async function putFile(p,base64,sha,message){const body={message,content:base64};if(sha)body.sha=sha;const result=await (await contents(p,{method:'PUT',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})).json();return result.content.sha;}

 function display(){const el=document.getElementById('cloud-account');if(!el)return;
  const backup='<button data-cloud="backup" class="side-link">Download backup</button><button data-cloud="restore" class="side-link">Restore backup</button>';
  const connected=`<button data-cloud="toggle" class="btn btn-outline btn-small">${enabled?'View browser takeoffs':'Open GitHub takeoffs'}</button>${enabled?'<button data-cloud="import" class="btn btn-outline btn-small">Upload browser takeoffs</button><button data-cloud="refresh" class="btn btn-outline btn-small">Sync now</button>':''}<button data-cloud="disconnect" class="side-link">Disconnect GitHub</button>`;
  el.innerHTML=`<div><b>${enabled?'GitHub takeoffs':'This browser'}</b><small>${esc(cfg?cfg.owner+'/'+cfg.repo:'Connect GitHub to sync across devices')}</small><span role="status">${esc(status)}</span>${notice?`<small class="cloud-warning">${esc(notice)}</small>`:''}</div><div class="cloud-actions">${cfg?connected:'<button data-cloud="connect" class="btn btn-primary">Connect GitHub</button>'}${backup}</div>`;
  const label=document.getElementById('save-state');if(label)label.textContent=enabled?status:'Saved in this browser';}

 function cacheState(){localStorage.setItem(key(),JSON.stringify(bridge.getState()));persist();}
 function setBaseline(){baseline=new Map(bridge.getState().projects.map(p=>[p.id,JSON.stringify(p)]));}
 function changed(){if(!enabled)return;for(const p of bridge.getState().projects){if(JSON.stringify(p)!==baseline.get(p.id)&&!meta.dirty.includes(p.id))meta.dirty.push(p.id);}persist();status=meta.dirty.length?'Changes saved here · waiting to sync':'Saved to GitHub';display();clearTimeout(timer);timer=setTimeout(()=>sync().catch(fail),1500);}
 function fail(e){status=e.status===401?'Reconnect GitHub to sync':'Not synced · browser copy kept';notice=e.message;display();}

 async function attachments(p){for(const plan of p.plans||[]){const fkey=p.id+'/'+plan.id;if(meta.files[fkey])continue;const path=planPath(p.id,plan.id);
  if(await shaOf(path)){meta.files[fkey]=1;persist();continue;}
  let blob=await bridge.getLocalFile(plan.id);
  if(!blob&&p.fileSourceProject){try{blob=await (await raw(planPath(p.fileSourceProject,plan.id))).blob();}catch(e){if(e.status!==404)throw e;}}
  if(!blob)throw new Error(`“${plan.name}” is missing here. Open this takeoff in the browser where the PDF was added and sync there.`);
  await putFile(path,await b64blob(blob),null,`Add plan ${plan.name||plan.id}`);meta.files[fkey]=1;persist();}}

 async function sync(){if(!enabled||busy||bridge.isBusy?.())return;busy=true;status='Saving to GitHub…';display();try{
  for(const id of [...meta.dirty]){
   const project=bridge.getState().projects.find(p=>p.id===id);if(!project){meta.dirty=meta.dirty.filter(x=>x!==id);continue;}
   const snapshot=clone(project),serialized=JSON.stringify(snapshot);
   try{
    meta.shas[id]=await putFile(projectPath(id),b64text(JSON.stringify(snapshot,null,1)),meta.shas[id],`Save ${snapshot.name||'takeoff'}`);persist();
    await attachments(snapshot);baseline.set(id,serialized);
    if(JSON.stringify(bridge.getState().projects.find(p=>p.id===id))===serialized)meta.dirty=meta.dirty.filter(x=>x!==id);cacheState();
   }catch(e){
    if(e.status!==409&&e.status!==422)throw e;
    const remoteSha=await shaOf(projectPath(id));
    if(remoteSha&&remoteSha===meta.shas[id])continue; // GitHub was busy with the previous commit; retry shortly
    if(!remoteSha){delete meta.shas[id];continue;} // file vanished; recreate on retry
    const remote=JSON.parse(await (await raw(projectPath(id))).text());const state=bridge.getState(),current=state.projects.find(p=>p.id===id);
    const copy={...clone(current),id:crypto.randomUUID(),name:(current.name||'Takeoff')+' (conflict copy)',fileSourceProject:current.fileSourceProject||id};
    state.projects.push(copy);state.projects[state.projects.findIndex(p=>p.id===id)]=remote;state.activeId=copy.id;
    meta.shas[id]=remoteSha;meta.dirty=meta.dirty.filter(x=>x!==id);meta.dirty.push(copy.id);baseline.set(id,JSON.stringify(remote));cacheState();bridge.render();
    notice='Another device changed this takeoff. Your edits were kept in a separate conflict copy.';
   }
  }
  status=meta.dirty.length?'Changes pending':'Saved to GitHub';display();
 }finally{busy=false;}if(meta.dirty.length){clearTimeout(timer);timer=setTimeout(()=>sync().catch(fail),2500);}}

 async function refresh(){if(!enabled||busy||bridge.isBusy?.())return;await sync();if(meta.dirty.length)return;busy=true;try{
  let list=[];try{list=await (await contents('takeoffs')).json();}catch(e){if(e.status!==404)throw e;}
  let modified=false;
  for(const item of Array.isArray(list)?list:[]){if(item.type!=='file'||!item.name.endsWith('.json'))continue;const id=item.name.slice(0,-5);
   if(meta.shas[id]===item.sha&&bridge.getState().projects.some(p=>p.id===id))continue;
   const project=JSON.parse(await (await raw(item.path)).text());if(meta.dirty.includes(id))continue;
   const state=bridge.getState(),i=state.projects.findIndex(p=>p.id===id);if(i>=0)state.projects[i]=project;else state.projects.push(project);
   meta.shas[id]=item.sha;baseline.set(id,JSON.stringify(project));modified=true;}
  if(!bridge.getState().activeId)bridge.getState().activeId=bridge.getState().projects[0]?.id||null;
  cacheState();if(modified)bridge.render();status='Saved to GitHub';notice='';display();
 }finally{busy=false;}}

 async function activate(){enabled=true;try{meta={...blankMeta(),...JSON.parse(localStorage.getItem(mkey())||'{}')};}catch{meta=blankMeta();}
  let cached;try{cached=JSON.parse(localStorage.getItem(key())||'null');}catch{}
  bridge.replace(cached||{projects:[],activeId:null},key());setBaseline();status='Loading your GitHub takeoffs…';display();await refresh();}
 function showBrowser(){enabled=false;bridge.replace(JSON.parse(localStorage.getItem(LOCAL)||'{"projects":[],"activeId":null}'),LOCAL);status='Browser-only saving';display();}

 function addCopies(projects,tag){const state=bridge.getState();let count=0;for(const p of projects||[]){if(!p||typeof p!=='object')continue;if(state.projects.some(x=>x.id===p.id||x[tag]===p.id))continue;const copy={...clone(p),id:crypto.randomUUID(),[tag]:p.id};state.projects.push(copy);state.activeId=copy.id;if(enabled)meta.dirty.push(copy.id);count++;}return count;}
 async function importLocal(){if(busy)return;const local=JSON.parse(localStorage.getItem(LOCAL)||'{"projects":[]}');const count=addCopies(local.projects,'importedBrowserId');cacheState();bridge.render();notice=count?`${count} browser takeoff(s) added. The browser copies are kept.`:'These browser takeoffs are already here, or this browser has none.';await sync();display();}

 function backup(){const data={app:'The Design Connection Take Off',exported:new Date().toISOString(),projects:bridge.getState().projects};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`TDC-takeoffs-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notice='Backup downloaded. Plan PDFs are not included; keep the original PDFs.';display();}
 function restore(){const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=async()=>{try{const file=input.files[0];if(!file)return;const data=JSON.parse(await file.text());const projects=Array.isArray(data)?data:data.projects;if(!Array.isArray(projects))throw new Error('That file is not a takeoff backup.');
   const count=addCopies(projects,'restoredFromId');
   if(enabled){cacheState();bridge.render();}else{localStorage.setItem(LOCAL,JSON.stringify(bridge.getState()));bridge.replace(clone(bridge.getState()),LOCAL);}
   notice=count?`${count} takeoff(s) restored. Reattach their plan PDFs if you need to measure again.`:'Those takeoffs are already here.';display();if(enabled)await sync();}catch(e){fail(e);}};input.click();}

 function connectDialog(){if(!dialog){dialog=document.createElement('dialog');dialog.className='dialog account-dialog';document.body.append(dialog);}
  dialog.innerHTML=`<form><div class="dialog-head"><div><span class="eyebrow">THE DESIGN CONNECTION</span><h2>Connect GitHub</h2></div><button class="icon-btn" type="button" data-dismiss aria-label="Close">×</button></div><p class="muted">Takeoffs and plan PDFs save to a <b>private</b> repo of yours. Use a fine-grained token limited to that one repo with <b>Contents: Read and write</b>. The token stays in this browser only.</p><div class="account-fields"><label>GitHub username or organization<input name="owner" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="e.g. brodybeckard" value="${esc(cfg?.owner||'')}"></label><label>Private data repo<input name="repo" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="e.g. takeoff-data" value="${esc(cfg?.repo||'')}"></label><label>Access token<input name="token" type="password" required autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label></div><p class="account-error" role="alert"></p><button class="btn btn-primary account-submit" type="submit">Connect</button></form>`;
  dialog.querySelector('[data-dismiss]').onclick=()=>dialog.close();
  dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,error=form.querySelector('.account-error'),button=form.querySelector('[type=submit]'),f=new FormData(form);
   const next={owner:String(f.get('owner')).trim(),repo:String(f.get('repo')).trim(),token:String(f.get('token')).trim()};error.textContent='';button.disabled=true;button.textContent='Checking…';
   try{const repo=await (await gh('',{},next)).json();if(!repo.private)throw new Error('That repo is public, so anyone could read your takeoffs. Make it private on GitHub (Settings → General → Danger Zone → Change visibility), then connect again.');
    await prepareAccountChange();localStorage.setItem(CFG,JSON.stringify(next));cfg=next;notice='';dialog.close();await activate();}
   catch(err){error.textContent=err.status===404?'Repo not found. Check the name, and that the token has access to this repo.':err.message;button.disabled=false;button.textContent='Connect';}};
  dialog.showModal();}
 async function disconnect(){await prepareAccountChange();localStorage.removeItem(CFG);cfg=null;notice='GitHub disconnected. Your GitHub takeoffs are still in the repo.';showBrowser();}

 async function getFile(id){if(!enabled)return;const p=bridge.getState().projects.find(p=>p.plans?.some(f=>f.id===id));if(!p)return;
  for(const pid of [p.id,p.fileSourceProject].filter(Boolean)){try{return await (await raw(planPath(pid,id))).blob();}catch(e){if(e.status!==404)throw e;}}}
 async function init(b){bridge=b;loadCfg();display();if(cfg){try{await activate();}catch(e){fail(e);}}else display();}
 async function prepareAccountChange(){if(busy||bridge.isBusy?.())throw new Error('Wait for the current save or plan analysis to finish.');if(enabled){await sync();if(meta.dirty.length)throw new Error('Sync your pending changes first.');}}

 document.addEventListener('click',e=>{const b=e.target.closest('[data-cloud]');if(!b)return;const action=b.dataset.cloud;
  if(action==='connect'){connectDialog();return;}if(action==='backup'){backup();return;}if(action==='restore'){restore();return;}
  (async()=>{if(busy)return;if(action==='disconnect')await disconnect();if(action==='refresh'){notice='';await refresh();}if(action==='import')await importLocal();
   if(action==='toggle'){if(enabled){await sync();if(meta.dirty.length)throw new Error('Finish syncing pending changes before switching views.');showBrowser();}else await activate();}})().catch(fail);});
 window.addEventListener('online',()=>refresh().catch(fail));
 window.addEventListener('beforeunload',e=>{if(enabled&&meta.dirty.length){e.preventDefault();e.returnValue='';}});
 setInterval(()=>{if(enabled&&document.visibilityState==='visible'&&!document.querySelector('dialog[open]')&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))refresh().catch(fail);},60000);
 return {init,changed,getFile,display,prepareAccountChange,syncNow:refresh,importBrowserTakeoffs:importLocal};
})();
