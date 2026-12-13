const {chromium}=require('playwright')
const {createHash,randomBytes}=require('node:crypto')
const {createReadStream}=require('node:fs')
const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const assert=require('node:assert/strict')
const base=process.argv[2]||'http://127.0.0.1:8870/'
const mib=1024**2
const length=Number(process.argv[3]||2048)*mib+317
const memory=[]
;(async()=>{
  const source=path.join(os.tmpdir(),'wasla-'+randomBytes(12).toString('hex')+'.bin')
  const browsers=[],pages=[]
  let interval
  const handle=await fs.open(source,'wx')
  try{
    const original=createHash('sha256')
    const block=randomBytes(mib)
    try{
      for(let n=0;n<length;n+=mib){
        const part=block.subarray(0,Math.min(mib,length-n))
        await handle.writeFile(part)
        original.update(part)
      }
    }finally{await handle.close()}
    console.log('source bytes',length)
    for(let i=0;i<2;i++){
      const b=await chromium.launchPersistentContext('',{channel:'chrome',headless:true})
      browsers.push(b)
      const p=await b.newPage()
      pages.push(p)
      p.setDefaultTimeout(60000)
      p.on('pageerror',e=>console.log(e.message))
      p.on('console',m=>{if(m.type()==='error')console.log(m.text().split('://')[0])})
    }
    const [s,r]=pages
    await s.goto(base)
    await s.setInputFiles('#files',source)
    await s.click('#go')
    await r.goto(await s.inputValue('#url'))
    await r.click('#join')
    await r.waitForSelector('#accept')
    const clients=await Promise.all(pages.map(p=>p.context().newCDPSession(p)))
    let ticks=0
    async function sample(){
      const row=await Promise.all(clients.map(async c=>{
        const h=await c.send('Runtime.getHeapUsage')
        return Math.round((h.usedSize+h.backingStorageSize)/mib)
      }))
      memory.push(row)
      if(ticks++%10===0)console.log('JS+backing MiB',row,await r.locator('#percent').textContent({timeout:500}).catch(()=>'starting'))
    }
    console.log('storage quota',await r.evaluate(async()=>(await navigator.storage.estimate()).quota))
    await r.evaluate(()=>{
      const orig=WaslaSession.prototype.message
      WaslaSession.prototype.message=async function(data){
        try{return await orig.call(this,data)}
        catch(e){console.log('stream error',this.received,e.name,e.message);throw e}
      }
    })
    r.on('console',m=>{if(m.text().startsWith('stream error'))console.log(m.text())})
    const interrupt=process.argv.includes('--interrupt')
    if(interrupt){
      await s.evaluate(()=>{
        window.offsets=[]
        const pump=WaslaSession.prototype.pump
        WaslaSession.prototype.pump=function(offset,state){
          window.offsets.push(offset||0)
          return pump.call(this,offset,state)
        }
      })
      await r.evaluate(()=>{
        const flush=WaslaSession.prototype.flush
        window.breaks=[]
        WaslaSession.prototype.flush=async function(){
          await flush.call(this)
          if(breaks.length<2 && this.received>=this.files[0].size*(breaks.length+1)/3){
            breaks.push(this.received)
            this.channel.close()
          }
        }
      })
    }
    const started=Date.now()
    await r.click('#accept')
    interval=setInterval(()=>sample().catch(()=>{}),1000)
    await r.waitForSelector('a.row,#error',{timeout:1200000})
    console.log('MiB/s', (length/mib*1000/(Date.now()-started)).toFixed(2))
    clearInterval(interval)
    if(await r.locator('#error').count())throw Error(await r.innerText('#error'))
    if(interrupt){
      const cuts=await r.evaluate(()=>breaks)
      const offsets=await s.evaluate(()=>window.offsets)
      console.log('cuts',cuts,'resumed at',offsets)
      assert.equal(cuts.length,2)
      assert.equal(offsets.length,3)
      assert(offsets[1]>=cuts[0]&&offsets[2]>=cuts[1])
    }
    const [d]=await Promise.all([r.waitForEvent('download'),r.click('a.row')])
    const out=createHash('sha256')
    let received=0
    for await(const chunk of createReadStream(await d.path())){
      received+=chunk.length
      out.update(chunk)
    }
    assert.equal(received,length)
    assert.equal(out.digest('hex'),original.digest('hex'))
    console.log('verified',received,'peak sampled JS+backing MiB',clients.map((_,i)=>Math.max(...memory.map(row=>row[i]))))
    await r.click('#reset')
    await r.waitForFunction(async()=>{
      const root=await navigator.storage.getDirectory()
      for await(const name of root.keys())if(name.startsWith('wasla-tmp-'))return false
      return true
    })
    console.log('temporary directory released')
  }catch(e){
    for(const p of pages)console.log(await p.locator('#view').innerText({timeout:1000}).catch(()=>''))
    throw e
  }finally{
    clearInterval(interval)
    await Promise.all(browsers.map(b=>b.close()))
    await fs.unlink(source)
  }
})()
