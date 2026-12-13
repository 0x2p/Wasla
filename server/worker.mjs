// One ephemeral room per invitation. Only encrypted SDP crosses these sockets.
export default {
  fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/health') return new Response('ok')
    const match = /^\/(host|guest)\/([a-f0-9]{32})$/.exec(url.pathname)
    const origins=env.TEST_ORIGIN?[env.TEST_ORIGIN]:['https://waslaa-app.pages.dev','https://wasla-p2p.pages.dev']
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' ||
        !origins.includes(request.headers.get('Origin')))
      return new Response('Forbidden', {status:403})
    if(/^\/room\/[0-9a-f]{64}$/.test(url.pathname)){
      return env.ROOMS.get(env.ROOMS.idFromName(url.pathname)).fetch(request)
    }
    if(url.pathname==='/nearby'){
      const ip=env.TEST_ORIGIN?'127.0.0.1':request.headers.get('CF-Connecting-IP')
      if(!ip)return new Response('Unknown network',{status:403})
      // Devices with IPv6 privacy addresses normally share the network prefix.
      const network=ip.includes(':')?prefix64(ip):ip
      const room=env.ROOMS.idFromName('nearby/'+network)
      return env.ROOMS.get(room).fetch(request)
    }
    if(!match)return new Response('Not found',{status:404})
    return env.ROOMS.get(env.ROOMS.idFromName(match[2])).fetch(request)
  }
}

function prefix64(ip){
  const [left,right='']=ip.split('::')
  const a=left?left.split(':'):[]
  const b=right?right.split(':'):[]
  return [...a,...Array(Math.max(0,8-a.length-b.length)).fill('0'),...b].slice(0,4).join(':')
}

export class Room {
  constructor(ctx) { this.ctx = ctx }
  fetch(req) {
    const url=new URL(req.url)
    if(url.pathname==='/nearby'||url.pathname.startsWith('/room/'))return this.discover(req)
    const host = url.pathname.startsWith('/host/')
    const ttl=Number(url.searchParams.get('ttl')??600000)
    if(host&&(!Number.isSafeInteger(ttl)||ttl<1||ttl>3600000))
      return new Response('Invalid lifetime',{status:400})
    const peers = this.ctx.getWebSockets()
    const [client, server] = Object.values(new WebSocketPair())
    const owner = this.ctx.getWebSockets('host')[0]
    const current=owner?.deserializeAttachment()
    if (host ? peers.length : (!owner || owner.readyState !== 1 || peers.length !== 1 || current.paired || current.expires<=Date.now())) {
      server.accept()
      server.close(4004, 'Unavailable')
    } else {
      this.ctx.acceptWebSocket(server, [host ? 'host' : 'guest'])
      const expires=host?Date.now()+ttl:current.expires
      server.serializeAttachment({host, paired:!host, sent:false,expires})
      if (host) {
        this.ctx.storage.setAlarm(expires)
        server.send('ready')
      } else {
        owner.serializeAttachment({...current,paired:true})
        // An accepted invitation has a separate, bounded handshake window.
        this.ctx.storage.setAlarm(Date.now()+45000)
        owner.send('joined')
      }
    }
    return new Response(null, {status:101, webSocket:client})
  }
  discover(req){
    const url=new URL(req.url)
    const key=url.searchParams.get('key')
    const privateRoom=url.pathname.startsWith('/room/')
    const owner=privateRoom&&url.searchParams.get('create')==='1'
    if(!/^[0-9a-f]{130}$/.test(key))return new Response('Invalid key',{status:400})
    const sockets=this.ctx.getWebSockets().filter(p=>p.readyState===1)
    const [client,server]=Object.values(new WebSocketPair())
    if(privateRoom&&(owner?sockets.length>0:!sockets.some(p=>p.deserializeAttachment().owner))){
      server.accept()
      server.close(4010,'Unavailable')
    }else if(sockets.length>=12){
      server.accept()
      server.close(4008,'Full')
    }else{
      const id=crypto.randomUUID()
      this.ctx.acceptWebSocket(server,[id])
      server.serializeAttachment({id,key,owner,sent:[]})
      if(owner)this.ctx.storage.setAlarm(Date.now()+3600000)
      server.send(JSON.stringify({type:'welcome',id}))
      for(const peer of sockets){
        const other=peer.deserializeAttachment()
        peer.send(JSON.stringify({type:'peer',id,key,offer:false}))
        server.send(JSON.stringify({type:'peer',id:other.id,key:other.key,offer:true}))
      }
    }
    return new Response(null,{status:101,webSocket:client})
  }
  relay(ws,state,data){
    if(typeof data!=='string'||data.length>48000)return ws.close(4002,'Invalid')
    let msg
    try{msg=JSON.parse(data)}catch{return ws.close(4002,'Invalid')}
    if(!msg || !/^[a-f0-9-]{36}$/.test(msg.to)||msg.to===state.id||
      typeof msg.box!=='string'||state.sent.includes(msg.to))return ws.close(4002,'Invalid')
    const target=this.ctx.getWebSockets(msg.to)[0]
    if(!target||target.readyState!==1)return
    state.sent=state.sent.slice(-15).concat(msg.to)
    ws.serializeAttachment(state)
    target.send(JSON.stringify({type:'signal',id:state.id,box:msg.box}))
  }
  webSocketMessage(ws, data) {
    const state = ws.deserializeAttachment()
    if(state.id)return this.relay(ws,state,data)
    const other = this.ctx.getWebSockets(state.host ? 'guest' : 'host')[0]
    if (!state.paired || state.sent || !other || typeof data !== 'string' || data.length > 48000 || !data.startsWith('sdp:'))
      return ws.close(4002,'Invalid')
    ws.serializeAttachment({...state,sent:true})
    other.send(data)
  }
  webSocketClose(ws) {
    const id=ws.deserializeAttachment()?.id
    for (const peer of this.ctx.getWebSockets()) {
      if (peer === ws || peer.readyState !== 1)continue
      if(ws.deserializeAttachment()?.owner)peer.close(4010,'Ended')
      else if(id)peer.send(JSON.stringify({type:'left',id}))
      else peer.close(4001,'Left')
    }
  }
  webSocketError(ws) { this.webSocketClose(ws) }
  alarm() {
    for (const peer of this.ctx.getWebSockets()) {
      const state=peer.deserializeAttachment()
      if(!state.paired && state.expires>Date.now())this.ctx.storage.setAlarm(state.expires)
      else peer.close(4003,'Expired')
    }
  }
}
