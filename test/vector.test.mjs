import test from 'node:test'
import assert from 'node:assert/strict'
import {VectorPath,vectorContext} from '../server/gen/vector.mjs'

test('studio artwork can reuse an outlined shape and a local gradient across poses',()=>{
  const c=vectorContext(720,1080)
  const head=new VectorPath('M-10 0 Q0 -20 10 0 Q0 20 -10 0Z')
  const sky=c.createLinearGradient(0,-10,0,10)
  sky.addColorStop(1,'#ff825000')
  sky.addColorStop(0,'#fff')
  c.fillStyle=sky
  c.save()
  c.translate(120,160)
  c.rotate(Math.PI/2)
  c.scale(-2,3)
  c.globalAlpha=.5
  c.fill(head)
  c.lineCap='round'
  c.lineJoin='round'
  c.lineWidth=3
  c.strokeStyle='#abc'
  c.stroke(head)
  c.restore()
  c.fill(head)
  const svg=c.svg()
  assert.equal(svg,c.svg())
  assert.match(svg,/viewBox="0 0 720 1080"/)
  assert.match(svg,/matrix\(0 -2 -3 0 120 160\)/)
  assert.match(svg,/stop-color="#ffffff".*offset="1" stop-color="#ff8250" stop-opacity="0"/)
  assert.match(svg,/fill-opacity="0.5".*stroke="#aabbcc" stroke-opacity="0.5" stroke-width="3"/)
  assert.match(svg,/stroke-linejoin="round" stroke-linecap="round"/)
  assert.equal(svg.match(/<linearGradient /g).length,1)
  assert.equal(svg.match(/<path /g).length,2)
  assert.equal(svg.match(/fill="url\(#g0\)"/g).length,2)
  assert.equal(c.globalAlpha,1)
  assert.equal(c.lineWidth,1)
})

test('studio scenery includes glows, full ellipses, arcs and open strokes',()=>{
  const c=vectorContext(120,180)
  const glow=c.createRadialGradient(0,0,0,0,0,60)
  glow.addColorStop(0,'#ffc432cc')
  glow.addColorStop(1,'#ffc43200')
  c.fillStyle=glow
  c.fillRect(60,60,-60,-60)
  c.fillStyle='#f00'
  c.beginPath()
  c.ellipse(23,49,5,12,0,0,2*Math.PI)
  c.fill()
  c.beginPath()
  c.ellipse(3,4,5,6,Math.PI/2,0,2*Math.PI)
  c.fill()
  c.beginPath()
  c.arc(1,10,6,Math.PI,2*Math.PI)
  c.stroke()
  c.beginPath()
  c.arc(10,20,4,0,2*Math.PI)
  c.fill()
  c.beginPath()
  c.roundRect(1,5,15,8,10)
  c.fill()
  c.beginPath()
  c.moveTo(1,2)
  c.lineTo(8,9)
  c.stroke()
  const svg=c.svg()
  assert.match(svg,/<radialGradient .*gradientUnits="userSpaceOnUse"/)
  assert.match(svg,/stop-opacity="0.8"/)
  assert.match(svg,/<rect x="0" y="0" width="60" height="60"/)
  assert.match(svg,/<ellipse cx="23" cy="49" rx="5" ry="12"/)
  assert.match(svg,/M3 9A5 6 90 0 1 3 -1A5 6 90 0 1 3 9Z/)
  assert.match(svg,/M-5 10A6 6 0 0 1 7 10/)
  assert.match(svg,/<circle cx="10" cy="20" r="4"/)
  assert.match(svg,/<rect x="1" y="5" width="15" height="8" rx="4"/)
  assert.match(svg,/M1 2L8 9" fill="none"/)
})

test('the artwork renderer only accepts finite geometry, hex colors and local paint handles',()=>{
  const c=vectorContext(480,720)
  assert.throws(()=>vectorContext(-20,3))
  assert.throws(()=>new VectorPath('M5 5" onload="bad'))
  assert.throws(()=>new VectorPath('<image/>'))
  assert.throws(()=>c.fill({d:'M3 2'}))
  assert.throws(()=>c.lineTo(1,NaN))
  assert.throws(()=>c.createLinearGradient(0,Infinity,0,100))
  const grad=c.createLinearGradient(0,0,0,100)
  assert.throws(()=>grad.addColorStop(.5,'url(#other)'))
  assert.throws(()=>grad.addColorStop(-1,'#abc'))
  c.fillStyle='url(#external)'
  assert.throws(()=>c.fillRect(0,0,30,50))
  c.lineCap='foreign'
  assert.throws(()=>c.stroke(new VectorPath('M0 1H25')))
  assert.doesNotMatch(c.svg(),/external|other|foreign|onload/)
})
