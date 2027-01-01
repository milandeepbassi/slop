// How the page asks the app for things, and hears what changed.
'use strict'
const maker=(()=>{
  const token=document.querySelector('meta[name=token]').content
  const names=['state','game','create','choose','getVoice','hear','unhear','prepareVoice','ask','unask','resume','wait','stop','back','remove','publish','screens','link','linked','disconnect','signIn','getCodex','check','openLink','phone','onSlop','bring','checkUpdate','update']
  const call=async(name,args)=>{
    const {value,error}=await (await fetch('/do/'+name,{method:'POST',headers:{'x-maker':token},body:JSON.stringify(args)})).json()
    if(error)throw Object.assign(new Error(error.message),{code:error.code})
    return value
  }
  return {...Object.fromEntries(names.map(name=>[name,(...args)=>call(name,args)])),onChange:run=>{window.makerChanged=run}}
})()
