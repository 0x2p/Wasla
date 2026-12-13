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
   const p=await b.newPage({locale:'ar-SA',viewport:i?{width:390,height:830}:{width:1360,height:920}})
   p.setDefaultTimeout(45000)
   p.on('pageerror',e=>console.log(i,e.message))
   p.on('console',m=>{if(m.type()==='error')console.log(i,m.text().split('://')[0])})
   pages.push(p)
  }
  const [s,r]=pages
  const files=[{name:'صورة عشوائية.bin',buffer:randomBytes(3145741)},{name:'empty.txt',buffer:Buffer.alloc(0)},{name:'test.txt',buffer:Buffer.from('وصلة')}].map(f=>({...f,mimeType:'application/octet-stream'}))
  await s.goto(base)
  const invite=async()=>{
   await s.setInputFiles('#files',files)
   await s.click('#go')
   const url=await s.inputValue('#url')
   assert(url.includes('#w='))
   await r.goto(url)
   await r.click('#join')
   await r.waitForSelector('#accept')
   console.log('connected')
   return url
  }
  const url=await invite()
  await r.click('#accept')
  await r.waitForSelector('a.row')
  for(const [i,f] of files.entries()){
   const [d]=await Promise.all([r.waitForEvent('download'),r.locator('a.row').nth(i).click()])
   assert.equal(d.suggestedFilename(),f.name)
   assert.equal(sha(await fs.readFile(await d.path())),sha(f.buffer))
   console.log('verified',f.buffer.length)
  }
  await s.getByText('تم الإرسال والتحقق من الملفات').waitFor()
  await r.reload()
  await r.click('#join')
  await r.waitForSelector('#error')
  console.log('reused link refused')
  await s.click('#reset')
  await invite()
  await r.click('#reject')
  await s.waitForSelector('#error')
  assert.match(await s.innerText('#error'),/رفض/)
  console.log('reject OK')
  await s.click('#back')
  await s.click('#reset')
  files[0].buffer=randomBytes(16*1024*1024)
  await invite()
  await r.click('#accept')
  // Avoid waiting for the button animation while a fast transfer completes.
  await r.waitForFunction(()=>{
    const bar=document.querySelector('progress')
    if(!bar||bar.value>=bar.max)return false
    document.querySelector('#reset').click()
    return true
  })
  await s.waitForSelector('#error')
  assert.equal(await r.locator('a.row').count(),0)
  console.log('cancel OK')
 }catch(e){
  for(const p of pages)console.log(await p.locator('#view').innerText({timeout:1000}).catch(()=>'no page'))
  throw e
 }finally{await Promise.all(browsers.map(b=>b.close()))}
})()

