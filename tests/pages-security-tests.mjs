import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {protections} from '../src/pages-security.js'
import {onRequestGet} from '../functions/index.js'
test('static and function responses deny embedding and restrict scripts', async()=>{
  const rules=readFileSync('_headers','utf8').trim().split('\n')
  const page=await onRequestGet({request:{url:'https://metro.ambarish.io/?city=bay'},next:()=>new Response('map')})
  for(const [name,value] of Object.entries(protections)){
    assert.ok(rules.includes('  '+name+': '+value))
    assert.equal(page.headers.get(name),value)
  }
  assert.equal(page.headers.get('x-frame-options'),'DENY')
  const csp=page.headers.get('content-security-policy').split('; ')
  for(const rule of ["frame-ancestors 'none'","default-src 'none'","script-src 'self'","object-src 'none'","base-uri 'none'"])assert.ok(csp.includes(rule))
})
