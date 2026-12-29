'use strict'
const canvas = document.querySelector('canvas')
let g = canvas.getContext('2d', { alpha: false })
const { PI, sin, cos, abs, min, max, round, ceil, floor, hypot, exp, atan2, sqrt } = Math
const TAU = 2 * PI, W = 390, mid = W / 2
const clamp = (v, l = 0, h = 1) => max(l, min(h, v))
const lerp = (a, b, t) => a + t * (b - a)
const mod = (v, m) => ((v % m) + m) % m
const ease = t => t * t * (3 - 2 * t)
const random = seed => () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
const choose = (r, items) => items[floor(r() * items.length)]
let H = 785, dpr = 1, safe = 62, foot = 680, bg, grain, atlas, recipe, state, time = 0

function ink(fill, stroke, width = 1) {
  if (fill) { g.fillStyle = fill; g.fill() }
  if (stroke && width > 0) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke() }
}
function rect(x, y, w, h, fill) {
  g.fillStyle = fill
  g.fillRect(x, y, w, h)
}
function box(x, y, w, h, r, fill, stroke, width) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  ink(fill, stroke, width)
}
function ellipse(x, y, rx, ry, fill, stroke, width, rotation = 0) {
  g.beginPath()
  g.ellipse(x, y, max(.001, rx), max(.001, ry), rotation, 0, TAU)
  ink(fill, stroke, width)
}
function dot(x, y, r, fill, stroke, width) {
  ellipse(x, y, r, r, fill, stroke, width)
}
function points(arr) {
  g.beginPath()
  g.moveTo(arr[0], arr[1])
  for (let i = 2; i < arr.length; i += 2) g.lineTo(arr[i], arr[i + 1])
}
function poly(arr, fill, stroke, width) {
  points(arr)
  g.closePath()
  ink(fill, stroke, width)
}
function line(arr, color, width = 1) {
  points(arr)
  ink(null, color, width)
}
function path(d, fill, stroke, width = 1) {
  const p = new Path2D(d)
  if (fill) { g.fillStyle = fill; g.fill(p) }
  if (stroke && width > 0) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(p) }
}
function linear(x1, y1, x2, y2, ...stops) {
  const gr = g.createLinearGradient(x1, y1, x2, y2)
  for (let i = 0; i < stops.length; i++) gr.addColorStop(i / (stops.length - 1), stops[i])
  return gr
}
function vert(y1, y2, ...stops) { return linear(0, y1, 0, y2, ...stops) }
function radial(x, y, r, ...stops) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r)
  for (let i = 0; i < stops.length; i++) gr.addColorStop(i / (stops.length - 1), stops[i])
  return gr
}
function glow(x, y, radius, color) {
  rect(x - radius, y - radius, radius * 2, radius * 2, radial(x, y, radius, color, color.slice(0, 7) + '00'))
}
function star(x, y, r, color, theta = 0, aspect = 1) {
  at(x, y, theta, r, aspect * r)
  path('M0 -1 Q.05 -.09 .85 0 Q.05 .09 0 1 Q-.05 .09 -.85 0 Q-.05 -.09 0 -1', color)
  end()
}
function at(x, y, angle = 0, sx = 1, sy = sx) {
  g.save()
  g.translate(x, y)
  if (angle) g.rotate(angle)
  g.scale(sx, sy)
}
function fade(alpha) { g.save(); g.globalAlpha *= clamp(alpha) }
function end() { g.restore() }
function bake(w, h, render, scale = dpr) {
  const sheet = document.createElement('canvas')
  sheet.width = max(1, round(w * scale))
  sheet.height = max(1, round(h * scale))
  const main = g
  g = sheet.getContext('2d')
  g.setTransform(sheet.width / w, 0, 0, sheet.height / h, 0, 0)
  g.lineCap = g.lineJoin = 'round'
  render()
  g = main
  return sheet
}
function stamp(sheet, w, h, x, y, angle = 0, sx = 1, sy = sx) {
  at(x, y, angle, sx, sy)
  g.drawImage(sheet, -w / 2, -h / 2, w, h)
  end()
}
function paper() {
  const r = random(24471)
  const sheet = bake(144, 144, () => {
    const pix = g.createImageData(144, 144)
    for (let i = 0; i < pix.data.length; i += 4) {
      const white = r() > .5 ? 255 : 0
      pix.data[i] = pix.data[i+1] = pix.data[i+2] = white
      pix.data[i+3] = floor(r() * 18)
    }
    g.putImageData(pix, 0, 0)
  }, 1)
  return g.createPattern(sheet, 'repeat')
}
function vignette(strength) {
  at(mid, H / 2, 0, 1, H / W)
  const sh = g.createRadialGradient(0, 0, 90, 0, 0, 265)
  sh.addColorStop(0, '#00001900')
  sh.addColorStop(1, strength)
  rect(-mid, -mid, W, W, sh)
  end()
}
function drawGrain(alpha) {
  fade(alpha)
  rect(0, 0, W, H, grain)
  end()
}
