import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {films} from './networks.js'

for(const city of Object.keys(films)){
  execFileSync(process.execPath,['--experimental-strip-types','film/build.mjs','--city',city,'--preview'])
  const png=name=>readFileSync('exports/'+city+'-rush-hour/'+name+'.png')
  for(const [format,offset,height] of [['portrait',0,1920],['x',100,1350]]){
    const frame=n=>png('preview-'+(n+offset))
    assert(frame(0).equals(frame(24)),city+' loop must close')
    assert(!frame(0).equals(frame(3)),city+' opening must move')
    for(let second=18;second<24;second++){
      assert(!frame(second).equals(frame(second+1)),city+' return zoom stalled at '+second)
    }
    const a=png('cover-'+format+'-a'),b=png('cover-'+format+'-b')
    assert(!a.equals(b),city+' covers must differ')
    for(const cover of [a,b]){
      assert.equal(cover.readUInt32BE(16),1080)
      assert.equal(cover.readUInt32BE(20),height)
    }
  }
  console.log(city,'passed')
}
