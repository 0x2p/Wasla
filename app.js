const $ = id => document.getElementById(id)
// Start the trail inside the floating tile, accounting for SVG letterboxing.
const musicTile = document.querySelector('.music')
const routes = document.querySelector('.routes')
function alignMusicRoute(){
  if (!routes.clientWidth) return
  const center = new DOMPoint(
    musicTile.offsetLeft + musicTile.offsetWidth / 2,
    musicTile.offsetTop + musicTile.offsetHeight / 2 - 5
  ).matrixTransform(routes.getCTM().inverse())
  const {x,y} = center
  $('audioRoute').setAttribute('d', `M${x} ${y} C${x+106} ${y} 182 236 347 270`)
}
new ResizeObserver(alignMusicRoute).observe(musicTile.parentElement)
const paths = {
  picture:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 16l5-5 5 5 3-3 5 5M17 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  sound:'M9 17V5l11-2v12M9 8l11-2M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M20 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  movie:'M5 4H19Q22 4 22 7V17Q22 20 19 20H5Q2 20 2 17V7Q2 4 5 4ZM10 9L15 12L10 15Z',
  settings:'M3 6h4m5 0h9M3 18h10m5 0h3M7 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M13 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  room:'M3 21v-9l9-9 9 9v9H3ZM10 21v-7h4v7',
  star:'M12 2l3 7h7l-5 5 2 8-7-4-7 4 2-8-5-5h7Z',
  cat:'M3 13V3l6 4h6l6-4v10a9 8 0 0 1-18 0M8 13h.1M16 13h.1M11 16h2',
  leaf:'M5 19C-1 2 16 8 21 2c0 16-4 20-16 17ZM3 22l12-12',
  folder:'M2 7V5q0-2 2-2h5l3 4h8q2 0 2 2v10q0 2-2 2H4q-2 0-2-2Z',
  browser:'M5 3h14q3 0 3 3v12q0 3-3 3H5q-3 0-3-3V6q0-3 3-3ZM2 9h20M6 6h.1M10 6h.1',
  share:'M12 15V2M7 7l5-5 5 5M6 11H5q-2 0-2 2v7q0 2 2 2h14q2 0 2-2v-7q0-2-2-2h-1',
  addApp:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4ZM8 12h8M12 8v8',
  more:'M12 5h.1M12 12h.1M12 19h.1',
  chevron:'M6 9l6 6 6-6',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M11 11h1v6m-1 0h2M12 7h.01',
  grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  external:'M18 18 6 6M6 16V6h10',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17h.01',
  moon:'M21 14A9.5 9.5 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  link:'M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2',
  wifi:'M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-4 8 0M12 20h.01',
  shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM8 12l3 3 5-6',
  x:'M6 6l12 12M6 18 18 6',plus:'M12 4v16M4 12h16',
  file:'M5 2h9l5 5v15H5ZM14 2v6h5M9 13h6M9 17h4',
  phone:'M6 2h12v20H6ZM11 19h2',pc:'M3 4h18v13H3ZM1 20h22',
  done:'M3 12l6 6L21 5'
}
const icon = name => '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i))
const view=$('view'), input=$('files'), dialog=document.querySelector('dialog')
let mode='link', selected=[]
function syncThemeButton(){
  const dark=document.documentElement.classList.contains('dark')
  $('theme').innerHTML=icon(dark?'sun':'moon')
  $('theme').setAttribute('aria-label',dark?'الوضع الفاتح':'الوضع الداكن')
}
syncThemeButton()
$('theme').onclick=()=>{
  const value=document.documentElement.classList.contains('dark')?'light':'dark'
  applyWaslaTheme(value)
  syncThemeButton()
  try{localStorage.setItem('wasla.theme',value)}catch{ /* Storage may be blocked. */ }
}
window.addEventListener('storage',event=>{
  if(event.key==='wasla.theme'||event.key===null){
    applyWaslaTheme(event.newValue)
    syncThemeButton()
  }
})
$('help').onclick=()=>dialog.showModal()
dialog.querySelector('details').addEventListener('toggle',e=>{
  if(e.target.open)e.target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
})
$('about').onclick=()=>$('story').showModal()
$('projects').onclick=()=>$('portfolio').showModal()
document.querySelectorAll('dialog').forEach(modal=>{
  const close=modal.querySelector('.dismiss')
  if(close) close.onclick=()=>modal.close()
  modal.addEventListener('click',event=>{
    if(event.target!==modal)return
    const {left,right,top,bottom}=modal.getBoundingClientRect()
    const {clientX:x,clientY:y}=event
    if(x<left||x>right||y<top||y>bottom)modal.close()
  })
})
$('close').onclick=()=>dialog.close()
const button=(id,label,primary=false)=>'<button id="'+id+'" class="'+(primary?'primary':'')+'">'+label+'</button>'
const big=(name,scan=false)=>'<i class="big '+(scan?'scan':'')+'">'+icon(name)+'</i>'
const protection=$('security')
const policyMenus=[]
function enhanceChoice(select){
  const name=select.parentElement.firstChild.textContent.trim()
  const field=document.createElement('div')
  field.className='choice'
  const id=select.id
  field.innerHTML='<span id="'+id+'Label">'+name+'</span><button type="button" id="'+id+'Button" aria-haspopup="listbox" aria-expanded="false" aria-controls="'+id+'Menu" aria-labelledby="'+id+'Label '+id+'Value"><span id="'+id+'Value"></span>'+icon('chevron')+'</button>'
  select.parentElement.replaceWith(field)
  select.hidden=true
  field.append(select)
  const trigger=field.querySelector('button')
  const list=document.createElement('div')
  list.id=id+'Menu'
  list.className='choice-list'
  list.setAttribute('role','listbox')
  list.setAttribute('aria-labelledby',id+'Label')
  list.hidden=true
  document.body.append(list)
  const items=Array.from(select.options,(option,index)=>{
    const item=document.createElement('button')
    item.type='button'
    item.tabIndex=-1
    item.setAttribute('role','option')
    item.textContent=option.text
    item.insertAdjacentHTML('beforeend',icon('done'))
    item.onclick=()=>{
      select.selectedIndex=index
      select.dispatchEvent(new Event('change',{bubbles:true}))
      close(true)
    }
    list.append(item)
    return item
  })
  function sync(){
    $(id+'Value').textContent=select.selectedOptions[0].text
    items.forEach((el,i)=>el.setAttribute('aria-selected',String(i===select.selectedIndex)))
  }
  function close(restore=false){
    list.hidden=true
    trigger.setAttribute('aria-expanded','false')
    if(restore)trigger.focus({preventScroll:true})
  }
  function place(){
    if(list.hidden)return
    const box=trigger.getBoundingClientRect()
    if(!box.width || box.bottom<0 || box.top>innerHeight)return close()
    const above=innerHeight-box.bottom<204 && box.top>innerHeight-box.bottom
    list.style.width=box.width+'px'
    list.style.left=box.left+'px'
    list.style.maxHeight=Math.max(48,(above?box.top:innerHeight-box.bottom)-14)+'px'
    list.style.top=(above?box.top-list.offsetHeight-6:box.bottom+6)+'px'
    list.style.transformOrigin=above?'bottom':'top'
  }
  function open(){
    for(const menu of policyMenus)menu.close()
    sync()
    list.hidden=false
    trigger.setAttribute('aria-expanded','true')
    place()
    items[select.selectedIndex]?.focus({preventScroll:true})
  }
  trigger.onclick=()=>list.hidden?open():close()
  trigger.onkeydown=e=>{
    if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();open()}
  }
  list.onkeydown=e=>{
    const index=items.indexOf(document.activeElement)
    if(e.key==='Tab'){close(true);return}
    if(e.key==='Escape'){e.preventDefault();close(true);return}
    const next={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:items.length-1}[e.key]
    if(next!==undefined){e.preventDefault();items[(next+items.length)%items.length].focus()}
  }
  const outside=e=>{if(!list.hidden&&!field.contains(e.target)&&!list.contains(e.target))close()}
  document.addEventListener('pointerdown',outside)
  document.addEventListener('focusin',outside)
  window.addEventListener('resize',place)
  window.addEventListener('scroll',place,{passive:true})
  select.addEventListener('change',sync)
  policyMenus.push({close,sync})
  sync()
}
document.querySelectorAll('.policy select').forEach(enhanceChoice)
let countdown, outgoing=null
$('protect').onchange=()=>{
  $('secretBox').hidden=!$('protect').checked
  $('secret').value=''
  if($('protect').checked)$('secret').focus()
}
$('uses').onchange=()=>$('repeatNote').hidden=$('uses').value==='1'
function paintBeam(files=[]){
  const beam=document.querySelector('.beam')
  beam.classList.remove('sending','receiving')
  beam.classList.toggle('loaded',!!files.length)
  beam.querySelectorAll('.packet').forEach((slot,i)=>{
    const file=files[i%files.length]
    const kind=file?({'image':'picture','audio':'sound','video':'movie'}[file.type?.split('/')[0]]||'file'):['picture','file','sound'][i]
    slot.innerHTML=icon(kind)
  })
}
function screen(content,drop=false){
  paintBeam(selected)
  for(const menu of policyMenus){menu.close();menu.sync()}
  clearInterval(countdown)
  if(view.contains(protection)){
    protection.hidden=true
    document.body.append(protection)
  }
  view.innerHTML='<div class="screen '+(drop?'drop':'')+'">'+content+'</div>'
  if($('back')) $('back').onclick=()=>switchMode(mode)
  if($('reset')) $('reset').onclick=reset
  if($('pickDir'))$('pickDir').onclick=()=>$('folderPick').click()
  if($('pick')) $('pick').onclick=()=>input.click()
}
let nearby=null, target=null, pendingPeer=null, localName=''
function leaveNearby(){
  clearTimeout(searchTimer)
  nearby?.close()
  nearby=target=pendingPeer=null
}
function switchMode(next){
  if(active || downloads.length || pendingPeer || packing)return
  if(next!=='room')leaveRoom()
  else target=null
  leaveNearby()
  localName=''
  if(next==='local')$('secret').value=''
  mode=next
  for(const id of ['link','local','room']) $(id).setAttribute('aria-pressed',String(mode===id))
  $('note').textContent=mode==='link'?'نقل مباشر مشفّر بين الجهازين':'تظهر للأجهزة القريبة أثناء البحث فقط'
  if(mode==='link')return choose()
  if(mode==='room'){
    $('note').textContent='غرفة مشفّرة · حتى ١٢ جهازًا'
    return roomLobby()
  }
  if(location.protocol==='file:'){
    screen(big('wifi')+'<h2>افتح النسخة المتصلة</h2><a class="online" href="https://waslaa-app.pages.dev/">فتح وصلة</a>')
    return
  }
  const group=nearby=new Nearby(()=>{
    if(nearby!==group || active || pendingPeer || packing)return
    if(target && group.peers.has(target.id))return
    target=null
    devices()
  },peer=>{
    if(nearby!==group || active || pendingPeer || target || selected.length)return group.remove(peer)
    startLocal(peer,false)
  },reason=>{
    if(nearby!==group || active)return
    leaveNearby()
    lock(false)
    screen(big('wifi')+'<h2>تعذّر الاكتشاف</h2><p>'+reason+'</p>'+button('back','إعادة البحث',true)+button('useLink','المشاركة برابط'))
    $('useLink').onclick=()=>switchMode('link')
  })
  devices()
  group.start()
}
function selfBadge(){
  return '<div class="my-device">'+badge(profile())+'<span>جهازك · </span><bdi class="literal">'+(profile().alias||tr(ownDevice.type))+'</bdi><bdi>'+deviceCode+'</bdi></div>'
}
let searchTimer,searchRetries=0
function refreshNearby(){
  if(mode!=='local'||active||pendingPeer||packing||target||document.hidden||!navigator.onLine)return
  if(nearby?.ws?.readyState===1 && [...nearby.peers.values()].some(p=>p.name))return
  switchMode('local')
}
function resumeSearch(){
  if(document.hidden)return
  searchRetries=0
  refreshNearby()
}
window.addEventListener('online',resumeSearch)
document.addEventListener('visibilitychange',resumeSearch)
function devices(){
  const peers=Array.from(nearby.peers.values()).filter(p=>p.name)
  clearTimeout(searchTimer)
  if(peers.length)searchRetries=0
  else if(nearby.id&&searchRetries<3)searchTimer=setTimeout(()=>{searchRetries++;refreshNearby()},22000+Math.random()*5000)
  const prompt=selected.length?'اختر جهازًا لإرسال الملفات المحددة':'اختر جهازًا ثم حدّد ملفاتك'
  screen(selfBadge()+
    (peers.length?'<h2>الأجهزة القريبة</h2><p>'+prompt+'</p><div class="list devices"></div>':
      '<div class="radar">'+big('wifi')+'</div><h2>البحث عن أجهزة قريبة…</h2><p>'+nearby.status+'</p>')+
    '<div class="actions">'+button('retry','تحديث البحث')+button('useLink','المشاركة برابط')+'</div>'+
    (!peers.length?'<p>تأكد من اتصال الجهازين بنفس شبكة Wi-Fi. إذا لم يظهر الجهاز، جرّب غرفة خاصة.</p>'+button('pairQR','إنشاء غرفة برمز QR'):''))
  if($('pairQR'))$('pairQR').onclick=()=>{switchMode('room');$('createRoom')?.click()}
  $('retry').onclick=()=>{searchRetries=0;switchMode('local')}
  $('useLink').onclick=()=>switchMode('link')
  renderDevices(peers)
}
function renderDevices(peers){
  for(const peer of peers){
    const row=document.createElement('button')
    row.className='row device'
    row.innerHTML=badge(peer)+'<span class="literal"></span><small>اختيار</small>'
    row.querySelector('span').textContent=(peer.alias||tr(peer.type))+' · '+peer.code
    row.onclick=()=>{target=peer;choose()}
    view.querySelector('.devices').append(row)
  }
}
function requestLocal(){
  if(!target || target.channel.readyState!=='open')return switchMode('local')
  pendingPeer=target
  lock(true)
  screen(big('wifi',true)+'<h2>جارٍ الاتصال بالجهاز…</h2>'+cancel)
  target.request(()=>startLocal(target,true))
}
function startLocal(peer,sending){
  const group=nearby
  group.take(peer)
  pendingPeer=null
  localName=peer.name
  lock(true)
  $('note').textContent='اتصال محلي مشفّر مع '+localName
  const session=active=new WaslaSession(sending?selected.slice():null,ui)
  session.pc=peer.pc
  session.local=true
  session.watchPeer(peer.pc)
  if(!sending){
    screen(big('wifi',true)+'<h2>طلب من '+localName+'</h2>'+cancel)
    peer.channel.send(JSON.stringify({kind:'ready'}))
  }
  session.bind(peer.channel)
}
let active=null, downloads=[], savedSink=null
function lock(value){
  document.body.classList.toggle('in-session',value)
  $('link').disabled=$('local').disabled=$('room').disabled=value
}
function stop(reason){
  keepAwake(false)
  packing?.dispose()
  packing=null
  clearInterval(countdown)
  outgoing=null
  $('secret').value=''
  leaveNearby()
  if(active && !active.closed){
    if(reason && active.channel?.readyState==='open'){
      try{active.send({kind:reason})}catch{}
    }
    active.close()
  }
  active=null
  lock(false)
  downloads.forEach(url=>URL.revokeObjectURL(url))
  downloads=[]
  savedSink?.dispose()
  savedSink=null
}
function reset(){
  stop('cancel')
  $('lifetime').value='10'
  $('uses').value='1'
  $('uses').onchange()
  $('protect').checked=false
  $('protect').onchange()
  protection.open=false
  selected=[]
  releaseArchives()
  if(location.hash)history.replaceState(null,'',location.href.split('#')[0])
  switchMode(mode)
}
$('link').onclick=()=>switchMode('link')
$('local').onclick=()=>switchMode('local')
function size(n){
  const units=['B','KiB','MiB','GiB','TiB','PiB']
  const unit=Math.min(units.length-1,Math.floor(Math.log2(Math.max(1,n))/10))
  return (n/1024**unit).toFixed(unit?2:0)+' '+units[unit]
}
function showFiles(files,action,container=view,urls=downloads){
  files.forEach((file,i)=>{
    const row=document.createElement(action==='save'?'a':'div')
    row.className='row'
    row.innerHTML=icon('file')+'<span><bdi></bdi><small dir="ltr"></small></span>'
    const name=safeName(file.name)
    row.querySelector('bdi').textContent=name
    row.querySelector('small').textContent=size(file.size??file.blob.size)
    if(action==='save'){
      row.href=URL.createObjectURL(file.blob)
      urls.push(row.href)
      row.download=name
      row.append('حفظ')
    }else if(action==='edit'){
      row.insertAdjacentHTML('beforeend','<button aria-label="إزالة الملف">'+icon('x')+'</button>')
      row.querySelector('button').onclick=()=>{selected.splice(i,1);releaseArchives();choose()}
    }
    container.querySelector('.list').append(row)
  })
}
function choose(){
  if(!selected.length){
    screen($('folder').innerHTML+'<h2>'+(target?'إرسال إلى '+target.name:'اسحب ملفاتك هنا')+'</h2><p>أو اخترها من جهازك</p>'+'<div class="actions">'+button('pick',icon('plus')+'اختر الملفات',true)+button('pickDir',icon('folder')+'مجلد')+'</div>'+(target?button('back','تغيير الجهاز'):''),true)
    view.firstChild.onclick=e=>{if(!e.target.closest('button'))input.click()}
    return
  }
  screen('<h2>'+(target?'إرسال إلى '+target.name:'الملفات المختارة')+'</h2><div class="list"></div><div class="actions">'+button('go',target?'طلب الإرسال':'إنشاء رابط',true)+button('pick','إضافة ملفات')+button('pickDir',icon('folder')+'مجلد')+button('reset','إلغاء')+'</div>')
  showFiles(selected,'edit')
  if(!target){
    protection.hidden=false
    view.querySelector('.actions').before(protection)
  }
  $('go').onclick=target?(room?()=>roomTransfer(target,randomHex(48),true):requestLocal):createLink
}
function add(files){
  if(!window.RTCPeerConnection || !crypto.subtle || !files.length || active || packing || pendingPeer || downloads.length || $('join'))return
  const next=selected.concat(Array.from(files))
  if(!validFiles(next)){
    screen(big('file')+'<h2>تجاوزت حدود المشاركة</h2><p>اختر حتى ٢٠ ملفًا بأسماء لا تتجاوز ٣٠٠ حرف.</p>'+button('back','العودة للاختيار'))
    return
  }
  selected=next
  if(room&&!target)return roomList()
  if(mode==='local' && !target)return nearby?devices():switchMode('local')
  choose()
}
input.onchange=()=>{add(input.files);input.value=''}
document.ondragover=e=>{e.preventDefault();document.body.classList.add('drag')}
document.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('drag')}
document.ondrop=e=>{
  e.preventDefault()
  document.body.classList.remove('drag')
  if(document.querySelector('dialog[open]')||packing)return
  const entries=Array.from(e.dataTransfer.items,i=>i.webkitGetAsEntry?.()).filter(Boolean)
  if(entries.some(item=>item.isDirectory))packFolder([],entries)
  else add(e.dataTransfer.files)
}
const cancel=button('reset','إلغاء')
function displayCode(){
  const label=document.createElement('p')
  label.className='privacy-hint'
  const code=document.createElement('bdi')
  code.id='comparison'
  label.append('طابق رمز الاتصال على الجهازين ',code)
  view.querySelector('h2').after(label)
  active.comparisonCode().then(value=>{
    if(value)code.textContent=value.slice(0,4)+' '+value.slice(4)
    else label.textContent='تعذّر عرض رمز الاتصال على هذا المتصفح.'
  }).catch(()=>label.remove())
}
const ui={
  retryPassword(){
    stop()
    invitationScreen(true)
  },
  ready(url,invite){
    screen('<h2>رابط المشاركة جاهز</h2><div id="qr" aria-label="رمز المشاركة"></div><input id="url" dir="ltr" aria-label="رابط المشاركة" readonly><p class="privacy-hint">'+
      (invite.protected?'محمي بكلمة مرور · ':'')+'مرات الاستلام المتبقية '+invite.left+' · ينتهي خلال <bdi id="remaining"></bdi></p><p class="privacy-hint">أبقِ الصفحة مفتوحة حتى يكتمل النقل.</p><div class="actions">'+button('copy','نسخ الرابط',true)+button('revoke','إبطال الرابط')+'</div>')
    const tick=()=>{
      const seconds=Math.max(0,Math.ceil((invite.expires-Date.now())/1000))
      $('remaining').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    }
    tick()
    countdown=setInterval(tick,1000)
    $('revoke').onclick=()=>{
      stop()
      screen(big('shield')+'<h2>أُبطل رابط المشاركة</h2><p>لن يقبل هذا الرابط اتصالات جديدة.</p>'+button('back','العودة إلى الملفات',true)+button('reset','إنهاء'))
    }
    $('url').value=url
    $('url').onclick=()=>$('url').select()
    $('copy').onclick=async e=>{
      const target=e.currentTarget
      try{await navigator.clipboard.writeText(url);target.textContent='تم النسخ'}
      catch{$('url')?.select();target.textContent='انسخ الرابط المحدد'}
    }
    const qr=qrcode(0,'M')
    qr.addData(url)
    qr.make()
    $('qr').innerHTML=qr.createSvgTag(3,12)
  },
  connecting(){screen(big('wifi',true)+'<h2>جارٍ ربط الجهازين…</h2><p>قد يستغرق الاتصال بضع ثوانٍ.</p>'+cancel)},
  waiting(){
    leaveNearby()
    screen(big('wifi',true)+'<h2>بانتظار موافقة المستلم</h2><p>أبقِ الصفحة مفتوحة حتى يكتمل النقل.</p>'+cancel)
    displayCode()
  },
  review(files,error=''){
    if(!error)cue('incoming')
    leaveNearby()
    const direct=files.length===1 && !!window.showSaveFilePicker
    const temporary=!!window.FileSystemFileHandle?.prototype.createWritable && !!navigator.storage?.getDirectory
    const tip=direct?'للملفات الكبيرة، استخدم الحفظ المباشر في نافذة عادية لتفادي حدود التخزين المؤقت.':temporary?'استخدم نافذة عادية ومساحة كافية للتخزين المؤقت والتنزيل.':'هذا المتصفح لا يدعم الكتابة على القرص. جرّب متصفحًا أحدث.'
    screen('<h2>'+(localName?'طلب من '+localName:'ملفات بانتظارك')+'</h2><div class="list"></div><p>'+ (error||tip) +'</p><p>اقبل الملفات من شخص تثق به فقط.</p><div class="actions">'+
      (direct?button('direct','حفظ مباشر',true):'')+
      (temporary?button('accept',direct?'استلام مؤقت':'قبول واستلام',!direct):'')+button('reject','رفض')+'</div>')
    showFiles(files)
    displayCode()
    if(direct)$('direct').onclick=()=>active.accept(true)
    if(temporary)$('accept').onclick=()=>active.accept()
    $('reject').onclick=()=>{stop('reject');reset()}
  },
  recover(bytes,total,deadline){
    screen(big('wifi',true)+'<h2 id="recovering">انقطع الاتصال مؤقتًا</h2><progress aria-label="البيانات المحفوظة" max="100" value="'+(total?bytes*100/total:0)+'"></progress><p dir="ltr">'+size(bytes)+' / '+size(total)+'</p><p>أبقِ الصفحتين مفتوحتين. ستُستأنف المشاركة تلقائيًا عند عودة الاتصال.</p><p id="retryTime"></p>'+cancel)
    const tick=()=>{
      const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000))
      $('retryTime').textContent='مهلة إعادة الاتصال '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    }
    tick()
    countdown=setInterval(tick,1000)
  },
  start(host,resumed=false){
    keepAwake(true)
    screen(big('wifi',true)+'<h2>جارٍ '+(host?'الإرسال':'الاستلام')+'…</h2>'+(resumed?'<p id="restored">عاد الاتصال واستُؤنف النقل</p>':'')+'<progress aria-label="تقدم النقل" max="100" value="0"></progress><p id="percent"></p><p id="speed"></p>'+cancel)
    const beam=document.querySelector('.beam')
    paintBeam(active?.files||selected)
    beam.classList.add(host?'sending':'receiving')
    beam.style.setProperty('--sent','0%')
  },
  progress(bytes,total,rate){
    const percent=total?Math.floor(100*bytes/total):100
    document.querySelector('.beam').style.setProperty('--sent',percent+'%')
    view.querySelector('progress').value=percent
    $('percent').textContent=percent+'% · '+size(bytes)+' / '+size(total)
    $('percent').dir='ltr'
    $('speed').textContent=bytes===total?'جارٍ التحقق من سلامة الملفات…':rate?
      size(rate)+' في الثانية · المتبقي نحو '+Math.ceil((total-bytes)/rate)+' ثانية':'جارٍ حساب السرعة…'
  },
  done(files,sink){
    finished()
    if(mode==='local'){
      if(files.length){
        const tray=document.createElement('section')
        tray.className='local-receipt'
        tray.innerHTML='<h3>تم استلام الملفات</h3><div class="list"></div><details><summary>إزالة من القائمة</summary><p>احفظ الملفات أولًا. ستُحذف النسخة المؤقتة.</p><button>تأكيد الإزالة</button></details>'
        view.after(tray)
        const urls=[]
        showFiles(files,'save',tray,urls)
        const clear=()=>{
          window.removeEventListener('pagehide',clear)
          urls.forEach(url=>URL.revokeObjectURL(url))
          sink.dispose()
          tray.remove()
        }
        tray.querySelector('button').onclick=clear
        window.addEventListener('pagehide',clear)
      }else sink?.dispose()
      toast(files.length?'تم استلام الملفات':sink?'تم حفظ الملف والتحقق منه':'تم الإرسال والتحقق من الملفات')
      // Let the completed session deliver its final acknowledgement and close itself.
      active=null
      selected=[]
      releaseArchives()
      lock(false)
      searchRetries=0
      switchMode('local')
      return
    }
    savedSink=sink
    const save=files.length>0
    screen(big('done')+'<h2>'+(save?'تم استلام الملفات':sink?'تم حفظ الملف والتحقق منه':'تم الإرسال والتحقق من الملفات')+'</h2>'+
      (save?'<p>اضغط على كل ملف لحفظه قبل مغادرة الصفحة.</p><div class="list"></div>':'')+button('reset','مشاركة جديدة',!save))
    if(save)showFiles(files,'save')
    if(outgoing && --outgoing.left>0 && Date.now()<outgoing.expires){
      $('reset').insertAdjacentHTML('beforebegin','<p>الرابط متوقف حتى تسمح بالاستلام التالي.</p>'+button('again','إتاحة الاستلام التالي',true))
      $('again').onclick=()=>{
        if(Date.now()>=outgoing.expires)return ui.error('انتهت صلاحية الرابط.')
        begin(selected.slice(),outgoing)
      }
      $('reset').textContent='إنهاء المشاركة'
    }else outgoing=null
  },
  error(message){
    stop()
    screen(big('x')+'<h2>تعذّرت المشاركة</h2><p id="error"></p>'+(selected.length?button('back','العودة إلى الملفات',true):button('reset','العودة للرئيسية')))
    $('error').textContent=mode==='local'?'توقّف الاتصال مع '+localName+'. '+message:message
  }
}
function createLink(){
  const password=$('protect').checked?$('secret').value:''
  if($('protect').checked && password.trim().length<12){
    protection.open=true
    $('secret').focus()
    $('secret').setCustomValidity(tr('استخدم كلمة مرور من ١٢ حرفًا على الأقل.'))
    $('secret').oninput=()=>$('secret').setCustomValidity('')
    $('secret').reportValidity()
    return
  }
  $('secret').value=''
  outgoing={token:randomHex(48),protected:!!password,expires:Date.now()+Number($('lifetime').value)*60000,left:Number($('uses').value)}
  begin(selected.slice(),outgoing,password)
}
function begin(files,invite,password=''){
  if(location.protocol==='file:'){
    screen(big('link')+'<h2>افتح النسخة المتصلة</h2><p>لإنشاء رابط قابل للمشاركة، افتح موقع وصلة واختر الملفات هناك.</p><a href="https://waslaa-app.pages.dev/" class="online">فتح وصلة</a>'+button('reset','العودة'))
    return
  }
  lock(true)
  screen(big('link')+'<h2>جارٍ تجهيز الاتصال…</h2>'+cancel)
  const session=active=new WaslaSession(files,ui)
  async function connect(){
    invite.keys??=await invitationKeys(invite.token,password)
    password=''
    if(!session.closed)await session.connect(invite)
  }
  connect().catch(()=>session.fail('تعذّر بدء الجلسة. تحقّق من المتصفح والاتصال.'))
}
function route(){
  if(!window.RTCPeerConnection||!crypto.subtle){
    lock(true)
    $('note').parentElement.hidden=true
    screen('<p role="alert">هذا المتصفح لا يدعم الاتصال المباشر. افتح رابط وصلة في متصفح يدعم WebRTC عبر HTTPS.</p>')
    return
  }
  const code=/^#room=([a-f0-9]{20})$/.exec(location.hash)?.[1]
  if(code&&code===room?.code)return
  leaveRoom()
  stop('cancel')
  selected=[]
  releaseArchives()
  if(code){switchMode('room');roomLobby(code);return}
  switchMode('link')
  invitationScreen(false)
}
function invitationScreen(retry){
  const match=/^#([wp])=([0-9a-f]{96})$/.exec(location.hash)
  const token=match?.[2]
  if(!token){
    if(location.hash)ui.error('رابط غير صالح. اطلب رابطًا جديدًا.')
    return
  }
  lock(true)
  const protectedLink=match[1]==='p'
  screen(big(protectedLink?'shield':'link')+'<h2>'+(protectedLink?'رابط محمي بكلمة مرور':'دعوة لاستقبال ملفات')+'</h2>'+
    (retry?'<p role="alert">تحقّق من كلمة المرور أو صلاحية الرابط. قد يكون الرابط مستخدمًا أو غير متاح حاليًا.</p>':'')+
    (protectedLink?'<input id="unlock" type="password" dir="auto" autocomplete="off" aria-label="كلمة مرور الرابط" placeholder="كلمة مرور الرابط" maxlength="128">':'')+
    '<p>اتصل لعرض الأسماء والأحجام قبل القبول. قد يظهر عنوان شبكتك للمرسل.</p><div class="actions">'+button('join','الاتصال بالمرسل',true)+cancel+'</div>')
  if(protectedLink){
    $('unlock').focus()
    $('unlock').onkeydown=e=>{if(e.key==='Enter')$('join').click()}
  }
  $('join').onclick=()=>{
    const secret=$('unlock')?.value||''
    if(protectedLink&&!secret)return $('unlock').focus()
    begin(null,{token,protected:protectedLink},secret)
  }
}
window.onhashchange=route
window.addEventListener('pagehide',()=>{stop('cancel');leaveRoom();selected=[];releaseArchives()})
window.addEventListener('pageshow',e=>{if(e.persisted)route()})
setupRooms()
setupFeatures()
route()

function setupInstall(){
  const card=$('install')
  const apple=/iPhone|iPod|iPad/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1)
  const android=/Android/.test(navigator.userAgent)
  if(!apple&&!android)return
  const standalone=matchMedia('(display-mode: standalone)')
  const update=()=>{card.hidden=!!navigator.standalone||standalone.matches}
  standalone.addEventListener?.('change',update)
  update()
  if(apple){
    if(ownDevice.type==='آيباد')$('installTitle').textContent='أضف وصلة إلى الآيباد'
    return
  }
  $('installTitle').textContent='أضف وصلة إلى جوالك'
  $('appleSteps').hidden=true
  $('androidSteps').hidden=false
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    const install=$('installNow')
    install.hidden=false
    install.onclick=async()=>{
      install.hidden=true
      try{await event.prompt()}catch{ /* Manual installation steps remain available. */ }
    }
  })
  window.addEventListener('appinstalled',()=>{card.hidden=true})
}
setupInstall()

// Long exposure trails. Bake the filaments on resize, animate pulses independently.
;(()=>{
 const canvas=$('ribbons'),ctx=canvas.getContext('2d'),base=document.createElement('canvas'),b=base.getContext('2d')
 const still=matchMedia('(prefers-reduced-motion: reduce)')
 let w,h,dark,mouse=0,shift=0,frame,last=0
 function y(x,s){
   return h*(.785+.065*Math.sin(6*x-1.3)+s*(.21*Math.cos(5*x+.5)+.075)+.08*s*s-.415*Math.pow(x,22))
 }
 function build(){
  dark=document.documentElement.classList.contains('dark')
  const d=Math.min(1.5,devicePixelRatio)
  w=canvas.width=base.width=innerWidth*d
  h=canvas.height=base.height=innerHeight*d
  let seed=10
  const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  function halo(x,v,r,color){
   const g=b.createRadialGradient(x,v,0,x,v,r)
   g.addColorStop(0,color);g.addColorStop(1,'transparent')
   b.fillStyle=g;b.fillRect(0,0,w,h)
  }
  halo(w*.85,h*.73,w*.54,dark?'#9f391e67':'#ffc58480')
  halo(w*.14,h*.38,w*.51,dark?'#52324963':'#ffbea956')
  for(let i=0;i<750;i++){
    b.fillStyle=dark?'rgba(255,213,181,'+rnd()*.34+')':'#95402040'
    b.beginPath();b.arc(rnd()*w,rnd()*h,rnd()*1.25,0,7);b.fill()
  }
  b.globalCompositeOperation=dark?'lighter':'source-over'
  for(let i=-15;i<159;i++){
   const s=(rnd()-.48)*rnd()*1.85,phase=rnd()*7
   b.beginPath()
   for(let j=-2;j<=202;j++){
    const x=j/200
    b.lineTo(w*x,y(x,s)+h*.027*Math.sin(10*x+phase)*s)
   }
   b.lineWidth=i<0?(i+16)*8:rnd()*1.6+.28
   b.globalAlpha=i<0?.019:(.045+rnd()**5*.61)*(1-.7*Math.abs(s))
   b.strokeStyle=i<0?'#f63504':['#ff5814','#ff8a36','#ff3412','#ffb580','#d64115'][i%5]
   b.stroke()
  }
  b.globalAlpha=1
  cancelAnimationFrame(frame);draw(performance.now(),true)
 }
 function draw(t,force){
  if(!still.matches)frame=requestAnimationFrame(t=>draw(t,false))
  if(!force&&t-last<32)return
  last=t;shift+=(mouse-shift)*.08
  ctx.clearRect(0,0,w,h)
  ctx.drawImage(base,0,0)
  if(still.matches)return
  ctx.globalCompositeOperation=dark?'lighter':'source-over'
  for(let i=0;i<34;i++){
   const x=1.12-((t*(.000055+i%6*.000012)+i*.619)%1.24),s=Math.sin(i*57)*.56
   const g=ctx.createLinearGradient(x*w,0,(x+.105)*w,0)
   g.addColorStop(0,dark?'#ffe4b9':'#ff6500');g.addColorStop(.1,'#ff761cd0');g.addColorStop(1,'#ff460000')
   ctx.strokeStyle=g;ctx.lineWidth=1+i%3*.65
   ctx.beginPath()
   for(let j=0;j<24;j++){const u=x+j*.0047;ctx.lineTo(u*w,y(u,s)+shift*24)}
   ctx.stroke()
  }
  ctx.globalCompositeOperation='source-over'
 }
 let timer
 addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(build,100)})
 addEventListener('pointermove',e=>mouse=e.clientY/innerHeight-.5)
 still.addEventListener('change',build)
 new MutationObserver(build).observe(document.documentElement,{attributes:true,attributeFilter:['class']})
 build()
})()

;(()=>{
 const panel=document.querySelector('.panel')
 const slips=$('folder').content.querySelectorAll('.slip')
 slips.forEach((el,i)=>el.innerHTML=icon(['picture','sound','file'][i]))
 view.querySelectorAll('.slip').forEach((el,i)=>el.innerHTML=slips[i].innerHTML)
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 panel.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||reduced.matches)return
   const r=panel.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
   panel.style.setProperty('--gx',x*100+'%')
   panel.style.setProperty('--gy',y*100+'%')
   panel.style.setProperty('--lean',(x-.5)*28+'deg')
 })
 panel.addEventListener('pointerleave',()=>{
   for(const prop of ['--gx','--gy','--lean'])panel.style.removeProperty(prop)
 })
})()

;(()=>{
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 for(const surface of document.querySelectorAll('dialog,.choice-list')){
   surface.addEventListener('pointermove',e=>{
     if(e.pointerType!=='mouse'||reduced.matches)return
     const box=surface.getBoundingClientRect()
     surface.style.setProperty('--gx',100*(e.clientX-box.left)/box.width+'%')
     surface.style.setProperty('--gy',100*(e.clientY-box.top)/box.height+'%')
   })
   surface.addEventListener('pointerleave',()=>{
     surface.style.removeProperty('--gx')
     surface.style.removeProperty('--gy')
   })
 }
})()
