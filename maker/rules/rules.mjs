// What the app asks of Slop's own rules (server/gen). It runs inside the Rust
// app, so a game is checked here exactly as it is on the site.
import {craftGame,craftInstructions,maxMadeCode,newGame,sourceCode} from '../../server/gen/craft.mjs'
import {applyEdits,editSchema} from '../../server/gen/edits.mjs'

const reasons={syntax:'The code is not valid JavaScript','no game':'The code never returns the game object','undefined name':'This name does not exist',
  'reserved name':'A name starts with $slop',import:'Imports are not available','unknown helper':'This helper does not exist','unknown 3D name':'This name is not in the THREE build',
  'two players':'A game for two players needs this and does not have it',length:'The code must be shorter than '+maxMadeCode+' characters. It has this many'}
const describe=error=>(reasons[error.fault] ?? error.message)+(error.detail ? ': '+String(error.detail).slice(0,300) : '')

// A reply on top of the current source. Nothing here is trusted until craftGame has checked it.
function applied(source,reply) {
  const {edits=[],code='',cover,...details}=reply
  if(!edits.length && !code.trim())throw Error('The reply changed nothing')
  return {...source,...details,view:edits.length ? source.view : reply.view ?? source.view,
    cover:cover?.length ? cover : source.cover,code:edits.length ? applyEdits(source.code,edits) : code}
}
const calls={
  facts:()=>({most:maxMadeCode,change:{schema:editSchema,instructions:craftInstructions}}),
  first:({idea})=>{const {schema,instructions}=newGame(idea);return {schema,instructions}},
  // What Slop stores holds a few additions that keep loops from running forever.
  open({recipe}) {
    try {
      const source={...recipe,code:sourceCode(recipe.code)}
      return {source,recipe:craftGame(source,maxMadeCode)}
    } catch {return {}}
  },
  // Gives the new source, and either the recipe to play or what is wrong with it.
  check({source,reply}) {
    try {
      source=source ? applied(source,reply) : reply
      const recipe=craftGame(source,maxMadeCode),{code,cover,...shown}=recipe
      return {source:{...source,...shown},recipe}
    } catch(error) {return {source:source ?? reply,problem:describe(error)}}
  }
}
globalThis.answer=(name,input)=>JSON.stringify(calls[name](JSON.parse(input)))
