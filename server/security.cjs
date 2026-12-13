const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {randomBytes,createHash}=require('node:crypto')
const fs=require('node:fs/promises')
const base=process.argv[2]||'http://127.0.0.1:8870/'
const sha=b=>createHash('sha256').update(b).digest('hex')
;(async()=>{
 const browsers=[]
 const pages=[]
 try{
  for(let i=0;i<2;i++){
   const b=await chromium.launch({channel:'chrome'})
   browsers.push(b)
   const p=await b.newPage({viewport:i?{width:390,height:830}:{width:1360,height:920}})
   p.setDefaultTimeout(45000)
   p.on('pageerror',e=>console.log(i,e.message))
   p.on('console',m=>{if(m.type()==='error')console.log(i,m.text().split('://')[0])})
   pages.push(p)
  }
  const [s,r]=pages
  const files=[{name:'صورة عشوائية.bin',buffer:randomBytes(3145741)},{name:'empty.txt',buffer:Buffer.alloc(0)},{name:'test.txt',buffer:Buffer.from('وصلة')}].map(f=>({...f,mimeType:'application/octet-stream'}))
  await s.goto(base)
  const password=randomBytes(16).toString('hex')
  await s.setInputFiles('#files',files)
  await s.click('#security summary')
  await s.click('#usesButton')
  await s.getByRole('option',{name:'مرتان'}).click()
  await s.click('#lifetimeButton')
  await s.getByRole('option',{name:'٥ دقائق'}).click()
  await s.check('#protect')
  await s.waitForTimeout(450)
  await s.screenshot({path:'tmp/wasla-security.png'})
  await s.fill('#secret',password)
  await s.click('#go')
  const url=await s.inputValue('#url')
  assert(url.includes('#p=')&&!url.includes(password))
  assert.match(await s.innerText('#remaining'),/^(4:|5:00)/)
  await r.goto(url)
  async function unlock(secret){
    await r.fill('#unlock',secret)
    await r.click('#join')
  }
  await unlock('incorrect-password')
  await r.waitForSelector('[role=alert]')
  assert.equal(await r.locator('.list').count(),0)
  assert.equal(await s.inputValue('#url'),url)
  console.log('incorrect password did not consume invitation')
  for(let i=0;i<2;i++){
    await unlock(password)
    await Promise.all([s,r].map(p=>p.waitForFunction(()=>document.querySelector('#comparison')?.textContent.length===9)))
    assert.equal(await s.innerText('#comparison'),await r.innerText('#comparison'))
    if(i===0 && process.argv.includes('--interrupt')){
      // Drop the first verification acknowledgement after the file is committed.
      await r.evaluate(()=>{
        const send=WaslaSession.prototype.send
        WaslaSession.prototype.send=function(msg){
          if(!window.boundary && msg.kind==='verified'){
            window.boundary=true
            this.channel.close()
            return
          }
          send.call(this,msg)
        }
      })
      await s.evaluate(()=>{
        window.fileStarts=[]
        const pump=WaslaSession.prototype.pump
        WaslaSession.prototype.pump=function(...args){
          window.fileStarts.push(this.index)
          return pump.apply(this,args)
        }
      })
    }
    await r.click('#accept')
    if(i===0 && process.argv.includes('--interrupt')){
      await r.waitForSelector('#recovering')
      await r.context().setOffline(true)
      await r.waitForTimeout(3200)
      await r.context().setOffline(false)
      console.log('back online')
    }
    await r.waitForSelector('a.row')
    const [d]=await Promise.all([r.waitForEvent('download'),r.locator('a.row').first().click()])
    assert.equal(sha(await fs.readFile(await d.path())),sha(files[0].buffer))
    await s.getByText('تم الإرسال والتحقق من الملفات').waitFor()
    if(i===0){
      if(process.argv.includes('--interrupt')){
        assert.deepEqual(await s.evaluate(()=>window.fileStarts),[0,1,2])
        console.log('boundary recovery OK')
      }
      await s.click('#again')
      assert.equal(await s.inputValue('#url'),url)
    }
    await r.reload()
  }
  assert.equal(await s.locator('#again').count(),0)
  await unlock(password)
  await r.waitForSelector('[role=alert]')
  console.log('two verified transfers; third denied')
  await s.click('#reset')
  await s.setInputFiles('#files',files)
  await s.click('#go')
  const revoked=await s.inputValue('#url')
  await s.click('#revoke')
  await r.goto(revoked)
  await r.click('#join')
  await r.waitForSelector('#error')
  console.log('revocation OK')
  await s.click('#back')
  await s.evaluate(()=>{
    const option=document.createElement('option')
    option.value=String(2/60)
    document.getElementById('lifetime').append(option)
    option.selected=true
  })
  await s.click('#go')
  const expired=await s.inputValue('#url')
  await s.waitForSelector('#error')
  await r.goto(expired)
  await r.click('#join')
  await r.waitForSelector('#error')
  console.log('expiry OK')
  if(base.startsWith('http://127.')){
    await s.click('#back')
    await s.click('#security summary')
    await s.click('#lifetimeButton')
    await s.getByRole('option',{name:'١٠ دقائق'}).click()
    await s.click('#go')
    await r.goto(await s.inputValue('#url'))
    await r.click('#join')
    await r.waitForSelector('#accept')
    await s.evaluate(()=>{
      const original=WaslaSession.prototype.send
      WaslaSession.prototype.send=function(msg){
        if(msg.kind==='end')msg.hash='0'.repeat(64)
        original.call(this,msg)
      }
    })
    await r.click('#accept')
    await r.waitForSelector('#error')
    assert.equal(await r.locator('a.row').count(),0)
    console.log('mismatched hash rejected')
  }
 }catch(e){
  for(const p of pages)console.log(await p.locator('#view').innerText({timeout:1000}).catch(()=>'no page'))
  throw e
 }finally{await Promise.all(browsers.map(b=>b.close()))}
})()
