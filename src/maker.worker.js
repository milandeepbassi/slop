import {buildRecipe} from '../mix/build.mjs'
self.onmessage = ({data:id}) => {
  try { self.postMessage({id,recipe:buildRecipe(id)}) }
  catch { self.postMessage({id,failed:true}) }
}
