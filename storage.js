'use strict'
// A lock protects each live tab's temporary folder from crash recovery in other tabs.
const folderPattern=/^wasla-tmp-[a-f0-9]{32}$/
async function cleanAbandoned(root){
  if(!navigator.locks)return
  for await(const [name,entry] of root.entries()){
    if(entry.kind!=='directory'||!folderPattern.test(name))continue
    await navigator.locks.request(name,{ifAvailable:true},async lock=>{
      if(lock)await root.removeEntry(name,{recursive:true}).catch(()=>{})
    })
  }
}
if(navigator.storage?.getDirectory && location.protocol!=='file:'){
  navigator.storage.getDirectory().then(cleanAbandoned).catch(()=>{})
}
function safeName(name){
  return name.replace(/[\x00-\x1F\x7F\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/g,'_')
}
class DiskSink{
  constructor(target){
    this.target=target
    this.folder='wasla-tmp-'+randomHex(16)
  }
  async prepare(bytes){
    if(this.target)return
    const {quota,usage}=await navigator.storage.estimate()
    if(quota && quota-(usage||0)<bytes)throw new DOMException('Full','QuotaExceededError')
    this.root=await navigator.storage.getDirectory()
    if(this.disposed)return
    if(navigator.locks)await new Promise((resolve,reject)=>{
      navigator.locks.request(this.folder,()=>new Promise(unlock=>{
        this.unlock=unlock
        if(this.disposed)unlock()
        resolve()
      })).catch(reject)
    })
    if(this.disposed)return
    this.directory=await this.root.getDirectoryHandle(this.folder,{create:true})
    if(this.disposed)await this.dispose()
  }
  async open(index){
    this.handle=this.target||await this.directory.getFileHandle(String(index),{create:true})
    if(this.disposed)return
    this.writer=await this.handle.createWritable()
    if(this.disposed)await this.dispose()
  }
  async commit(){
    await this.writer.close()
    this.writer=null
    if(!this.target)return this.handle.getFile()
  }
  async dispose(){
    this.disposed=true
    const writer=this.writer
    this.writer=null
    if(writer)await writer.abort().catch(()=>{})
    if(this.directory)await this.root.removeEntry(this.folder,{recursive:true}).catch(()=>{})
    this.unlock?.()
  }
}
