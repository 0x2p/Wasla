'use strict'
const palette=['#c14a0b','#27765f','#7760c2','#3469bc','#ba4761']
const avatars=['pc','phone','star','cat','leaf']
function cleanAlias(value){
  return typeof value==='string'?value.replace(/[^\p{L}\p{M}\p{N} _-]/gu,'').trim().slice(0,24):''
}
let prefs={alias:'',color:0,avatar:ownDevice.mobile?1:0}
try{const saved=JSON.parse(localStorage.getItem('wasla.preferences'));for(const k of Object.keys(prefs))if(saved?.[k]!=null)prefs[k]=saved[k]}catch{}
function profile(){
  return {alias:cleanAlias(prefs.alias),color:prefs.color,avatar:prefs.avatar}
}
function badge(user){
  const a=avatars[user.avatar]||'pc'
  return '<i class="badge" style="--tint:'+palette[user.color]+'">'+icon(a)+'</i>'
}
let toastTimer,audioCtx,wakeLock,transferring=false
function toast(text){
  clearTimeout(toastTimer)
  $('toast').textContent=text
  $('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,3500)
}
function soundReady(){
  if(!window.AudioContext)return
  audioCtx??=new AudioContext()
  if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{})
}
function cue(kind){
  if(kind==='incoming')navigator.vibrate?.(70)
  if(audioCtx?.state!=='running')return
  const tones={incoming:[587,784],done:[523,659,784],near:[660],message:[880]}
  tones[kind].forEach((frequency,i)=>{
    const tone=audioCtx.createOscillator(),gain=audioCtx.createGain(),t=audioCtx.currentTime+i*.1
    tone.frequency.value=frequency
    gain.gain.setValueAtTime(.001,t)
    gain.gain.exponentialRampToValueAtTime(.06,t+.018)
    gain.gain.exponentialRampToValueAtTime(.001,t+.23)
    tone.connect(gain).connect(audioCtx.destination)
    tone.start(t);tone.stop(t+.25)
  })
}
async function keepAwake(on){
  transferring=on
  if(!on||document.hidden){
    const lock=wakeLock
    wakeLock=null
    return lock?.release().catch(()=>{})
  }
  if(wakeLock&&!wakeLock.released||!navigator.wakeLock)return
  try{
    const lock=await navigator.wakeLock.request('screen')
    if(!transferring||document.hidden)await lock.release()
    else wakeLock=lock
  }catch{}
}
function finished(){
  keepAwake(false)
  cue('done')
  if(document.hidden && window.Notification?.permission==='granted'){
    navigator.serviceWorker?.ready.then(reg=>reg.showNotification(document.documentElement.lang==='en'?'Transfer complete':'اكتمل نقل الملفات',{icon:'/assets/wasla-192.png'})).catch(()=>{})
  }
}
let prompted=false
async function enableNotifications(){
  if(prompted||!navigator.serviceWorker||window.Notification?.permission!=='default')return
  prompted=true
  try{await Notification.requestPermission()}catch{}
}
function setupFeatures(){
  const panel=$('preferences')
  document.addEventListener('pointerdown',soundReady)
  document.addEventListener('keydown',soundReady)
  document.addEventListener('click',e=>{
    if(e.target.closest('#go,#accept,#join'))enableNotifications()
  },true)
  document.addEventListener('visibilitychange',()=>keepAwake(transferring))
  let choice
  function paint(){
    $('avatars').innerHTML=avatars.map((name,i)=>'<button data-avatar="'+i+'" aria-label="'+['حاسوب','جوال','نجمة','قط','ورقة'][i]+'" aria-pressed="'+(choice.avatar===i)+'">'+icon(name)+'</button>').join('')
    $('colors').innerHTML=palette.map((color,i)=>'<button data-color="'+i+'" aria-label="'+['برتقالي','أخضر','بنفسجي','أزرق','وردي'][i]+'" aria-pressed="'+(choice.color===i)+'" style="background:'+color+'">'+(choice.color===i?icon('done'):'')+'</button>').join('')
    $('avatars').style.setProperty('--chosen',palette[choice.color])
  }
  for(const key of ['avatar','color'])$(key+'s').onclick=e=>{
    const b=e.target.closest('button')
    if(b){choice[key]=Number(b.dataset[key]);paint();$(key+'s').children[choice[key]].focus()}
  }
  $('settings').onclick=()=>{
    choice=profile()
    $('alias').value=choice.alias
    $('alias').placeholder=ownDevice.type
    paint()
    panel.showModal()
  }
  $('savePrefs').onclick=()=>{
    Object.assign(prefs,choice,{alias:cleanAlias($('alias').value)})
    try{localStorage.setItem('wasla.preferences',JSON.stringify(profile()))}catch{}
    panel.close()
    cue('near')
    const group=room?.group||nearby
    if(group){
      for(const peer of group.peers.values())if(peer.name&&peer.channel?.readyState==='open')peer.channel.send(JSON.stringify({kind:'profile',...profile()}))
      group.update()
    }
  }
  $('folderPick').onchange=e=>{
    const files=Array.from(e.target.files)
    e.target.value=''
    if(files.length)packFolder(files.map(file=>({path:file.webkitRelativePath,file})))
  }
  if('serviceWorker' in navigator && location.protocol!=='file:'){
    navigator.serviceWorker.register('/sw.js').then(async()=>{
      const id=new URLSearchParams(location.search).get('shared')
      if(!id||!/^[0-9a-f-]{36}$/.test(id))return
      history.replaceState(null,'',location.pathname)
      const transfer=new MessageChannel()
      transfer.port1.onmessage=e=>{
        if(e.data?.length)add(e.data)
        else toast('تعذّر استلام المشاركة. اختر الملفات يدويًا.')
      }
      ;(await navigator.serviceWorker.ready).active.postMessage({id},[transfer.port2])
    }).catch(()=>{})
  }
}

const archives=new Map()
function releaseArchives(){
  for(const [file,sink] of archives)if(!selected.includes(file)){sink.dispose();archives.delete(file)}
}
async function walk(entry,out){
  if(entry.isFile){
    const file=await new Promise((ok,fail)=>entry.file(ok,fail))
    out.push({file,path:entry.fullPath.slice(1)})
  }else{
    out.push({path:entry.fullPath.slice(1)+'/'})
    const reader=entry.createReader()
    for(;;){
      const batch=await new Promise((ok,fail)=>reader.readEntries(ok,fail))
      if(!batch.length)break
      for(const child of batch)await walk(child,out)
    }
  }
}
let packing=null
async function packFolder(entries,roots){
  if(active||packing||pendingPeer||downloads.length||$('join'))return
  const sink=packing=new DiskSink()
  lock(true)
  screen(big('file',true)+'<h2>تجهيز المجلد…</h2><progress></progress>'+button('abortZip','إلغاء'))
  $('abortZip').onclick=()=>{packing=null;sink.dispose();lock(false);choose()}
  try{
    if(!window.zip)await new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='assets/zip-core.js';script.onload=resolve;script.onerror=reject
      document.head.append(script)
    })
    if(roots)for(const root of roots)await walk(root,entries)
    if(packing!==sink)return
    const total=entries.reduce((n,item)=>n+(item.file?.size||0),0)
    await sink.prepare(total)
    await sink.open(0)
    const writer=new zip.ZipWriter(new WritableStream({write:chunk=>sink.writer.write(chunk)}),{level:0,useWebWorkers:false})
    const bar=view.querySelector('progress')
    bar.max=total||1
    let done=0
    for(const {file,path} of entries){
      if(packing!==sink)throw Error()
      const name=path.split('/').filter(Boolean).map(part=>{
        const safe=safeName(part)
        if(!safe||/^\.+$/.test(safe))throw Error()
        return safe
      }).join('/')
      await writer.add(name,file?new zip.BlobReader(file):null,{directory:!file,onprogress:n=>bar.value=done+n})
      done+=file?.size||0
    }
    await writer.close()
    const blob=await sink.commit()
    if(packing!==sink)return
    const name=roots?.length>1?'Wasla':entries[0].path.split('/')[0]
    const archive=new File([blob],safeName(name).slice(0,240)+'.zip',{type:'application/zip'})
    archives.set(archive,sink)
    packing=null;lock(false);add([archive]);releaseArchives()
  }catch{
    await sink.dispose()
    if(packing===sink){
      packing=null;lock(false);choose()
      toast('تعذّر تجهيز المجلد. تحقّق من المساحة وأسماء الملفات.')
    }
  }
}
