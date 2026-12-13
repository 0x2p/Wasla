const pw=require('playwright'),assert=require('node:assert/strict')
const base=process.argv[2]||'http://127.0.0.1:8870/'
const engines=process.argv.slice(3)
const opened=[],pages=[],errors=[]
;(async()=>{
 try{
 for(const engine of engines.length?engines:['chrome','msedge','firefox','webkit']){
  try{
   const browser=await (pw[engine]||pw.chromium).launch(pw[engine]?{}:{channel:engine})
   opened.push(browser)
   const p=await browser.newPage({locale:'en-US',reducedMotion:'reduce'})
   p.setDefaultTimeout(18000)
   p.on('pageerror',e=>errors.push(engine+' '+e.message))
   const response=await p.goto(base,{waitUntil:'domcontentloaded',timeout:45000})
   assert(response.ok())
   const supported=await p.evaluate(()=>!!window.RTCPeerConnection&&!!crypto.subtle)
   await p.waitForSelector(supported?'#pick':'#view [role=alert]')
   assert.equal(await p.getAttribute('html','dir'),'rtl')
   console.log(engine,browser.version(),await p.evaluate(()=>[typeof RTCPeerConnection,typeof window.FileSystemFileHandle?.prototype.createWritable]))
   for(const lang of ['ar','en']){
    await p.click('#settings')
    await p.click('#'+lang)
    for(const width of [320,390,768,1366]){
      await p.setViewportSize({width,height:680})
      const spill=await p.evaluate(async()=>{await document.fonts.ready; return ['html','#preferences','.panel','header'].filter(x=>{const t=document.querySelector(x);return t&&t.scrollWidth>t.clientWidth+2})})
      if(spill.length)errors.push([engine,lang,width,spill])
    }
    await p.click('#savePrefs')
    await p.click('#theme')
   }
   await p.reload({waitUntil:'domcontentloaded'})
   if(!supported){
    assert.match(await p.innerText('#view'),/WebRTC/)
    console.log(engine,'no WebRTC, fallback verified')
    continue
   }
   assert.equal(await p.innerText('#pick'),'Choose files')
   pages.push([engine,p])
  }catch(e){errors.push(engine+' '+e.message.slice(0,140))}
 }
 assert(pages.length>=2)
 for(let i=0;i<pages.length;i++){
  const [from,s]=pages[i],[to,r]=pages[(i+1)%pages.length]
  try{
   await s.goto(base,{waitUntil:'domcontentloaded'})
   await s.reload({waitUntil:'domcontentloaded'})
   await s.setInputFiles('#files',{name:'وصلة.txt',mimeType:'text/plain',buffer:Buffer.from('test-وصلة')})
   await s.click('#go')
   await r.goto(await s.inputValue('#url'),{waitUntil:'domcontentloaded'})
   await r.click('#join')
   await r.click('#accept')
   await r.waitForSelector('a.row')
   const [download]=await Promise.all([r.waitForEvent('download'),r.click('a.row')])
   assert.equal(await require('node:fs/promises').readFile(await download.path(),'utf8'),'test-وصلة')
   console.log('verified',from,to)
  }catch(e){errors.push([from,to,e.message.slice(0,105),await r.innerText('#view',{timeout:1000}).catch(()=>'-')])}
 }
 }finally{await Promise.all(opened.map(b=>b.close()))}
 if(errors.length){console.log(errors);process.exitCode=1}
})()
