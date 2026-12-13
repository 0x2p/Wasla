const {chromium,devices}=require('playwright'), assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 const desktop=await chromium.launchPersistentContext('',{channel:'chrome',headless:true,locale:'ar-SA'})
 try{
 for(const [i,device] of ['iPhone 13','Pixel 5',null].entries()){
 const p=await (device?b:desktop).newPage({locale:'ar-SA',...device?devices[device]:{viewport:{width:1360,height:860}},deviceScaleFactor:1})
 p.on('pageerror',e=>console.log(e.message))
 p.setDefaultTimeout(4000)
 await p.goto(process.argv[2]||require('node:url').pathToFileURL(process.cwd()+'/Wasla/index.html').href)
 if(i===0)await p.click('#theme')
 await p.waitForTimeout(900)
 assert.equal(await p.isVisible('#install'),!!device)
 if(device){
 assert(await p.isVisible(i?'#androidSteps':'#appleSteps'))
 await p.locator('#install').screenshot({path:'tmp/wasla-install'+i+'.png'})
 }
 if(process.argv[2]&&!device){
 const c=await p.context().newCDPSession(p)
 const m=await c.send('Page.getAppManifest')
 console.log('manifest',m.errors,m.url)
 const result=await c.send('Page.getInstallabilityErrors')
 assert.deepEqual(result.installabilityErrors,[])
 assert.deepEqual(m.errors,[])
 const sizes=await p.evaluate(async()=>{
   const links=Array.from(document.querySelectorAll('link[rel~=icon], link[rel=apple-touch-icon]'),el=>el.href)
   const manifest=await (await fetch('/manifest.webmanifest')).json()
   return Promise.all(links.concat(manifest.icons.map(item=>item.src)).map(async src=>{
     const img=new Image()
     img.src=src
     await img.decode()
     return img.naturalWidth
   }))
 })
 console.log('installable, icon widths',sizes)
 assert.deepEqual(sizes.filter((_,idx)=>idx!==1),[32,180,192,512,512])
 }
 await p.setInputFiles('#files',{name:'وصلة.txt',mimeType:'text/plain',buffer:Buffer.from('hello')})
 await p.click('#security summary')
 await p.waitForTimeout(450)
 await p.click('#lifetimeButton')
 await p.waitForTimeout(300)
 await p.locator('#lifetimeMenu').screenshot({path:'tmp/wasla-menu'+i+'.png'})
 await p.keyboard.press('ArrowDown')
 await p.keyboard.press('Enter')
 assert.equal(await p.inputValue('#lifetime'),'30')
 await p.click('#usesButton')
 await p.getByRole('option',{name:'٥ مرات'}).click()
 assert.equal(await p.inputValue('#uses'),'5')
 assert(await p.isVisible('#repeatNote'))
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
 console.log('ok',device)
 await p.close()
 }
 }finally{await b.close();await desktop.close()}
})()
