// Build link unfurls from the same art and type used by the games.
// Run after changing covers or titles. The checked-in cards ship unchanged.
import { readFile, access } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { families } from '../mix/index.mjs'
import { existsSync } from 'node:fs'
const root = 'public'
const catalog = JSON.parse(await readFile(root+'/catalog.json', 'utf8'))
for(const f of families) for(const mode of [0,1,2]) {
  const art='/games/mix-'+f+'/cover'+mode+'.webp'
  if(existsSync(root+art)) catalog.push({id:'mix-'+f+'-'+mode,art,title:'Slop Mix',category:'Generated game',shareArt:art.replace('cover','share').replace('.webp','.jpg')})
}
for(const i of [0,1,2]) catalog.push({id:'studio-'+i,art:'/games/studio/cover'+i+'.webp',
  title:'Slop AI',category:'AI game',shareArt:'/games/studio/share'+i+'.jpg'})
const data = async (p, type) => 'data:'+type+';base64,'+(await readFile(p)).toString('base64')
const archivo = await data('node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2','font/woff2')
const inter = await data('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2','font/woff2')
const mark = await data(root+'/mark.svg','image/svg+xml')
const base = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:A;src:url("${archivo}");font-weight:100 900;font-stretch:62% 125%}
@font-face{font-family:I;src:url("${inter}");font-weight:100 900}
html,body{height:100%;width:100%;margin:0;overflow:hidden;background:#0c0d0f;color:white}
body{font:600 34px I;letter-spacing:-.035em}
main{position:relative;isolation:isolate;display:flex;flex-direction:column;height:100%;padding:64px 74px;box-sizing:border-box;justify-content:space-between}
.brand{display:flex;gap:10px;align-items:center;font:900 68px/.94 A;letter-spacing:-.073em;font-stretch:111%}
.brand span{transform:skewX(-8deg) translateY(-4px)}
.brand img{width:74px}
h1{font:850 99px/.95 A;letter-spacing:-.06em;margin:0 0 6px;overflow-wrap:anywhere;width:597px;text-wrap:balance}
em{color:#ccff38;font-style:normal}
small{color:#ccff38;font-size:24px;font-weight:750;text-transform:uppercase;letter-spacing:.04em;display:flex;align-items:center;gap:15px;margin-bottom:20px}
small b{width:35px;height:23px;background:repeating-linear-gradient(90deg,#ccff38 0 6px,transparent 6px 12px);transform:skewX(-23deg);margin-left:6px}
.tag{display:flex;align-items:center;gap:16px;font-size:29px;letter-spacing:-.04em}.tag svg{color:#ccff38}
.back{position:absolute;inset:-30%;z-index:-2;filter:blur(140px);opacity:.36;background-position:right center;background-size:55% 130%;background-repeat:no-repeat}
.fan{position:absolute;left:540px;top:0;width:660px;height:630px;z-index:-1}
.card{position:absolute;width:312px;height:506px;object-fit:cover;box-shadow:0 25px 68px #000b,0 0 0 2px #ffffff38;border-radius:40px;top:60px}
.left{left:34px;transform:rotate(-12deg) scale(.84)}
.right{left:330px;transform:rotate(17deg) scale(.86)}
.middle{left:170px;transform:rotate(4deg) scale(1.04)}
.single{left:179px;transform:rotate(9deg) scale(1.15);width:383px;height:630px;top:0}
.home h1{font-size:95px;line-height:.96;width:493px}
.home .tag{font-size:30px}
</style>
<main><div class="back"></div><div class="brand"><img src="${mark}"><span>slop</span></div>
<div class="copy"><small><b></b><span></span></small><h1></h1></div>
<div class="tag"><svg width="38" height="38" viewBox="0 0 48 48" fill="currentColor"><path d="M9 7C9 3 13 2 16 4L43 20Q48 24 43 28L16 44C13 46 9 45 9 41Z"/></svg><span></span></div>
<div class="fan"></div></main>`
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined})
try {
  const page = await browser.newPage({viewport:{width:1200, height:630}})
  await page.setContent(base)
  const art = id => data(root+catalog.find(g=>g.id===id).art,'image/webp')
  const only = process.argv.slice(2)
  let n=0
  for (const game of [null,...catalog]) {
    if (only.length && !only.includes(game?.id || 'home') && !only.includes('--missing')) continue
    const path = game ? root + game.shareArt : root + '/social.png'
    if (only.includes('--missing') && await access(path).then(()=>true,()=>false)) continue
    const images = game ? [await art(game.id)] : await Promise.all(['stack','drift','rush'].map(art))
    await page.evaluate(async ({game,images})=>{
      const find = selector=>document.querySelector(selector)
      find('main').className = game ? 'feature' : 'home'
      find('.back').style.backgroundImage = 'url("'+images.at(-1)+'")'
      const fan = find('.fan')
      fan.replaceChildren()
      for (let i=0;i<images.length;i++) {
        const img = new Image()
        img.className = 'card '+(game?'single':['left','right','middle'][i])
        img.src = images[i]
        await img.decode()
        fan.append(img)
      }
      const title = find('h1')
      title.style.fontSize = ''
      find('small').style.display=game?'flex':'none'
      find('small span').textContent=game?.category || ''
      if (game) title.textContent=game.title
      else title.innerHTML='A feed you<br>can <em>play.</em>'
      find('.tag span').textContent = game ? 'Play now' : 'Free games. One swipe away.'
      await document.fonts.ready
      for(let size=99;game && (title.clientHeight>252 || title.scrollWidth>title.clientWidth) && size>45;size-=2) title.style.fontSize = size+'px'
    },{game,images})
    await page.screenshot({path,...(game?{type:'jpeg',quality:87}:{type:'png'})})
    n++
  }
  console.log('Wrote '+n+' link cards.')
} finally { await browser.close() }
