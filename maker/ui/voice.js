// Speaking instead of typing. The sound goes to the app bit by bit, which turns
// it into text on this computer while the person speaks, and nowhere else.
'use strict'
const LONGEST=300
let recordings=0
// Starts to listen. `level` hears how loud it is, from 0 to 1, `heard` the words so far, and `lost` why it ended by itself.
async function listen({level,heard,lost}) {
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Slop Maker can’t reach a microphone here.')
  maker.prepareVoice().catch(()=>{})
  let stream
  try {stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})} catch(error) {
    throw Error(error.name==='NotFoundError' ? 'No microphone was found. Connect one and try again.' : 'Slop Maker may not use your microphone. Allow it in your computer’s privacy settings.')
  }
  const sound=new AudioContext(),from=sound.createMediaStreamSource(stream),tap=sound.createScriptProcessor(4096,1,1),began=Date.now(),id=began+'-'+ ++recordings,rate=sound.sampleRate
  let parts=[],open=true,fault=null
  tap.onaudioprocess=({inputBuffer})=>{
    const part=new Float32Array(inputBuffer.getChannelData(0))
    parts.push(part)
    let sum=0
    for(const value of part)sum+=value*value
    level(Math.min(1,Math.sqrt(sum/part.length)*7))
  }
  from.connect(tap)
  tap.connect(sound.destination)
  await sound.resume()
  const send=async last=>{
    const now=parts
    parts=[]
    return maker.hear(id,rate,await packed(now),last)
  }
  // One bit at a time. What is said meanwhile goes with the next.
  const sending=(async()=>{
    while(open) {
      if(parts.length>=3) {
        const text=await send(false)
        if(open)heard(text)
      } else await new Promise(done=>setTimeout(done,50))
    }
  })().catch(error=>{
    fault=error
    if(open)lost()
  })
  const close=()=>{
    open=false
    tap.onaudioprocess=null
    for(const track of stream.getTracks())track.stop()
    return sound.close()
  }
  return {seconds:()=>(Date.now()-began)/1000,async discard() {
    await close()
    await sending
    await maker.unhear(id)
  },async text() {
    await close()
    await sending
    if(fault)throw fault
    return send(true)
  }}
}
// As 16-bit samples, in base64.
function packed(parts) {
  const out=new DataView(new ArrayBuffer(parts.reduce((sum,part)=>sum+part.length,0)*2))
  let at=0
  for(const part of parts)for(const value of part) {out.setInt16(at,Math.max(-1,Math.min(1,value))*32767,true);at+=2}
  return base64(new Blob([out]))
}
const base64=blob=>new Promise((done,failed)=>{
  const reader=new FileReader()
  reader.onload=()=>done(reader.result.slice(reader.result.indexOf(',')+1))
  reader.onerror=()=>failed(Error('That file can’t be read.'))
  reader.readAsDataURL(blob)
})
