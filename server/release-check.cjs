// Run from the repo root with Node 22+. Only published static assets are read.
const {readFile,readdir}=require('node:fs/promises')
const path=require('node:path')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const base='https://waslaa-app.pages.dev/'
const root=path.resolve(__dirname,'..')
const digest=b=>createHash('sha256').update(b).digest('base64')
;(async()=>{
 const html=await readFile(path.join(root,'index.html'),'utf8')
 const files=['index.html','sw.js',...Array.from(html.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css|webmanifest))"/g),m=>m[1]),...(await readdir(path.join(root,'assets'))).map(x=>'assets/'+x)]
 const queue=[...new Set(files)]
 const issues=[]
 async function verify(){
  while(queue.length){
   const name=queue.shift()
   try{
    const resp=await fetch(base+(name==='index.html'?'':name),{signal:AbortSignal.timeout(30000)})
    assert.equal(resp.status,200)
    assert.equal(digest(Buffer.from(await resp.arrayBuffer())),digest(await readFile(path.join(root,name))))
    if(name==='index.html'){
     assert.equal(resp.headers.get('referrer-policy'),'no-referrer')
     assert.equal(resp.headers.get('x-frame-options'),'DENY')
     const policy=resp.headers.get('content-security-policy')
     for(const [,code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))assert(policy.includes('sha256-'+digest(code)))
     console.log('robots',resp.headers.get('x-robots-tag'))
    }
   }catch(e){issues.push([name,e.message])}
  }
 }
 await Promise.all(Array.from({length:3},verify))
 if(issues.length){console.error(issues);process.exitCode=1}
 else console.log('Live files match:',new Set(files).size)
})()
