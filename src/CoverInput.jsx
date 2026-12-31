import React, { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { ErrorNote, Spinner } from './ui.jsx'

// Pictures are redrawn here, so metadata and the original file stay on device.
async function openPicture(file, kind, use) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error('Choose an image under 10 MB.')
  // A browser may give a valid photo a generic MIME type or no type at all.
  const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer())
  const starts = (...prefix) => prefix.every((v,i) => bytes[i] === v)
  const mime = starts(255,216,255) ? 'image/jpeg'
    : starts(137,80,78,71,13,10,26,10) ? 'image/png'
    : starts(82,73,70,70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP' ? 'image/webp' : ''
  if (!mime) throw new Error('Choose a JPEG, PNG or WebP '+kind+'.')
  const source = new Image()
  const temporary = URL.createObjectURL(file.slice(0,file.size,mime))
  source.src = temporary
  try {
    await source.decode().catch(() => { throw new Error('This image couldn’t be read. Try a different '+kind+'.') })
    const w = source.naturalWidth, h = source.naturalHeight
    if (w*h>30000000) throw new Error('This '+kind+' is too large. Use a smaller version.')
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d',{alpha:false})
    return use({w,h,encode(width,height,quality,...crop) {
      canvas.width = width
      canvas.height = height
      ctx.imageSmoothingQuality = 'high'
      ctx.fillStyle = '#15151c'
      ctx.fillRect(0,0,width,height)
      ctx.drawImage(source,...crop,0,0,width,height)
      const jpeg = canvas.toDataURL('image/jpeg',quality)
      return jpeg.startsWith('data:image/jpeg;base64,') ? jpeg : null
    }})
  } finally { URL.revokeObjectURL(temporary) }
}

const prepareScreenshot = file => openPicture(file,'screenshot',({w,h,encode}) => {
  if (w < 180 || h < 240 || h <= w) throw new Error('Use a portrait screenshot at least 180 × 240 pixels.')
  const width = Math.min(w,h*9/16)
  const height = width*16/9
  for (const size of [630,540,405,315]) {
    const jpeg = encode(size,Math.round(size*16/9),.83,(w-width)/2,(h-height)/2,width,height)
    if (jpeg && jpeg.length < 300*1024*4/3) return jpeg
  }
  throw new Error('Try a less detailed screenshot.')
})

// The live site reads at most 16 KB per request, idea included. Colours, light
// and shapes survive at this size, and a small picture costs the AI very little.
const maxStyle = 13600
const prepareStyle = file => openPicture(file,'picture',({w,h,encode}) => {
  if (Math.min(w,h) < 64 || Math.max(w,h) > 6*Math.min(w,h)) throw new Error('Use a larger picture that isn’t a thin strip.')
  for (const size of [512,448,384,320,256,192]) {
    const scale = Math.min(1,size/Math.max(w,h))
    for (const quality of [.8,.6,.35]) {
      const jpeg = encode(Math.max(16,Math.round(w*scale)),Math.max(16,Math.round(h*scale)),quality,0,0,w,h)
      if (jpeg && jpeg.length <= maxStyle) return jpeg
    }
  }
  throw new Error('Try a less detailed picture.')
})

export default function CoverInput(props) {
  return <PictureInput {...props} prepare={prepareScreenshot} name="cover" add="Add a portrait cover" alt="Game cover" full="Cropped portrait screenshot"/>
}
export function StyleInput(props) {
  return <PictureInput {...props} prepare={prepareStyle} name="style picture" add="Add a picture for the art style" alt="Art style picture" full="Art style picture, larger"/>
}

function PictureInput({value,change,onBusy,prepare,name,add,alt,full}) {
  const [error,setError] = useState('')
  const [working,setWorking] = useState(false)
  const [preview, setPreview] = useState(false)
  const input = useRef()
  const current = useRef(0)
  useEffect(() => () => {current.current++},[])
  async function choose(e) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setWorking(true)
    onBusy(true)
    const id = ++current.current
    setError('')
    try {
      const jpeg = await prepare(file)
      if (current.current === id) change(jpeg)
    } catch (issue) {
      if (current.current === id) setError(issue.message)
    } finally {
      if (current.current === id) {setWorking(false);onBusy(false)}
    }
  }
  return <div className="attach-cover">
    <input type="file" hidden ref={input} onChange={choose} aria-label={'Upload '+name} accept="image/png,image/webp,image/jpeg"/>
    <div>
      {value && <button type="button" className="thumb-preview" aria-label={'Preview '+name} aria-expanded={preview} onClick={() => setPreview(v=>!v)}><img src={value} alt={alt}/></button>}
      <button type="button" className="text-link" onClick={() => input.current.click()} disabled={working}>
        {working ? <Spinner/> : !value && <ImagePlus size={18}/>}
        {value ? 'Change '+name : add}{!value && <span>Optional</span>}
      </button>
      {value && <button className="small-icon" type="button" aria-label={'Remove '+name} onClick={() => {change(null);setPreview(false);setError('')}}><Trash2 size={16}/></button>}
    </div>
    {value && preview && <img src={value} className="review-cover" alt={full}/>}
    <ErrorNote message={error}/>
  </div>
}
