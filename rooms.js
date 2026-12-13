'use strict'
let room=null
function roomLobby(code=''){
  if(room)return roomList()
  screen(big('room')+'<h2>غرفة خاصة</h2><p>تواصل مع أجهزتك لمدة ساعة عبر رابط واحد.</p>'+
    button('createRoom','إنشاء غرفة',true)+'<div class="joinline"><input id="enterCode" dir="ltr" placeholder="رمز الغرفة" maxlength="32">'+button('joinRoom','انضمام')+'</div>')
  $('enterCode').value=code
  $('createRoom').onclick=()=>enterRoom(randomHex(10),true)
  $('joinRoom').onclick=()=>{
    const value=$('enterCode').value.toLowerCase().replace(/[\s-]/g,'')
    if(!/^[a-f0-9]{20}$/.test(value))return toast('تحقّق من رمز الغرفة.')
    enterRoom(value,false)
  }
  $('enterCode').onkeydown=e=>{if(e.key==='Enter')$('joinRoom').click()}
}
function leaveRoom(){
  if(!room)return
  room.group.close()
  room=null
  target=null
  $('messages').replaceChildren()
  $('message').value=''
  $('roomCode').value=''
  $('roomQR').replaceChildren()
  $('roomBar').hidden=true
  $('chat').classList.remove('unread')
  $('invitation').close()
  $('conversation').close()
  if(location.hash.startsWith('#room='))history.replaceState(null,'',location.pathname)
}
function enterRoom(code,owner){
  const state=room={code,owner}
  const group=state.group=new Nearby(()=>{
    if(state!==room)return
    if(!state.ready&&group.id){
      state.ready=true
      $('roomBar').hidden=false
      $('exitRoom').textContent=owner?'إنهاء الغرفة':'مغادرة'
      if(owner)showInvite()
    }
    if(active||packing||target&&group.peers.has(target.id))return
    target=null
    roomList()
  },()=>{},error=>{
    if(state!==room)return
    leaveRoom()
    if(active?.closed)return toast(error)
    stop('cancel')
    screen(big('room')+'<h2>تعذّر البقاء في الغرفة</h2><p>'+error+'</p>'+button('back','العودة'))
  },state)
  screen(big('room',true)+'<p>جارٍ الاتصال…</p>')
  group.start()
}
function showInvite(){
  if(!room)return
  const url=location.origin+location.pathname+'#room='+room.code
  const qr=qrcode(0,'M')
  qr.addData(url);qr.make()
  $('roomQR').innerHTML=qr.createSvgTag(4,16)
  $('roomCode').value=room.code.match(/.{4}/g).join('-')
  $('copyRoom').onclick=async()=>{
    try{await navigator.clipboard.writeText(url);$('invitation').close();toast('تم النسخ')}
    catch{prompt('انسخ رابط الغرفة',url)}
  }
  $('invitation').showModal()
}
function roomList(){
  const peers=Array.from(room.group.peers.values()).filter(p=>p.name)
  screen(selfBadge()+'<h2>غرفة خاصة</h2><p>'+(peers.length?'اختر جهازًا لإرسال الملفات':'بانتظار انضمام الأجهزة…')+'</p><div class="list devices"></div>')
  renderDevices(peers)
}
function appendMessage(name,text){
  const row=document.createElement('p')
  row.className='literal'
  row.dir='auto'
  const b=document.createElement('strong')
  b.textContent=name
  row.append(b,document.createElement('br'),text)
  const list=$('messages')
  list.append(row)
  if(list.children.length>100)list.firstChild.remove()
  list.scrollTop=list.scrollHeight
}
function roomMessage(peer,msg){
  if(room?.group!==peer.group)return
  if(msg.kind==='text'&&typeof msg.text==='string'&&msg.text.length<=2000){
    appendMessage(peer.name,msg.text)
    if(!$('conversation').open){$('chat').classList.add('unread');cue('message')}
  }else if(msg.kind==='invite'&&typeof msg.keys==='string'&&/^[0-9a-f]{96}$/.test(msg.keys)){
    if(active||target||packing||selected.length){
      peer.channel.send(JSON.stringify({kind:'busy'}))
      return
    }
    $('conversation').close()
    $('invitation').close()
    roomTransfer(peer,msg.keys,false)
  }else if(msg.kind==='busy'&&active?.recipient===peer&&active.stage==='connecting'){
    active.fail('الجهاز مشغول حاليًا. حاول لاحقًا.')
  }
}
function roomTransfer(peer,keys,sending){
  if(!room||peer.channel.readyState!=='open')return roomList()
  localName=peer.name
  lock(true)
  screen(big('wifi',true)+'<h2>جارٍ الاتصال بالجهاز…</h2>'+cancel)
  const session=active=new WaslaSession(sending?selected.slice():null,{...ui,
    ready(){
      if(peer.channel.readyState!=='open')return session.fail('غادر الجهاز قبل بدء النقل.')
      peer.channel.send(JSON.stringify({kind:'invite',keys}))
    }
  })
  session.recipient=peer
  session.connect({keys,expires:Date.now()+60000}).catch(()=>session.fail())
}
function setupRooms(){
  document.querySelector('.panel').append($('roomBar'))
  $('room').onclick=()=>switchMode('room')
  $('inviteRoom').onclick=showInvite
  $('exitRoom').onclick=()=>{
    if(active&&!active.closed)return toast('ألغِ النقل أولًا.')
    leaveRoom()
    reset()
  }
  $('chat').onclick=()=>{
    $('chat').classList.remove('unread')
    $('conversation').showModal()
    $('messages').scrollTop=$('messages').scrollHeight
    $('message').focus()
  }
  $('compose').onsubmit=e=>{
    e.preventDefault()
    const text=$('message').value.trim()
    if(!text||!room)return
    let count=0
    for(const peer of room.group.peers.values()){
      if(peer.name&&peer.channel.readyState==='open'&&peer.channel.bufferedAmount<65536){
        peer.channel.send(JSON.stringify({kind:'text',text}))
        count++
      }
    }
    if(!count){$('message').setCustomValidity(tr('لا توجد أجهزة متصلة.'));$('message').reportValidity();return}
    appendMessage(profile().alias||deviceCode,text)
    $('message').value=''
  }
  $('message').oninput=()=>$('message').setCustomValidity('')
  $('compose').querySelector('button').onclick=()=>$('message').setCustomValidity('')
}
