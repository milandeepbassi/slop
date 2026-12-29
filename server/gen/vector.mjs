// The studio's drawing helpers use a small subset of Canvas 2D. Keep the
// renderer independent of browser globals so the same artwork runs in Node
// and in the production worker. Only local geometry and hex colors can be
// serialized. IDs and references live inside one image.
const paths = new WeakMap()
const gradients = new WeakMap()
const tau = 2 * Math.PI
const identity = [1,0,0,1,0,0]

function number(value) {
  if (!Number.isFinite(value) || Math.abs(value)>1e8) throw TypeError('Invalid vector coordinate')
  return Math.round(value*10000)/10000
}

function alpha(value) {
  if (value<0 || value>1) throw RangeError('Invalid opacity')
  return number(value)
}

function color(value) {
  if (typeof value!=='string' || !/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value))
    throw TypeError('Invalid vector color')
  const hex=value.length<=5 ? value.slice(1).replace(/./g,'$&$&') : value.slice(1)
  return ['#'+hex.slice(0,6),hex.length===8 ? parseInt(hex.slice(6),16)/255 : 1]
}

export class VectorPath {
  constructor(d) {
    if (typeof d!=='string' || d.length>16384 || !/^[Mm][MmLlHhVvCcSsQqTtAaZzEe0-9., +\-\t\r\n]+$/.test(d))
      throw TypeError('Invalid vector path')
    paths.set(this,'<path d="'+d+'"')
  }
}

function gradient(type,coordinates) {
  const stops=[]
  const paint={
    addColorStop(at,value) { stops.push([alpha(at),...color(value)]) }
  }
  gradients.set(paint,()=>{
    const body=stops.sort((a,b)=>a[0]-b[0]).map(([at,hex,a])=>
      '<stop offset="'+at+'" stop-color="'+hex+'"'+(a===1?'':' stop-opacity="'+number(a)+'"')+'/>'
    ).join('')
    return '<'+type+' gradientUnits="userSpaceOnUse" '+coordinates+'>'+body+'</'+type+'>'
  })
  return paint
}

export function vectorContext(width,height) {
  width=number(width)
  height=number(height)
  if (width<=0 || height<=0) throw RangeError('Invalid vector dimensions')
  const defs=new Map(), groups=[], stack=[]
  let matrix=identity, group=identity, path='', primitive='', pending

  // Combining a fill with its immediate outline avoids duplicating long
  // paths. Give them independent opacity, exactly as separate canvas calls.
  function flush() {
    if (pending) groups.push(pending.shape+pending.fill+pending.stroke+'/>')
    pending=null
  }

  function ink(attr,value) {
    let opacity=alpha(g.globalAlpha), paint
    if (gradients.has(value)) {
      const body=gradients.get(value)()
      if (!defs.has(body)) defs.set(body,'g'+defs.size)
      paint='url(#'+defs.get(body)+')'
    } else {
      const [hex,a]=color(value)
      paint=hex
      opacity*=a
    }
    return ' '+attr+'="'+paint+'"'+(opacity===1?'':' '+attr+'-opacity="'+number(opacity)+'"')
  }

  function emit(shape,outline) {
    if (!shape) return
    if (group!==matrix) {
      flush()
      if (group!==identity) groups.push('</g>')
      group=matrix
      if (group!==identity) groups.push('<g transform="matrix('+group.map(number).join(' ')+')">')
    }
    if (!outline || pending?.shape!==shape || pending.stroke) {
      flush()
      pending={shape,fill:' fill="none"',stroke:''}
    }
    if (!outline) {
      pending.fill=ink('fill',g.fillStyle)
    } else {
      if (!['miter','round','bevel'].includes(g.lineJoin) || !['butt','round','square'].includes(g.lineCap))
        throw TypeError('Invalid vector stroke')
      pending.stroke=ink('stroke',g.strokeStyle)+' stroke-width="'+number(g.lineWidth)+'"'+
        ' stroke-linejoin="'+g.lineJoin+'" stroke-linecap="'+g.lineCap+'"'
    }
  }

  function shape(p) {
    if (p===undefined) return primitive || (path && '<path d="'+path+'"')
    if (!paths.has(p)) throw TypeError('Invalid vector path')
    return paths.get(p)
  }

  function rect(x,y,w,h,r=0) {
    if (w<0) {x+=w;w=-w}
    if (h<0) {y+=h;h=-h}
    const radius=Math.min(w/2,h/2,r)
    return '<rect x="'+number(x)+'" y="'+number(y)+'" width="'+number(w)+'" height="'+number(h)+'"'+
      (radius?' rx="'+number(radius)+'"':'')
  }

  function ellipse(x,y,rx,ry,rotation,start,end,reverse=false) {
    if (rx<0 || ry<0) throw RangeError('Invalid vector radius')
    if (!rx || !ry || end===start) return
    const sweep=(end-start)*(reverse?-1:1)
    const full=sweep>=tau
    if (full && !rotation && !path) {
      const centre=' cx="'+number(x)+'" cy="'+number(y)+'"'
      primitive=rx===ry ? '<circle'+centre+' r="'+number(rx)+'"' :
        '<ellipse'+centre+' rx="'+number(rx)+'" ry="'+number(ry)+'"'
      return
    }
    const cos=Math.cos(rotation),sin=Math.sin(rotation)
    const point=a=>{
      const u=rx*Math.cos(a),v=ry*Math.sin(a)
      return number(x+u*cos-v*sin)+' '+number(y+u*sin+v*cos)
    }
    const begin=point(start)
    const arc='A'+number(rx)+' '+number(ry)+' '+number(rotation*360/tau)+' '
    const flag=reverse?' 0 ':' 1 '
    path+=(path?'L':'M')+begin
    if (full) path+=arc+'0'+flag+point(start+Math.PI)+arc+'0'+flag+begin+'Z'
    else path+=arc+Number(((sweep%tau)+tau)%tau>Math.PI)+flag+point(end)
  }

  const g={
    fillStyle:'#000', strokeStyle:'#000', globalAlpha:1,
    lineWidth:1, lineCap:'butt', lineJoin:'miter',
    save() {
      const {fillStyle,strokeStyle,lineWidth,lineCap,lineJoin,globalAlpha}=g
      stack.push([matrix,{fillStyle,strokeStyle,lineWidth,lineCap,lineJoin,globalAlpha}])
    },
    restore() {
      if (!stack.length) return
      const [transform,style]=stack.pop()
      matrix=transform
      Object.assign(g,style)
    },
    translate(x,y) {
      const [a,b,c,d,e,f]=matrix
      matrix=[a,b,c,d,e+a*x+c*y,f+b*x+d*y]
    },
    scale(x,y) {
      const [a,b,c,d,e,f]=matrix
      matrix=[a*x,b*x,c*y,d*y,e,f]
    },
    rotate(radians) {
      const [a,b,c,d,e,f]=matrix, u=Math.cos(radians),v=Math.sin(radians)
      matrix=[a*u+c*v,b*u+d*v,c*u-a*v,d*u-b*v,e,f]
    },
    createLinearGradient(x1,y1,x2,y2) {
      return gradient('linearGradient','x1="'+number(x1)+'" y1="'+number(y1)+'" x2="'+number(x2)+'" y2="'+number(y2)+'"')
    },
    createRadialGradient(x1,y1,r1,x2,y2,r2) {
      return gradient('radialGradient','fx="'+number(x1)+'" fy="'+number(y1)+'" fr="'+number(r1)+'" '+
        'cx="'+number(x2)+'" cy="'+number(y2)+'" r="'+number(r2)+'"')
    },
    beginPath() {path='';primitive=''},
    moveTo(x,y) {path+='M'+number(x)+' '+number(y)},
    lineTo(x,y) {path+=(path?'L':'M')+number(x)+' '+number(y)},
    closePath() {if(path)path+='Z'},
    roundRect(x,y,w,h,r) {primitive=rect(x,y,w,h,r)},
    arc(x,y,r,a,b,reverse) {ellipse(x,y,r,r,0,a,b,reverse)},
    ellipse,
    fillRect(x,y,w,h) {emit(rect(x,y,w,h),false)},
    fill(p) {emit(shape(p),false)},
    stroke(p) {emit(shape(p),true)},
    svg() {
      flush()
      const definitions=Array.from(defs,([body,id])=>body.replace(' ',' id="'+id+'" ')).join('')
      return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+
        '" viewBox="0 0 '+width+' '+height+'">'+(definitions?'<defs>'+definitions+'</defs>':'')+
        groups.join('')+(group===identity?'':'</g>')+'</svg>'
    }
  }
  return g
}
