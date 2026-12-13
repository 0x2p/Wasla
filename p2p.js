'use strict'
const WINDOW_BYTES = 8 * 1024 * 1024
const READ_SIZE = 2 * 1024 * 1024
const RECOVERY_MS = 5 * 60 * 1000
const BLOCK = 512 * 1024
const MAX_FILES = 20
const CHUNK = 65536
const hex = bytes => Array.from(new Uint8Array(bytes), b=>b.toString(16).padStart(2,'0')).join('')
const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)))
const unhex = s => Uint8Array.from(s.match(/../g), pair=>parseInt(pair,16))

const totalSize = files => files.reduce((sum,f)=>sum+f.size,0)
function validFiles(files){
  return Array.isArray(files) && files.length>0 && files.length<=MAX_FILES &&
    files.every(f=>f && typeof f.name==='string' && f.name.length>0 && f.name.length<=300 &&
      Number.isSafeInteger(f.size) && f.size>=0) && Number.isSafeInteger(totalSize(files))
}
const unavailable='الرابط منتهي أو مستخدم أو أغلق المرسل الصفحة.'
const unreachable='تعذّر الاتصال المباشر. جرّب شبكة أخرى ورابطًا جديدًا.'
const interrupted='انقطع الاتصال قبل اكتمال النقل.'
const signalOrigin=['127.0.0.1','localhost'].includes(location.hostname)
  ? 'ws://127.0.0.1:8871' : 'wss://wasla-signal.muhawwil-web.workers.dev'
// For protected links even the room ID requires the password. A wrong
// password reaches an empty room rather than consuming a real invitation.
async function invitationKeys(token,password){
  if(!password)return token
  const input=new TextEncoder().encode(password.normalize('NFC'))
  const base=await crypto.subtle.importKey('raw',input,'PBKDF2',false,['deriveBits'])
  input.fill(0)
  const bits=await crypto.subtle.deriveBits({
    name:'PBKDF2',salt:unhex(token),iterations:600000,hash:'SHA-256'
  },base,384)
  return hex(bits)
}
class WaslaSession {
  constructor(files, ui){
    this.host=!!files
    this.files=files
    this.ui=ui
    this.stage='connecting'
    this.index=0
    this.received=0
    this.downloads=[]
    this.pending=Promise.resolve()
    this.queued=0
    this.sent=0
    this.checkpoints=new Map()
    this.attempts=0
  }
  timeout(ms,reason){
    clearTimeout(this.clock)
    this.clock=setTimeout(()=>reason===interrupted?this.disconnected():this.fail(reason),ms)
  }
  close(){
    if(this.closed)return
    this.closed=true
    this.retrySession?.close()
    clearTimeout(this.retryTimer)
    clearTimeout(this.stallTimer)
    clearTimeout(this.deadlineTimer)
    this.checkpoints.clear()
    this.recoveryKey=null
    clearTimeout(this.clock)
    this.ws?.close()
    this.channel?.close()
    this.pc?.close()
    this.resume?.()
    this.sink?.dispose()
    this.block=null
    this.downloads=[]
  }
  fail(reason=interrupted){
    if(this.closed)return
    this.close()
    this.ui.error(reason)
  }
  async comparisonCode(){
    const prints=[this.pc.localDescription,this.pc.remoteDescription].map(desc=>
      desc.sdp.match(/^a=fingerprint:sha-256 ([A-F0-9:]+)/im)?.[1]?.toUpperCase())
    if(prints.some(p=>!p))return null
    const input=new TextEncoder().encode('wasla/verify/v1/'+prints.sort().join('/'))
    const digest=await crypto.subtle.digest('SHA-256',input)
    return String(new DataView(digest).getUint32(0)%100000000).padStart(8,'0')
  }
  async connect(invite){
    if(!window.RTCPeerConnection || !crypto.subtle)return this.fail('استخدم متصفحًا حديثًا وافتح وصلة عبر HTTPS.')
    this.timeout(18000,'تعذّر الوصول لخدمة الاتصال. تحقّق من الإنترنت وحاول مجددًا.')
    const room=invite.keys.slice(0,32)
    this.key=await crypto.subtle.importKey('raw',unhex(invite.keys.slice(32)),'AES-GCM',false,['encrypt','decrypt'])
    if(this.closed)return
    const ttl=invite.expires-Date.now()
    if(this.host && ttl<=0)return this.fail(unavailable)
    const ws=this.ws=new WebSocket(signalOrigin+'/'+(this.host?'host':'guest')+'/'+room+(this.host?'?ttl='+ttl:''))
    ws.onclose=e=>{
      if(this.channel?.readyState==='open' || this.closed)return
      if(this.pc?.remoteDescription && e.code===4001)return
      if(!this.host && e.code===4004 && invite.protected){
        this.close()
        this.ui.retryPassword()
        return
      }
      this.fail(e.code===4004 || e.code===4003 ? unavailable : 'انقطع اتصال تنسيق الجلسة. أنشئ رابطًا جديدًا.')
    }
    ws.onmessage=async({data})=>{
      if(this.closed)return
      try{
        if(data==='ready' && this.host){
          this.timeout(Math.max(0,invite.expires-Date.now()),'انتهت مهلة الرابط. أنشئ رابطًا جديدًا.')
          this.ui.ready(location.origin+location.pathname+(invite.protected?'#p=':'#w=')+invite.token,invite)
          return
        }
        this.timeout(45000,unreachable)
        this.ui.connecting()
        if(data==='joined' && this.host){
          if(Date.now()>=invite.expires)return this.fail(unavailable)
          this.createPeer()
          this.bind(this.pc.createDataChannel('wasla-stream-v2'))
          await this.signal(await this.pc.createOffer())
        }else if(data.startsWith('sdp:')){
          const bytes=Uint8Array.from(atob(data.slice(4)),c=>c.charCodeAt(0))
          const decoded=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},this.key,bytes.slice(12))
          const description=JSON.parse(new TextDecoder().decode(decoded))
          if(description.type!==(this.host?'answer':'offer'))throw Error()
          if(this.closed)return
          if(!this.host)this.createPeer()
          if(this.local)description.sdp=localSDP(description.sdp)
          await this.pc.setRemoteDescription(description)
          if(!this.host)await this.signal(await this.pc.createAnswer())
        }else throw Error()
      }catch{this.fail('تعذّر التحقق من الاتصال. اطلب رابطًا جديدًا.')}
    }
  }
  createPeer(){
    const pc=this.pc=new RTCPeerConnection({iceServers:this.local?[]:[{urls:'stun:stun.cloudflare.com:3478'}]})
    this.watchPeer(pc)
    if(!this.host)pc.ondatachannel=e=>this.bind(e.channel)
  }
  async signal(description){
    const pc=this.pc
    await pc.setLocalDescription(description)
    // Send one authenticated description after collecting ICE candidates.
    if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
      const timer=setTimeout(resolve,5000)
      pc.onicegatheringstatechange=()=>{
        if(pc.iceGatheringState==='complete'){clearTimeout(timer);resolve()}
      }
    })
    if(this.closed)return
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const desc=pc.localDescription.toJSON()
    if(this.local)desc.sdp=localSDP(desc.sdp)
    const plain=new TextEncoder().encode(JSON.stringify(desc))
    const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},this.key,plain)
    if(!this.closed)this.ws.send('sdp:'+btoa(String.fromCharCode(...iv,...new Uint8Array(ciphertext))))
  }
  bind(channel){
    if(this.closed || this.channel || channel.label!=='wasla-stream-v2' || !channel.ordered ||
      channel.maxRetransmits!=null || channel.maxPacketLifeTime!=null)return channel.close()
    this.channel=channel
    channel.binaryType='arraybuffer'
    channel.bufferedAmountLowThreshold=512*1024
    channel.onclose=channel.onerror=()=>{if(this.channel===channel)this.disconnected()}
    channel.onmessage=e=>{
      if(this.closed||this.channel!==channel)return
      const bytes=typeof e.data==='string'?e.data.length*2:e.data.byteLength
      // Bound the task queue even when a peer ignores the credit window.
      this.queued+=Math.max(bytes,4096)
      if(this.queued>WINDOW_BYTES+BLOCK)return this.fail('تجاوز الطرف الآخر سعة الاستقبال.')
      this.pending=this.pending.then(()=>this.message(e.data))
        .catch(()=>this.fail('توقّف النقل. تحقّق من مساحة التخزين وسلامة الملف.'))
        .finally(()=>{this.queued-=Math.max(bytes,4096)})
    }
    const opened=()=>{
      if(this.closed)return
      if(this.handoff)return this.handoff()
      if(this.rebinding){
        this.rebinding=false
        this.timeout(20000,interrupted)
        if(!this.host){
          this.send({kind:'checkpoint',index:this.index,offset:this.fileBytes,hash:this.lastHash})
        }
        return
      }
      if(this.stage!=='connecting')return
      this.ws?.close()
      this.timeout(180000,'انتهت مهلة الموافقة.')
      this.stage='waiting'
      if(this.host){
        this.recoveryKey=randomHex(48)
        this.send({kind:'list',recovery:this.recoveryKey,files:this.files.map(({name,size})=>({name,size}))})
        this.ui.waiting()
      }
    }
    channel.onopen=opened
    if(channel.readyState==='open')opened()
  }
  send(data){
    if(this.channel?.readyState==='open')this.channel.send(JSON.stringify(data))
    else if(!this.recovering&&!this.closed)this.disconnected()
  }
  start(){
    this.stage='transfer'
    this.started=performance.now()
    this.sampleBytes=0
    this.sampleTime=this.started
    this.ui.start(this.host)
    this.progress(0)
  }
  progress(bytes){
    if(this.recovering)return
    this.timeout(30000,interrupted)
    const now=performance.now()
    if(bytes!==totalSize(this.files) && now-this.lastDraw<120)return
    this.lastDraw=now
    if(now-this.sampleTime>=500){
      const current=(bytes-this.sampleBytes)*1000/(now-this.sampleTime)
      this.speed=this.speed?this.speed*.65+current*.35:current
      this.sampleTime=now
      this.sampleBytes=bytes
    }
    this.ui.progress(bytes,totalSize(this.files),this.speed||0)
  }
  async accept(direct=false){
    if(this.stage!=='review'||this.closed)return
    this.stage='preparing'
    try{
      const target=direct?await window.showSaveFilePicker({suggestedName:safeName(this.files[0].name)}):null
      if(this.closed)return
      if(direct)enableNotifications()
      this.sink=new DiskSink(target)
      await this.sink.prepare(totalSize(this.files))
      if(this.closed)return
      this.hasher=await hashwasm.createSHA256()
      this.block=new Uint8Array(BLOCK)
      this.used=0
      this.fileBytes=0
      if(this.closed)return
      await this.sink.open(0)
      if(this.closed)return
      this.start()
      this.send({kind:'accept',resume:!!this.recoveryKey})
    }catch(error){
      await this.sink?.dispose()
      if(this.closed)return
      this.stage='review'
      this.ui.review(this.files,error.name==='AbortError'?'':'تعذّر فتح مساحة التخزين. وفّر مساحة أو جرّب الحفظ المباشر.')
    }
  }
  async flush(){
    if(!this.used)return
    const part=this.block.subarray(0,this.used)
    this.hasher.update(part)
    await this.sink.writer.write(part)
    if(this.closed)return
    this.used=0
    this.progress(this.received)
    this.send({kind:'progress',bytes:this.received})
  }
  async message(data){
    if(this.closed)return
    if(typeof data!=='string'){
      if(this.host || this.stage!=='transfer' || !data.byteLength || data.byteLength>CHUNK ||
        this.fileBytes+data.byteLength>this.files[this.index].size)throw Error()
      if(this.used+data.byteLength>BLOCK)await this.flush()
      if(this.closed)return
      this.block.set(new Uint8Array(data),this.used)
      this.used+=data.byteLength
      this.fileBytes+=data.byteLength
      this.received+=data.byteLength
      if(this.used===BLOCK)await this.flush()
      return
    }
    if(data.length>16000)throw Error()
    const msg=JSON.parse(data)
    if(msg.kind==='reject')return this.fail('رفض المستلم الطلب.')
    if(msg.kind==='cancel')return this.fail('ألغى الطرف الآخر المشاركة.')
    if(this.recovering && this.channel){
      if(this.host && msg.kind==='checkpoint')return this.checkpoint(msg)
      if(!this.host && msg.kind==='continue' && msg.index===this.index && msg.offset===this.fileBytes){
        this.restored(this.received)
        return
      }
      throw Error()
    }
    if(this.host){
      if(msg.kind==='accept' && this.stage==='waiting'){
        if(!msg.resume)this.recoveryKey=null
        this.start()
        this.pump()
      }else if(msg.kind==='progress' && this.stage==='transfer' && Number.isSafeInteger(msg.bytes) &&
               msg.bytes>this.received && msg.bytes<=this.sent){
        this.received=msg.bytes
        for(const position of this.checkpoints.keys()){
          if(position<this.received)this.checkpoints.delete(position)
        }
        this.resume?.()
        this.progress(this.received)
      }else if(msg.kind==='verified' && this.stage==='transfer' && this.expected && msg.hash===this.expected){
        this.expected=null
        this.checkpoints.clear()
        this.index++
        if(this.index===this.files.length){
          this.send({kind:'complete'})
          this.stage='done'
          this.ui.done([])
          if(!this.channel)return this.close()
          this.channel.onclose=this.channel.onerror=()=>this.close()
          clearTimeout(this.clock)
          this.clock=setTimeout(()=>this.close(),10000)
        }else this.pump()
      }else throw Error()
    }else if(msg.kind==='list' && this.stage==='waiting' && validFiles(msg.files)){
      if(typeof msg.recovery==='string'&&/^[0-9a-f]{96}$/.test(msg.recovery))this.recoveryKey=msg.recovery
      this.files=msg.files
      this.stage='review'
      this.ui.review(this.files)
    }else if(msg.kind==='end' && this.stage==='transfer'){
      const f=this.files[this.index]
      if(this.fileBytes!==f.size)throw Error()
      await this.flush()
      if(this.closed)return
      const hash=this.hasher.digest('hex')
      if(hash!==msg.hash)throw Error()
      this.lastHash=hash
      const blob=await this.sink.commit()
      if(this.closed)return
      if(blob)this.downloads.push({name:f.name,blob})
      this.progress(this.received)
      this.index++
      this.fileBytes=0
      if(this.index===this.files.length)this.stage='verified'
      else{
        this.hasher.init()
        await this.sink.open(this.index)
      }
      if(!this.closed)this.send({kind:'verified',hash})
    }else if(msg.kind==='complete' && this.stage==='verified'){
      this.finishReceiving()
    }else throw Error()
  }
  finishReceiving(){
    this.ui.done(this.downloads,this.sink)
    this.sink=null
    this.close()
  }
  watchPeer(pc){
    pc.onconnectionstatechange=()=>{
      if(this.pc!==pc||this.closed)return
      clearTimeout(this.stallTimer)
      if(pc.connectionState==='disconnected'){
        this.stallTimer=setTimeout(()=>{if(this.pc===pc)this.disconnected()},4000)
      }else if(['failed','closed'].includes(pc.connectionState))this.disconnected()
    }
  }
  disconnected(){
    if(this.closed||this.stage==='done')return
    if(!this.recoveryKey||!['transfer','verified'].includes(this.stage))
      return this.fail(this.stage==='connecting'?unreachable:interrupted)
    if(this.recovering&&!this.channel)return
    clearTimeout(this.clock)
    clearTimeout(this.stallTimer)
    const old=this.channel
    this.channel=null
    old?.close()
    this.pc?.close()
    this.resume?.()
    if(!this.recovering){
      this.recovering=true
      this.deadline=Date.now()+RECOVERY_MS
      this.deadlineTimer=setTimeout(()=>this.expireRecovery(),RECOVERY_MS)
    }
    // Let already queued writes and file commits finish before reporting an offset.
    this.pending.then(()=>{
      if(this.closed||this.stage==='done')return
      if(!this.host){
        this.received-=this.used
        this.fileBytes-=this.used
        this.used=0
      }
      this.scheduleRetry(this.host?200:900)
    })
  }
  expireRecovery(){
    if(this.closed||!this.recovering)return
    if(!this.host && this.stage==='verified')return this.finishReceiving()
    this.fail('انتهت مهلة الاستئناف. ابدأ مشاركة جديدة.')
  }
  scheduleRetry(delay){
    if(this.closed)return
    clearTimeout(this.retryTimer)
    this.ui.recover(this.received,totalSize(this.files),this.deadline)
    this.retryTimer=setTimeout(()=>this.reconnect(),delay)
  }
  reconnect(){
    if(this.closed||!this.recovering||this.retrySession||this.channel)return
    const ttl=this.deadline-Date.now()
    if(ttl<=0)return this.expireRecovery()
    const retry=()=>{
      if(this.closed||this.retrySession!==next)return
      this.retrySession=null
      this.scheduleRetry(Math.min(6000,700*++this.attempts)+Math.random()*400)
    }
    // A private rendezvous shared only over the original DTLS channel.
    // Never re-open the public link or expand LAN discovery to public ICE.
    const next=this.retrySession=new WaslaSession(this.host?[]:null,{
      ready:()=>next.timeout(Math.min(25000,ttl),unreachable),
      connecting:()=>next.timeout(20000,unreachable),
      error:retry
    })
    next.local=this.local
    next.handoff=()=>{
      if(this.closed||next!==this.retrySession)return next.close()
      const pc=next.pc, ch=next.channel
      next.pc=next.channel=null
      next.close()
      this.retrySession=null
      this.pc=pc
      this.watchPeer(pc)
      pc.ondatachannel=event=>event.channel.close()
      this.rebinding=true
      this.bind(ch)
    }
    next.connect({keys:this.recoveryKey,expires:this.deadline}).catch(()=>next.fail())
  }
  restored(bytes){
    this.recovering=false
    this.attempts=0
    clearTimeout(this.deadlineTimer)
    this.sampleBytes=bytes
    this.sampleTime=performance.now()
    this.speed=0
    this.lastDraw=0
    this.ui.start(this.host,true)
    this.progress(bytes)
  }
  checkpoint(msg){
    const {index,offset}=msg
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(index))throw Error()
    const advanced=index===this.index+1
    if(advanced){
      if(!this.expected||msg.hash!==this.expected||offset!==0)throw Error()
    }else if(index!==this.index||offset>this.files[index].size)throw Error()
    const bytes=totalSize(this.files.slice(0,index))+offset
    if(bytes<this.received||bytes>this.sent)throw Error()
    const state=this.checkpoints.get(bytes)
    if(offset&&!state)throw Error()
    this.sent=this.received=bytes
    this.send({kind:'continue',index,offset})
    this.restored(bytes)
    if(advanced)return this.message(JSON.stringify({kind:'verified',hash:msg.hash}))
    this.expected=null
    this.pump(offset,offset?state:null)
  }
  pump(offset=0,state=null){
    const ch=this.channel
    if(!ch)return
    this.sendFile(ch,offset,state).catch(()=>{
      if(this.closed||ch!==this.channel)return
      if(ch.readyState!=='open')this.disconnected()
      else this.fail('تعذّرت قراءة الملف أو إرساله. أعد اختياره وحاول مجددًا.')
    })
  }
  async sendFile(ch,offset,state){
    const f=this.files[this.index]
    const hasher=await hashwasm.createSHA256()
    if(state)hasher.load(state)
    const step=Math.min(CHUNK,this.pc.sctp?.maxMessageSize||CHUNK)
    const stale=()=>this.closed||ch!==this.channel
    const read=pos=>f.slice(pos,pos+READ_SIZE).arrayBuffer().catch(()=>null)
    if(stale())return
    let next=offset<f.size?read(offset):null
    for(let pos=offset;pos<f.size;pos+=READ_SIZE){
      const data=await next
      if(stale())return
      if(!data||data.byteLength!==Math.min(READ_SIZE,f.size-pos))throw Error()
      // One bounded lookahead overlaps file I/O with hashing and SCTP transmission.
      next=pos+READ_SIZE<f.size?read(pos+READ_SIZE):null
      for(let start=0;start<data.byteLength;start+=BLOCK){
        const block=new Uint8Array(data,start,Math.min(BLOCK,data.byteLength-start))
        hasher.update(block)
        this.checkpoints.set(this.sent+block.length,hasher.save())
        for(let at=0;at<block.length;at+=step){
          const part=block.subarray(at,at+step)
          while(!stale() && this.sent+part.length-this.received>WINDOW_BYTES){
            await new Promise(resolve=>{this.resume=resolve})
            this.resume=null
          }
          if(stale())return
          if(ch.bufferedAmount>2*1024*1024)await new Promise(resolve=>{
            const finish=()=>{
              ch.removeEventListener('bufferedamountlow',finish)
              ch.removeEventListener('close',finish)
              resolve()
            }
            ch.addEventListener('bufferedamountlow',finish)
            ch.addEventListener('close',finish)
          })
          if(stale())return
          ch.send(part)
          this.sent+=part.length
        }
      }
    }
    if(stale())return
    this.expected=hasher.digest('hex')
    this.send({kind:'end',hash:this.expected})
  }
}

