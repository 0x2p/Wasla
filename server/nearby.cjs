const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {randomBytes,createHash}=require('node:crypto')
const fs=require('node:fs/promises')
const base=process.argv[2]||'http://127.0.0.1:8870/'
const sha=b=>createHash('sha256').update(b).digest('hex')
;(async()=>{
 const browsers=[],pages=[]
 try{
  for(let i=0;i<2;i++){
   const b=await chromium.launch({channel:'chrome'})
   browsers.push(b)
   const p=await b.newPage({...(i?require('playwright').devices['Pixel 5']:{}),locale:'ar-SA',viewport:i?{width:390,height:830}:{width:1360,height:920},deviceScaleFactor:.75})
   p.setDefaultTimeout(24000)
   p.on('pageerror',e=>console.log(i,e.message))
   p.on('console',m=>{if(m.type()==='error')console.log(i,m.text().split('://')[0])})
   pages.push(p)
   await p.goto(base)
   p.on('console',m=>{if(m.text().startsWith('test:'))console.log(i,m.text())})
   await p.evaluate(()=>{
     for(const method of ['prepare','answer']){
       const original=LocalPeer.prototype[method]
       LocalPeer.prototype[method]=async function(...args){
         try{return await original.apply(this,args)}catch(e){console.log('test:',method,e.name,e.message);throw e}
       }
     }
   })
   if(i&&process.argv.includes('--hidden-host'))await p.evaluate(()=>{
     const read=Object.getOwnPropertyDescriptor(RTCPeerConnection.prototype,'localDescription').get
     Object.defineProperty(RTCPeerConnection.prototype,'localDescription',{get(){
       const d=read.call(this)
       return d&&new RTCSessionDescription({type:d.type,sdp:d.sdp.replace(/^a=candidate:.*\r\n/gm,'')})
     }})
   })
   await p.click('#local')
  }
  const [s,r]=pages
  const file={name:'اختبار.bin',buffer:randomBytes(5243201),mimeType:'application/octet-stream'}
  // Never select an unrelated nearby device, even when testing on a shared network.
  const [a,b]=await Promise.all(pages.map(p=>p.evaluate(()=>deviceCode)))
  assert.notEqual(a,b)
  const senderRow=s.locator('.device').filter({hasText:b})
  const receiverRow=r.locator('.device').filter({hasText:a})
  const pair=async()=>{
   await Promise.all([senderRow.waitFor(),receiverRow.waitFor()])
   console.log('connected')
  }
  await pair()
  await r.click('#link')
  await senderRow.waitFor({state:'detached'})
  console.log('removed')
  await r.click('#local')
  await pair()
  await s.waitForTimeout(600)
  if(base.startsWith('http://127.')){
   await s.screenshot({path:'tmp/nearby-desktop.png'})
   await r.screenshot({path:'tmp/nearby-mobile.png'})
  }
  await senderRow.click()
  await s.setInputFiles('#files',file)
  await s.click('#go')
  await Promise.all([s,r].map(p=>p.waitForFunction(()=>document.querySelector('#comparison')?.textContent.length===9)))
  assert.equal(await s.innerText('#comparison'),await r.innerText('#comparison'))
  if(process.argv.includes('--interrupt')){
    await r.evaluate(()=>{
      const flush=WaslaSession.prototype.flush
      WaslaSession.prototype.flush=async function(){
        await flush.call(this)
        if(!window.cutOnce){
          window.cutOnce=true
          this.channel.close()
        }
      }
    })
    await s.evaluate(()=>{
      const pump=WaslaSession.prototype.pump
      WaslaSession.prototype.pump=function(offset,state){
        if(offset)window.localOffset=offset
        return pump.call(this,offset,state)
      }
    })
  }
  await r.click('#accept')
  const [d]=await Promise.all([r.waitForEvent('download'),r.click('a.row')])
  assert.equal(sha(await fs.readFile(await d.path())),sha(file.buffer))
  await s.getByText('تم الإرسال والتحقق من الملفات').waitFor()
  console.log('verified',file.buffer.length)
  if(process.argv.includes('--interrupt')){
    const offset=await s.evaluate(()=>window.localOffset)
    assert(offset>=524288)
    console.log('LAN resumed',offset)
  }
  await pair()
  await receiverRow.click()
  await r.setInputFiles('#files',file)
  await r.click('#go')
  await s.click('#accept')
  const [reverse]=await Promise.all([s.waitForEvent('download'),s.click('a.row')])
  assert.equal(sha(await fs.readFile(await reverse.path())),sha(file.buffer))
  assert.equal(await r.locator('.local-receipt a.row').count(),1)
  console.log('second transfer verified without reset')
  await pair()
  await receiverRow.click()
  await r.setInputFiles('#files',file)
  await r.click('#go')
  await s.click('#reject')
  await r.waitForSelector('#error')
  assert.match(await r.innerText('#error'),/رفض/)
  console.log('reverse reject OK')
 }catch(e){
  for(const p of pages)console.log(await p.locator('#view').innerText({timeout:1000}).catch(()=>'no page'),await p.evaluate(()=>typeof nearby==='undefined'?null:[nearby?.id,nearby?.peers.size]).catch(()=>null))
  throw e
 }finally{await Promise.all(browsers.map(b=>b.close()))}
})()
