// The hosting build is private and this repository's logs are public. Seal the
// end of a failed build's log so only the maintainer's helper can read it.
import {createCipheriv,publicEncrypt,randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'

const key={key:Buffer.from('MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAnNe/nmrgr1df1l2EkDH+SJnLDNnKDoYeET1sschKlVznEFACWjGLBXeh7vAtaMjsf1S3IfD7PRCT4lcHXWRh8ZIW7zAx38ZuV5JoZdSo1gWh7KHOtTSopYR+4RaTAEiBbqVw47x/Tqa8h8zZtDqeITHB8EDQNEyVZP5XIKrPi2HD+g36btQeObDERO0jULqzDSgonMF4ygnhkpIg/jWqH0AbvN1NJhw6KDNtIUX52kIVXJnYEgsit8wzthZ7wC2y6b2oBAyG/2/kpl/e3AbBlvhe5NzbuyJg+DGiu8W3IGr9DxvO9fLCPe5bMo0+4NQYzoFpKo+euBG2vKM3vY8nfqEgvEg99LEUbUfltBhe9baByfsbcrU88ntEvbKj/KEam/pRoYqdLY4ySNZxd4AMGduc8ifL5oxuuFE/TeAw0EIOaH3WK/TEqaFlZxOBG9T1vjSVtv17fgqzVGf+TAva0bIbe4lapgoeFvDwfNi9GumShFzk9ReuG894R7tHoGJjAgMBAAE=','base64'),format:'der',type:'spki',oaepHash:'sha256'}
let text=readFileSync(process.argv[2],'utf8')
// Settings the build was given never leave the runner, even sealed.
for(const name of ['DATA_REFERENCE'])if(process.env[name])text=text.replaceAll(process.env[name],'[hidden]')
const secret=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',secret,iv)
const body=Buffer.concat([cipher.update(gzipSync(text.slice(-12_000))),cipher.final()])
console.log('SEALED '+[publicEncrypt(key,secret),iv,cipher.getAuthTag(),body].map(part=>part.toString('base64')).join('.'))
