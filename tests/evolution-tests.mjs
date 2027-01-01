import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {openingStages,historyCity} from '../src/evolution.ts'
import {networkOnly} from '../src/india.ts'

const file='public/bay/2026-03-02.json'
for(const [city,expected] of Object.entries({
  bengaluru:{2011:6,2014:16,2015:25,2016:30,2017:40,2021:51,2023:65,2024:68,2025:83,2026:88},
  hyderabad:{2017:24,2018:40,2019:49,2020:56},
  bay:{1972:12,1973:32,1974:33,1976:34,1995:35,1996:37,1997:39,2003:43,2011:44,2014:45,2017:46,2018:48,2020:50}
})){
  test(city+' expanding year-end station sets and valid edges',{skip:city==='bay'&&!existsSync(file)},()=>{
    const day=city==='bay'?JSON.parse(readFileSync(file)):networkOnly(city)
    const {snapshots,points}=openingStages(day,city)
    const edge=(a,b)=>day.lines.some(l=>l.ids.includes(a)&&l.ids.includes(b)&&Math.abs(l.ids.indexOf(a)-l.ids.indexOf(b))===1)
    assert.deepEqual(snapshots.map(s=>s.year),Object.keys(expected).map(Number))
    let previous=[]
    for(const {year,segments,open} of snapshots){
      assert.equal(open.size,expected[year])
      assert.ok(previous.every(id=>open.has(id)))
      previous=[...open]
      for(const s of segments){
        assert.ok(s.color&&s.year<=year&&s.ids.length>1)
        s.ids.forEach((id,j)=>{
          assert.ok(points[id].every(Number.isFinite))
          if(!j)return
          const from=s.ids[j-1]
          if(!edge(from,id)){
            const pair=[day.codes?.[from],day.codes?.[id]].join('-')
            assert.ok(city==='bay'&&((year<1976&&pair==='WOAK-MONT')||(year<2011&&pair==='CAST-DUBL')))
          }
        })
      }
    }
    assert.equal(previous.length,day.names.length)
  })
}
test('no unverified history or mismatched BART network',()=>{
  assert.equal(historyCity('taipei'),false)
  assert.throws(()=>openingStages(networkOnly('bengaluru'),'taipei'))
  assert.throws(()=>openingStages({...networkOnly('hyderabad'),codes:[]},'bay'))
})
