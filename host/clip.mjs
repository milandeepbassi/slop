// A strip of 12 pictures, four across, shown one after the other. It runs no script.
const frames=Array.from({length:12},(_,n)=>`${(n/12*100).toFixed(3)}%{background-position:${(n%4)*100/3}% ${Math.floor(n/4)*50}%}`).join('')
export const clipPage=strip=>`<!doctype html><html lang="en"><meta charset="utf-8"><title>Clip</title><style>
html,body{margin:0;height:100%;background:#000;overflow:hidden}
div{height:100%;background:url(${strip}) 0 0/400% 300%;animation:play 3s step-end infinite}
@keyframes play{${frames}}
@media (prefers-reduced-motion:reduce){div{animation:none}}
</style><div></div></html>`
