const {Miniflare}=require('miniflare')
const {createServer}=require('node:http')
const {readFile}=require('node:fs/promises')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const mf=new Miniflare({host:'127.0.0.1',port:8871,workers:[{name:'signal',modules:true,scriptPath:path.join(__dirname,'worker.mjs'),
  compatibilityDate:'2026-07-01',
  durableObjects:{ROOMS:{className:'Room',useSQLite:true}},
  bindings:{TEST_ORIGIN:'http://127.0.0.1:8870'}}]})
const types={svg:'image/svg+xml',webmanifest:'application/manifest+json',html:'text/html',css:'text/css',js:'text/javascript',png:'image/png',ttf:'font/ttf'}
mf.ready.then(()=>createServer(async(req,res)=>{
  const file=req.url.split('?')[0].slice(1)||'index.html'
  if(!/^(index\.html|manifest\.webmanifest|style\.css|app\.js|features\.js|rooms\.js|language\.js|sw\.js|nearby\.js|storage\.js|p2p\.js|assets\/[\w.-]+)$/.test(file)){
    res.writeHead(404).end();return
  }
  try{
    const data=await readFile(path.join(root,file))
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()]||'text/plain'}).end(data)
  }catch{res.writeHead(404).end()}
}).listen(8870,'127.0.0.1',()=>console.log('http://127.0.0.1:8870')))


