import React, { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { ErrorNote, Spinner } from './ui.jsx'

// Process local screenshots only. Metadata and the original file stay on device.
async function prepareScreenshot(file) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error('Choose an image under 10 MB.')
  // A browser may give a valid photo a generic MIME type or no type at all.
  const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer())
  const starts = (...prefix) => prefix.every((v,i) => bytes[i] === v)
  const mime = starts(255,216,255) ? 'image/jpeg'
    : starts(137,80,78,71,13,10,26,10) ? 'image/png'
    : starts(82,73,70,70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP' ? 'image/webp' : ''
  if (!mime) throw new Error('Choose a JPEG, PNG or WebP screenshot.')
  const source = new Image()
  const temporary = URL.createObjectURL(file.slice(0,file.size,mime))
  source.src = temporary
  try {
    await source.decode().catch(() => { throw new Error('This image couldn’t be read. Try a different screenshot.') })
    const w = source.naturalWidth, h = source.naturalHeight
    if (w < 180 || h < 240 || h <= w) throw new Error('Use a portrait screenshot at least 180 × 240 pixels.')
    if (w*h>30000000) throw new Error('This screenshot is too large. Use a smaller version.')
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d',{alpha:false})
    const width = Math.min(w,h*9/16)
    const height = width*16/9
    for (const size of [630,540,405,315]) {
      canvas.width = size
      canvas.height = Math.round(size * 16/9)
      ctx.imageSmoothingQuality = 'high'
      ctx.fillStyle = '#15151c'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(source,(w-width)/2,(h-height)/2,width,height,0,0,canvas.width,canvas.height)
      const jpeg = canvas.toDataURL('image/jpeg',.83)
      if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length < 300*1024*4/3) return jpeg
    }
    throw new Error('Try a less detailed screenshot.')
  } finally { URL.revokeObjectURL(temporary) }
}

export default function CoverInput({value,change,onBusy}) {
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
      const jpeg = await prepareScreenshot(file)
      if (current.current === id) change(jpeg)
    } catch (issue) {
      if (current.current === id) setError(issue.message)
    } finally {
      if (current.current === id) {setWorking(false);onBusy(false)}
    }
  }
  return <div className="attach-cover">
    <input type="file" hidden ref={input} onChange={choose} aria-label="Upload cover" accept="image/png,image/webp,image/jpeg"/>
    <div>
      {value && <button type="button" className="thumb-preview" aria-label="Preview cover" aria-expanded={preview} onClick={() => setPreview(v=>!v)}><img src={value} alt="Game cover"/></button>}
      <button type="button" className="text-link" onClick={() => input.current.click()} disabled={working}>
        {working ? <Spinner/> : !value && <ImagePlus size={18}/>}
        {value ? 'Change cover' : 'Add a portrait cover'}{!value && <span>Optional</span>}
      </button>
      {value && <button className="small-icon" type="button" aria-label="Remove cover" onClick={() => {change(null);setPreview(false);setError('')}}><Trash2 size={16}/></button>}
    </div>
    {value && preview && <img src={value} className="review-cover" alt="Cropped portrait screenshot"/>}
    <ErrorNote message={error}/>
  </div>
}
