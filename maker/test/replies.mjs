import {tarot3d} from '../../quality/fixtures/crafted.mjs'

// The first version uses a helper that does not exist, as a model might.
const broken='S.sparkle();'
export const plan={title:'Velvet Tarot',pitch:'A quiet fortune in a candle-lit tent.',first:'Three cards to draw and read.',
  steps:[{name:'A darker sky',goal:'Make the sky darker.'},{name:'A broken step',goal:'This one always fails.'},{name:'Warmer cards',goal:'Give the cards a warmer face.'}]}
const {code,...details}=tarot3d
const change=(edits,said='It is a little different now.')=>({...details,cover:[],edits,code:'',said})
export function replyTo(text,schema) {
  if(text.includes('over the limit'))throw Error('usageLimitExceeded')
  if(schema.properties.steps)return plan
  if(!schema.properties.edits)return {...tarot3d,code:code.replace('deck = S.shuffle(DECK);',broken+' deck = S.shuffle(DECK);'),said:'Draw three cards and read them.'}
  if(text.includes('was rejected before anyone') && text.includes(broken))return change([{find:broken+' ',replace:''}])
  if(text.includes('This one always fails') || text.includes('nowhere(')) return change([{find:'function start() {',replace:'function start() { nowhere();'}])
  if(text.includes('darker'))return change([{find:"S.sky('#0e0826'",replace:"S.sky('#07041a'"}])
  if(text.includes('warmer'))return change([{find:"fill: '#f8ecd2'",replace:"fill: '#ffe2b0'"}])
  if(text.includes('gold table'))return change([{find:"'#5c2f8f', { y: -0.27",replace:"'#c79232', { y: -0.27"}],'The table is gold now.')
  return change([{find:'const SPOTS',replace:'\nconst SPOTS'}])
}
