// Speaking instead of typing. The sound goes to the app, which turns it into
// text on this computer, and nowhere else.
'use strict'
const RATE=16_000,LONGEST=300
// Starts to listen. `level` hears how loud it is, from 0 to 1.
async function listen(level) {
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Slop Maker can’t reach a microphone here.')
  let stream
  try {stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})} catch(error) {
    throw Error(error.name==='NotFoundError' ? 'No microphone was found. Connect one and try again.' : 'Slop Maker may not use your microphone. Allow it in your computer’s privacy settings.')
  }
  const sound=new AudioContext(),from=sound.createMediaStreamSource(stream),tap=sound.createScriptProcessor(4096,1,1),parts=[],began=Date.now()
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
  const close=()=>{
    tap.onaudioprocess=null
    for(const track of stream.getTracks())track.stop()
    return sound.close()
  }
  return {seconds:()=>(Date.now()-began)/1000,discard:close,async text() {
    const rate=sound.sampleRate,length=parts.reduce((sum,part)=>sum+part.length,0)
    await close()
    if(!length)throw Error('No speech was heard. Check your microphone and try again.')
    return maker.hear(await packed(parts,length,rate))
  }}
}
// As 16-bit samples, 16,000 a second, in base64.
async function packed(parts,length,rate) {
  const made=new OfflineAudioContext(1,Math.max(1,Math.ceil(length*RATE/rate)),RATE),whole=made.createBuffer(1,length,rate),from=made.createBufferSource()
  let at=0
  for(const part of parts) {whole.copyToChannel(part,0,at);at+=part.length}
  from.buffer=whole
  from.connect(made.destination)
  from.start()
  const samples=(await made.startRendering()).getChannelData(0),out=new DataView(new ArrayBuffer(samples.length*2))
  samples.forEach((value,n)=>out.setInt16(n*2,Math.max(-1,Math.min(1,value))*32767,true))
  return base64(new Blob([out]))
}
const base64=blob=>new Promise((done,failed)=>{
  const reader=new FileReader()
  reader.onload=()=>done(reader.result.slice(reader.result.indexOf(',')+1))
  reader.onerror=()=>failed(Error('That file can’t be read.'))
  reader.readAsDataURL(blob)
})
