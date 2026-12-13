const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const ctx=await browser.newContext({colorScheme:'dark'})
    const p=await ctx.newPage()
    const url=process.argv[2]||'http://127.0.0.1:8870/'
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(()=>requestAnimationFrame(()=>window.initialMode=document.documentElement.style.colorScheme))
    const check=async(mode)=>{
      await p.waitForFunction(()=>window.initialMode!==undefined)
      assert.equal(await p.evaluate(()=>window.initialMode),mode)
      assert.equal(await p.getAttribute('#theme','aria-label'),mode==='dark'?'الوضع الفاتح':'الوضع الداكن')
    }
    await p.goto(url)
    await check('dark')
    await p.click('#theme')
    await p.reload()
    await check('light')
    await p.click('#theme')
    await p.emulateMedia({colorScheme:'light'})
    await p.reload()
    await check('dark')
    const other=await ctx.newPage()
    await other.goto(url)
    assert.equal(await other.evaluate(()=>document.documentElement.style.colorScheme),'dark')
    await other.click('#theme')
    await p.waitForFunction(()=>document.documentElement.style.colorScheme==='light')
    assert.deepEqual(errors,[])
    console.log('system preference, both overrides at first frame, reload and tab sync OK')
  }finally{await browser.close()}
})()
