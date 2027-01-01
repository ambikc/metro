import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

for(const [file,route] of [['index.html','/'],['film.html','/film']]){
  test(file+' has accessible, correctly sized link previews',()=>{
    const html=readFileSync(new URL('../'+file,import.meta.url),'utf8')
    const values=key=>Array.from(html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)">/g))
      .filter(m=>m[1]===key).map(m=>m[2])
    const base='https://metro.ambarish.io'
    assert.deepEqual(values('og:url'),[base+route])
    assert.deepEqual(values('twitter:card'),['summary_large_image'])
    assert.deepEqual(values('twitter:description'),values('og:description'))
    for(const [prefix,heights] of [['og',[630,1200]],['twitter',[600]]]){
      const images=values(prefix+':image')
      const alt=values(prefix+':image:alt')
      assert.equal(images.length,heights.length)
      images.forEach((src,i)=>{
        assert.ok(src.startsWith(base+'/share/'))
        assert.ok(alt[i]?.length)
        const data=readFileSync(new URL('../'+src.slice(base.length+1),import.meta.url))
        assert.equal(data.toString('ascii',1,4),'PNG')
        assert.equal(data.readUInt32BE(16),1200)
        assert.equal(data.readUInt32BE(20),heights[i])
        if(prefix==='og'){
          assert.equal(values('og:image:width')[i],'1200')
          assert.equal(values('og:image:height')[i],String(heights[i]))
        }
      })
    }
  })
}
