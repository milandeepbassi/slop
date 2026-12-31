const {contextBridge,ipcRenderer}=require('electron')
const names=['state','game','create','ask','resume','stop','back','remove','publish','connect','disconnect','signIn','getCodex','checkCodex','openLink']
contextBridge.exposeInMainWorld('maker',{
  ...Object.fromEntries(names.map(name=>[name,async(...args)=>{
    const {value,error}=await ipcRenderer.invoke('maker:'+name,...args)
    if(error)throw Object.assign(new Error(error.message),{code:error.code})
    return value
  }])),
  onChange:run=>{ipcRenderer.on('maker:change',(event,change)=>run(change))}
})
