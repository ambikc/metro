import test from 'node:test'
import assert from 'node:assert/strict'
import {lensHours} from '../src/lens.ts'
import {indiaModel} from '../src/india-model.ts'

test('lens bins reverse station calls at exact hours, includes transfers and omits the 21:00 boundary',()=>{
  const day={names:['A','B','C','D'],lines:[{ids:[0,1,2]}]}
  const run={start:479,step:1,line:0,dir:-1,board:[4,7,0],off:[0,2,9]}
  const {hours,high,peak,maximum}=lensHours(day,[run,{...run,start:539},{...run,start:1259,dir:1}])
  assert.equal(hours.length,13)
  assert.deepEqual([...hours[0].board],[0,7,4,0])
  assert.deepEqual([...hours[0].exit],[9,2,0,0])
  assert.deepEqual([...hours[1].activity],[9,9,0,0])
  assert.deepEqual([...hours[12].activity],[4,0,0,0])
  assert.deepEqual(high,[9,9,4,0])
  assert.deepEqual(peak,[0,0,0,0])
  assert.equal(maximum,9)
  assert.equal(lensHours(day,[]).maximum,0)
})

for(const [city,date] of [['bengaluru','model-2026-12'],['hyderabad','model-2026-12']]){
  test(city+' lens counts match every modeled call without inflating peak volume',()=>{
    const {day,runs}=indiaModel(city,date)
    const {hours,high,peak}=lensHours(day,runs)
    const expected=hours.map(()=>day.names.map(()=>[0,0]))
    for(const r of runs){
      const ids=day.lines[r.line].ids.slice()
      if(r.dir<0)ids.reverse()
      ids.forEach((id,i)=>{
        const hour=Math.floor((r.start+r.step*i)/60)-8
        if(!expected[hour])return
        expected[hour][id][0]+=r.board[i]
        expected[hour][id][1]+=r.off[i]
      })
    }
    hours.forEach((row,h)=>expected[h].forEach(([a,b],id)=>{
      assert.equal(row.board[id],a)
      assert.equal(row.exit[id],b)
      assert.equal(row.activity[id],a+b)
      assert.ok(a+b<=high[id])
      assert.equal(high[id],hours[peak[id]].activity[id])
    }))
  })
}
