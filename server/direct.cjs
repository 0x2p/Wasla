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
  files.splice(1)
  await invite()
  await r.evaluate(()=>{window.showSaveFilePicker=async()=> (await navigator.storage.getDirectory()).getFileHandle('direct-test.bin',{create:true})})
  await r.click('#direct')
  await r.getByText('تم حفظ الملف والتحقق منه').waitFor()
  const hash=await r.evaluate(async()=>{
    const root=await navigator.storage.getDirectory()
    const file=await (await root.getFileHandle('direct-test.bin')).getFile()
    const h=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
    await root.removeEntry('direct-test.bin')
    return hex(h)
  })
  assert.equal(hash,sha(files[0].buffer))
  console.log('direct stream with simulated picker verified')
 }finally{await Promise.all(browsers.map(b=>b.close()))}
})()
