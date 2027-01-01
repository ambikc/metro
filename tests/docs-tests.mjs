import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {resolve,dirname} from 'node:path'

test('project guides link to files that exist',()=>{
  const guides=['README.md','CONTRIBUTING.md','SECURITY.md','CODE_OF_CONDUCT.md',
    ...readdirSync('docs').filter(name=>name.endsWith('.md')).map(name=>'docs/'+name)]
  const missing=[]
  for(const guide of guides){
    const text=readFileSync(guide,'utf8')
    for(const [,link] of text.matchAll(/\]\(([^)\s]+)\)/g)){
      if(/^(?:[a-z]+:|#|\/\/)/i.test(link))continue
      const file=decodeURIComponent(link.split(/[?#]/)[0])
      if(!existsSync(resolve(dirname(guide),file)))missing.push({guide,link})
    }
  }
  assert.deepEqual(missing,[])
})
