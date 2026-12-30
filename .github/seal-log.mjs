// The hosting build is private and this repository's logs are public. Seal the
// end of a failed build's log so only the maintainer's helper can read it.
import {createCipheriv,publicEncrypt,randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'

const key={key:Buffer.from('MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAw0OCuVQSoAhKEGMeqlKqA0Ne4bMMgJ6MyYUwE9T1uDKG5al3azpbQqb/Gf6lYa2K/oDuKxci5DarUfL3UwwWm2MaAX2KGcKAEXqcdoaS/y+h8wiZbj0dlwMIOeldszz0T3xCbrx9QgfMuQGxYuBtjFNFeT+McEEjoNqMBWvGeoZD3rNmKKbWlUEmqIGmpvhfnWz1HGbfRjLS0e1pFRIODnAPjxev6h/AeLGyCcppP/5gO9tuXPR3SKBqbLICj5WwTVYbAPmD+zm45hC/wMde0M7iFwfUxsc1QCLGYjib0rSakJ2SdQDWogwi7m+GjY3js1diRjB6A1Ih6vxH6H2Y/aYrKaVFOclYL+NEuu3E7gr4/C28d/vjIKVLqT+pb29CKG9hlCz61xozzw8B3j46wZysN6dgdn/yY48zapnd9GKHUckrx6FIdCW7gPruS7jD/P2XbS2HgJ9Ymk11ChU7hFQMf+IvAhlMTgE5/29V9TYJdBAZTRbypPsZsQosqgtvAgMBAAE=','base64'),format:'der',type:'spki',oaepHash:'sha256'}
let text=readFileSync(process.argv[2],'utf8')
// Settings the build was given never leave the runner, even sealed.
for(const name of ['DATA_REFERENCE'])if(process.env[name])text=text.replaceAll(process.env[name],'[hidden]')
const secret=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',secret,iv)
const body=Buffer.concat([cipher.update(gzipSync(text.slice(-12_000))),cipher.final()])
console.log('SEALED '+[publicEncrypt(key,secret),iv,cipher.getAuthTag(),body].map(part=>part.toString('base64')).join('.'))
