import test from 'node:test'
import assert from 'node:assert/strict'
import {stationLevel} from '../src/levels.ts'
import grades from '../data/tokyo-levels.json' with {type:'json'}

test('all legacy grade records are excluded from current station cards and X-Ray',()=>{
  assert.equal(Object.keys(grades).length,142)
  for(const name of [...Object.keys(grades),'constructor','__proto__','Toranomon Hills'])
    assert.equal(stationLevel('tokyo',name),undefined)
})
test('undated depth records do not appear in current views',()=>{
  for(const city of ['tokyo','paris','bay'])
    for(const name of ['Abbesses','Place des Fêtes','Ginza'])assert.equal(stationLevel(city,name),undefined)
})

import {stationDetails,stationGuides} from '../src/levels.ts'
import details from '../data/station-details.json' with {type:'json'}

test('published station records are scoped, sourced and contain no inferred depths',()=>{
  assert.equal(Object.keys(details).length,11)
  let total=0,graded=0,inventory=0
  for(const [city,records] of Object.entries(details)){
    assert.equal(stationDetails(city,'__proto__'),undefined)
    for(const [name,entry] of Object.entries(records)){
      total++
      assert.equal(stationDetails(city,name),entry)
      assert.ok(Object.keys(entry).every(k=>['grade','id','corridor','tracks','uic','platforms','guide','access'].includes(k)))
      if(entry.grade){
        graded++
        assert.ok(['E','G','U','EU'].includes(entry.grade))
      }
      if(entry.corridor)assert.deepEqual([city,entry.corridor,entry.grade],['mumbai','2B','E'])
      else if(entry.grade||entry.tracks)assert.match(entry.id,/^Q\d+$/)
      if(entry.platforms){
        assert.equal(city,'switzerland')
        assert.match(entry.uic,/^85\d{5}$/)
        for(const [kind,count] of Object.entries(entry.platforms)){
          assert.ok(['Hausperron','Aussenperron','Mittelperron','Zwischenperron'].includes(kind))
          assert.ok(Number.isInteger(count)&&count>0)
          inventory+=count
        }
      }
      const guides=stationGuides(city,entry)
      assert.ok(entry.grade||entry.tracks||entry.platforms||guides.length)
      for(const {url} of guides)assert.match(url,/^https:\/\/(www.bart.gov|www.metromadrid.es|web.metro.taipei|plans.trafimage.ch|chennaimetrorail.org)\//)
    }
  }
  assert.deepEqual([total,graded,inventory],[1705,931,1362])
})
test('merged stations, corridor evidence and platform tracks remain distinct',()=>{
  assert.equal(stationLevel('taipei','Y16 · 板橋'),undefined)
  assert.equal(stationLevel('utara','Alor Setar'),undefined)
  assert.equal(stationDetails('utara','Alor Setar').tracks,2)
  assert.equal(stationDetails('mumbai','Mankhurd').id,undefined)
  assert.equal(stationDetails('delhi','Kashmere Gate').grade,'EU')
  assert.equal(stationGuides('madrid',stationDetails('madrid','Acacias / Embajadores')).length,2)
})
