'use strict'
// Discovery is opt-in. Only private host candidates or browser mDNS names
// can establish the channel. Network grouping alone never creates a device row.
function lanAddress(address){
  if(/^[a-z0-9-]{1,63}\.local\.?$/i.test(address))return true
  if(address.includes(':'))return /^(f[cd][a-f0-9]{2}|fe[89ab][a-f0-9]):[a-f0-9:]+$/i.test(address)
  const octets=address.split('.')
  if(octets.length!==4 || !octets.every(v=>/^(0|[1-9]\d{0,2})$/.test(v)&&Number(v)<256))return false
  const [a,b]=octets.map(Number)
  return a===10 || a===192&&b===168 || a===172&&b>=16&&b<=31 || a===169&&b===254
}
function localSDP(sdp){
  let count=0
  const lines=sdp.split(/\r?\n/).filter(line=>{
    if(!/^a=candidate:/i.test(line))return true
    const f=line.split(/\s+/)
    if(f[2]?.toLowerCase()!=='udp'||f[6]!=='typ'||f[7]!=='host'||!lanAddress(f[4]))return false
    count++
    return true
  })
  // Allow a phone hiding its addresses to initiate checks to the other LAN peer.
  if(!count)return lines.filter(line=>line!=='a=end-of-candidates').join('\r\n')
  return lines.join('\r\n')
}
function deviceInfo(){
  const ua=navigator.userAgent
  const type=/iPhone|iPod/.test(ua)?'آيفون':/iPad/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?'آيباد':
    /Android/.test(ua)?'أندرويد':/Windows/.test(ua)?'ويندوز':/Mac/.test(ua)?'ماك':'حاسوب'
  return {type,mobile:['آيفون','آيباد','أندرويد'].includes(type)}
}
const ownDevice=deviceInfo()
const deviceCode=randomHex(2).toUpperCase()
class Nearby{
  constructor(update,receive,failed,room=null){
    this.room=room
    this.update=update
    this.receive=receive
    this.failed=failed
    this.peers=new Map()
    this.status='جارٍ الاتصال…'
  }
  async start(){
    try{
      if(!window.RTCPeerConnection || !crypto.subtle)throw Error()
      const keys=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey'])
      this.secret=keys.privateKey
      const publicKey=hex(await crypto.subtle.exportKey('raw',keys.publicKey))
      if(this.closed)return
      const path=this.room?'/room/'+hex(await crypto.subtle.digest('SHA-256',unhex(this.room.code))):'/nearby'
      if(this.closed)return
      const ws=this.ws=new WebSocket(signalOrigin+path+'?key='+publicKey+(this.room?.owner?'&create=1':''))
      ws.onmessage=e=>this.handle(JSON.parse(e.data))
      ws.onclose=e=>{
        if(!this.closed)this.failed([4010,4003].includes(e.code)?'الغرفة مغلقة أو الرمز غير صحيح.':e.code===4008?'وصلت الشبكة إلى حد ١٢ جهازًا. استخدم رابطًا.':'انقطع اتصال الاكتشاف. أعد البحث أو استخدم رابطًا.')
      }
      this.timeout=setTimeout(()=>{if(!this.id)this.failed('تعذّر الاتصال بخدمة الاكتشاف.')},15000)
    }catch{this.failed('افتح الموقع عبر HTTPS في متصفح حديث.')}
  }
  handle(msg){
    if(this.closed)return
    if(msg.type==='welcome'){
      this.id=msg.id
      this.status='افتح «الشبكة المحلية» في وصلة على الجهاز الآخر.'
      this.update()
    }else if(msg.type==='peer'){
      const peer=new LocalPeer(this,msg)
      this.peers.set(msg.id,peer)
      peer.ready=peer.prepare().catch(()=>this.remove(peer))
    }else{
      const peer=this.peers.get(msg.id)
      if(!peer)return
      if(msg.type==='left')this.remove(peer)
      if(msg.type==='signal')peer.ready.then(()=>peer.answer(msg.box)).catch(()=>this.remove(peer))
    }
  }
  remove(peer){
    if(this.peers.get(peer.id)!==peer)return
    this.peers.delete(peer.id)
    peer.close()
    if(peer.pending)this.failed('غادر الجهاز قبل بدء النقل.')
    else this.update()
  }
  take(peer){
    this.peers.delete(peer.id)
    clearTimeout(peer.timer)
    peer.channel.onmessage=peer.channel.onclose=peer.channel.onerror=null
    peer.pc.onconnectionstatechange=null
  }
  close(){
    this.closed=true
    clearTimeout(this.timeout)
    this.ws?.close()
    for(const peer of this.peers.values())peer.close()
    this.peers.clear()
  }
}
class LocalPeer{
  constructor(group,msg){
    this.group=group
    this.id=msg.id
    this.offer=msg.offer
    this.groupKey=msg.key
    this.timer=setTimeout(()=>group.remove(this),18000)
  }
  async prepare(){
    const pub=await crypto.subtle.importKey('raw',unhex(this.groupKey),{name:'ECDH',namedCurve:'P-256'},false,[])
    this.key=await crypto.subtle.deriveKey({name:'ECDH',public:pub},this.group.secret,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
    if(this.closed)return
    const pc=this.pc=new RTCPeerConnection({iceServers:this.group.room?[{urls:'stun:stun.cloudflare.com:3478'}]:[]})
    pc.onconnectionstatechange=()=>{
      clearTimeout(this.grace)
      if(pc.connectionState==='disconnected')this.grace=setTimeout(()=>this.group.remove(this),5000)
      if(['failed','closed'].includes(pc.connectionState))this.group.remove(this)
    }
    if(this.offer){
      this.attach(pc.createDataChannel('wasla-stream-v2'))
      await this.describe(await pc.createOffer())
    }else pc.ondatachannel=e=>this.attach(e.channel)
  }
  async describe(desc){
    const pc=this.pc
    await pc.setLocalDescription(desc)
    if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
      const limit=setTimeout(resolve,6000)
      pc.onicegatheringstatechange=()=>{
        if(pc.iceGatheringState==='complete'){clearTimeout(limit);resolve()}
      }
    })
    if(this.closed)return
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const payload=new TextEncoder().encode(this.group.room?pc.localDescription.sdp:localSDP(pc.localDescription.sdp))
    const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:this.group.room?unhex(this.group.room.code):new Uint8Array(0)},this.key,payload)
    if(!this.closed)this.group.ws.send(JSON.stringify({to:this.id,box:btoa(String.fromCharCode(...iv,...new Uint8Array(bytes)))}))
  }
  async answer(box){
    if(this.closed)return
    const bytes=Uint8Array.from(atob(box),c=>c.charCodeAt(0))
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:this.group.room?unhex(this.group.room.code):new Uint8Array(0)},this.key,bytes.slice(12))
    if(this.closed)return
    const text=new TextDecoder().decode(clear)
    const sdp=this.group.room?text:localSDP(text)
    await this.pc.setRemoteDescription({type:this.offer?'answer':'offer',sdp})
    if(!this.offer)await this.describe(await this.pc.createAnswer())
  }
  attach(ch){
    if(this.closed||this.channel||ch.label!=='wasla-stream-v2')return ch.close()
    this.channel=ch
    const drop=()=>this.group.remove(this)
    ch.onclose=ch.onerror=drop
    const hello=()=>ch.send(JSON.stringify({kind:'hello',...ownDevice,...profile(),code:deviceCode}))
    if(ch.readyState==='open')hello()
    else ch.onopen=hello
    ch.onmessage=e=>{
      try{
        if(typeof e.data!=='string'||e.data.length>(this.group.room?13000:512))throw Error()
        const msg=JSON.parse(e.data)
        if(!this.name && msg.kind==='hello' && /^[A-F0-9]{4}$/.test(msg.code) &&
           ['آيفون','آيباد','أندرويد','ويندوز','ماك','حاسوب'].includes(msg.type)){
          clearTimeout(this.timer)
          this.type=msg.type
          this.code=msg.code
          this.mobile=msg.mobile===true
          this.identify(msg)
          cue('near')
        }else if(this.name && msg.kind==='profile'){
          this.identify(msg)
        }else if(this.name && this.group.room){
          roomMessage(this,msg)
        }else if(this.name && msg.kind==='start' && !this.pending){
          this.group.receive(this)
        }else if(this.pending && msg.kind==='ready'){
          this.pending()
        }else throw Error()
      }catch{drop()}
    }
  }
  identify(msg){
    this.alias=cleanAlias(msg.alias)
    this.avatar=Number.isInteger(msg.avatar)&&avatars[msg.avatar]?msg.avatar:(this.mobile?1:0)
    this.color=Number.isInteger(msg.color)&&palette[msg.color]?msg.color:0
    this.name=(this.alias||this.type)+' · '+this.code
    this.group.update()
  }
  request(ready){
    this.pending=ready
    this.timer=setTimeout(()=>this.group.remove(this),12000)
    this.channel.send(JSON.stringify({kind:'start'}))
  }
  close(){
    this.closed=true
    clearTimeout(this.timer)
    this.channel?.close()
    clearTimeout(this.grace)
    this.pc?.close()
  }
}
