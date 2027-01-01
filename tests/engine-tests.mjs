import test from 'node:test'
import assert from 'node:assert/strict'
import { createReadStream, readFileSync, existsSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { simulate, phase, dwell, dotWeight, splitDots, stationStats } from '../src/engine.ts'
import { track } from '../src/tracks.ts'

// Synthetic three-station fixture for unit tests only.
const fixture = {names:['A','B','C'],lines:[
  {key:'green',ids:[0,1]},{key:'purple',ids:[1,2]}
],trips:[[10,0,2,17],[10,2,0,7],[10,1,1,2],[0,2,0,4]]}

function balance(model){
  let board=0,off=0
  for(const r of model.runs){
    let current=0
    r.load.forEach((n,i)=>{
      assert.ok(current>=r.off[i])
      current+=r.board[i]-r.off[i]
      assert.equal(n,current)
      board+=r.board[i];off+=r.off[i]
    })
    assert.equal(current,0)
  }
  assert.equal(board,off)
  assert.equal(board-model.transfers+model.local+model.unplaced,model.total)
  assert.equal(model.hours.reduce((a,b)=>a+b),model.total)
}

test('both directions transfer without creating journeys',()=>{
  const model=simulate(fixture)
  assert.deepEqual(model,simulate(fixture))
  assert.deepEqual([model.total,model.local,model.transfers,model.unplaced],[30,2,24,4])
  balance(model)
})

test('reject missing routes and invalid counts',()=>{
  assert.throws(()=>simulate({...fixture,lines:fixture.lines.slice(1)}),/Unconnected/)
  assert.throws(()=>simulate({...fixture,trips:[[9,0,1,-1]]}),/Invalid/)
})

test('arrival, dwell, eased motion and retirement',()=>{
  const r=simulate(fixture).runs[0]
  assert.equal(phase(r,r.start-.1),undefined)
  assert.equal(phase(r,r.start+dwell/2).travel,0)
  assert.ok(Math.abs(phase(r,r.start+(r.step+dwell)/2).travel-.5)<1e-8)
  assert.equal(phase(r,r.start+r.step).i,1)
  assert.equal(phase(r,r.start+r.step+dwell+.1),undefined)
})

test('arc length preserves stop endpoints',()=>{
  const t=track({path:[[77.57,12.97],[77.57,12.96],[77.58,12.96]],indices:[0,1,2]})
  assert.ok(Math.abs(t.pose(t.stops[1]).y-1112)<1e-6)
  assert.ok(Math.abs(t.pose(t.stops[2]).x-1084.8)<1e-6)
})

test('dot units change only when peak occupancy exceeds 108 full groups',()=>{
  assert.equal(dotWeight([]),25)
  for(const [peak,unit] of [[0,25],[2699,25],[2700,25],[2701,30],[3240,30],[3241,35]]){
    assert.equal(dotWeight([{load:[0,peak,0]},{load:[0,17,0]}]),unit)
  }
})

test('full dots and single passengers preserve the exact remainder',()=>{
  for(const unit of [25,30,35,55]){
    for(const groups of [0,1,2,107,108]){
      for(const singles of [0,1,unit-1]){
        assert.deepEqual(splitDots(groups*unit+singles,unit),{groups,singles})
      }
    }
  }
})

test('transfers count once as both an alighting and a new boarding',()=>{
  assert.deepEqual(stationStats(fixture,simulate(fixture).runs),[
    {board:17,off:7},{board:24,off:24},{board:7,off:17}
  ])
})

function auditRuns(day,model){
  const unit=dotWeight(model.runs)
  if(day.mirrored)assert.equal(unit,40)
  assert.ok(unit>=25&&unit%5===0)
  const expected=day.names.map(()=>({board:0,off:0}))
  for(const run of model.runs){
    const ids=day.lines[run.line].ids
    assert.equal(run.load.length,ids.length)
    ids.forEach((id,index)=>{
      const i=run.dir===1?index:ids.length-1-index
      expected[id].board+=run.board[i]
      expected[id].off+=run.off[i]
      for(const n of [run.load[i],run.board[i],run.off[i]]){
        const {groups,singles}=splitDots(n,unit)
        assert.ok(Number.isSafeInteger(groups)&&groups>=0)
        assert.ok(Number.isSafeInteger(singles)&&singles>=0&&singles<unit)
        assert.equal(groups*unit+singles,n)
      }
      assert.ok(run.load[i]<=108*unit)
    })
  }
  const stats=stationStats(day,model.runs)
  assert.deepEqual(stats,expected)
  for(const field of ['board','off']){
    assert.equal(stats.reduce((sum,s)=>sum+s[field],0),
      model.total-model.local-model.unplaced+model.transfers)
  }
}

function checkGeometry(day,size){
  assert.equal(day.names.length,size)
  for(const line of day.lines){
    const t=track(line)
    assert.equal(t.stops.length,line.ids.length)
    t.stops.forEach((s,i)=>{
      if(i)assert.ok(t.stops[i-1]<s)
      const p=t.pose(s)
      assert.ok([p.x,p.y,p.r].every(Number.isFinite))
    })
  }
}

test('day historical replay',{skip:!existsSync('public/day.json')},()=>{
  const day=JSON.parse(readFileSync('public/day.json'))
  checkGeometry(day,83)
  const model=simulate(day)
  assert.deepEqual([model.total,model.local,model.unplaced,model.transfers],[776725,2613,1377,218517])
  balance(model)
})

// Preserve the small difference between the system report and the OD matrix.
const taipei=[
  {date:'2022-03-01',official:1896846,gap:372,cells:175380,expected:[1896474,12123,16816,1862628]},
  {date:'2022-03-02',official:1900871,gap:576,cells:175911,expected:[1900295,11986,16462,1872242]},
  {date:'2022-03-03',official:1920435,gap:603,cells:176970,expected:[1919832,12920,17474,1888586]},
]
const coverage=[0,1,...Array.from({length:19},(_,i)=>i+5)]
const routes={brown:['BR',1,24],red:['R',2,27],jade:['G',1,19],orange:['O',1,21],blue:['BL',1,23],
  circular:['Y',7,14]}
const branches={redShuttle:['R22','R22A'],jadeShuttle:['G03','G03A'],orangeBranch:['O12','O50','O51','O52','O53','O54']}
const fileFor=date=>'public/'+date+'.json'
// An empty checkout can run the synthetic tests. A partial import must fail.
const available=taipei.some(({date})=>existsSync(fileFor(date)))
let network
for(const {date,official,gap,cells,expected} of taipei){
  test('Taipei '+date+' station identity, coverage and journey conservation',{skip:!available},()=>{
    const day=JSON.parse(readFileSync(fileFor(date)))
    assert.equal(day.date,date)
    assert.equal(day.official,official)
    assert.equal(day.official-day.mirrored,gap)
    assert.equal(day.mirrored,expected[0])
    assert.deepEqual(day.hours,coverage)
    checkGeometry(day,119)

    const {names,codes,lines}=day
    network??={names,codes,lines}
    assert.deepEqual({names,codes,lines},network)
    assert.equal(new Set(names).size,119)
    assert.equal(codes.length,119)
    assert.deepEqual(lines.map(line=>line.key).sort(),Object.keys({...routes,...branches}).sort())
    const byStation=names.map(()=>[])
    for(const {key,ids} of lines){
      if(branches[key]){
        assert.equal(ids.length,branches[key].length)
        assert.equal(new Set(ids).size,ids.length)
        ids.forEach((id,i)=>{
          const code=branches[key][i]
          if(!i)assert.ok(byStation[id].includes(code))
          else byStation[id].push(code)
        })
        continue
      }
      const [prefix,first,length]=routes[key]
      assert.equal(ids.length,length)
      assert.equal(new Set(ids).size,length)
      ids.forEach((id,i)=>byStation[id].push(prefix+String(first+i).padStart(2,'0')))
    }
    assert.equal(new Set(byStation.flat()).size,135)
    assert.equal(names[codes.indexOf('Y16')],'Y板橋')
    assert.equal(names[codes.indexOf('BL07')],'板橋')
    for(const interchange of ['G04/Y07','O02/Y11','O17/Y18'])assert.ok(codes.includes(interchange))
    assert.ok(byStation.every(group=>group.length>0))
    assert.deepEqual(codes,byStation.map(group=>group.join('/')))
    assert.equal(names[codes.indexOf('R10/BL12')],'台北車站')

    const seen=new Set()
    const selectedOrigins=names.map(()=>0)
    const selectedExits=names.map(()=>Array(24).fill(0))
    const hourly=Array(24).fill(0)
    let local=0
    assert.equal(day.trips.length,cells)
    for(const [hour,a,b,count] of day.trips){
      assert.ok(coverage.includes(hour))
      assert.ok(Number.isSafeInteger(count)&&count>0)
      assert.ok(Number.isInteger(a)&&Number.isInteger(b)&&names[a]&&names[b])
      selectedOrigins[a]+=count
      selectedExits[b][hour]+=count
      seen.add((hour*names.length+a)*names.length+b)
      hourly[hour]+=count
      if(a===b)local+=count
    }
    assert.equal(seen.size,cells)
    assert.equal(day.origins.length,names.length)
    assert.equal(day.exits.length,names.length)
    assert.equal(day.hourlyExits.length,names.length)
    names.forEach((_,i)=>{
      assert.ok(selectedOrigins[i]>0&&selectedOrigins[i]===day.origins[i])
      assert.ok(Number.isSafeInteger(day.origins[i]))
      assert.ok(selectedExits[i].some(n=>n>0))
      const row=day.hourlyExits[i]
      assert.equal(row.length,24)
      row.forEach((n,h)=>{
        if(!coverage.includes(h))assert.equal(n,null)
        else assert.ok(Number.isSafeInteger(n)&&n===selectedExits[i][h])
      })
      assert.equal(row.reduce((sum,n)=>sum+(n??0),0),day.exits[i])
    })
    for(const counts of [day.origins,day.exits]){
      const sum=counts.reduce((a,b)=>a+b,0)
      assert.equal(sum,day.mirrored)
    }
    assert.deepEqual(hourly.flatMap((n,h)=>n?[h]:[]),coverage)
    const model=simulate(day)
    assert.deepEqual(model.hours,hourly)
    assert.equal(model.local,local)
    assert.deepEqual([model.total,model.local,model.unplaced,model.transfers],expected)
    balance(model)
    auditRuns(day,model)
  })
}

// The adapter's pinned extract uses unquoted fields. Independently sum every
// counterparty and fail on any missing station mapping.
const extract='private/taipei/od'
test('station activity agrees with all 119 counterparties in the cached extract',
  {skip:!available||!existsSync(extract)},async()=>{
    const days=new Map(taipei.map(({date})=>{
      const day=JSON.parse(readFileSync(fileFor(date)))
      const ids=new Map(day.names.map((name,i)=>[name,i]))
      ids.set('大橋頭站',ids.get('大橋頭'))
      ids.set('BL板橋',ids.get('板橋'))
      const origins=day.names.map(()=>0)
      const exits=day.names.map(()=>0)
      const hourly=day.names.map(()=>Array.from({length:24},(_,h)=>coverage.includes(h)?0:null))
      return [date,{day,ids,origins,exits,hourly,rows:0,total:0}]
    }))
    const input=createInterface({input:createReadStream(extract),crlfDelay:Infinity})
    for await(const line of input){
      const [date,h,a,b,count]=line.split(',')
      if(date==='日期')continue
      const d=days.get(date)
      const i=d.ids.get(a),j=d.ids.get(b),n=Number(count)
      d.rows++
      d.total+=n
      assert.ok(i!==undefined&&j!==undefined)
      d.origins[i]+=n
      d.exits[j]+=n
      d.hourly[j][Number(h)]+=n
    }
    for(const {day,origins,exits,hourly,rows,total} of days.values()){
      assert.equal(rows,119**2*coverage.length)
      assert.equal(total,day.mirrored)
      assert.deepEqual(day.origins,origins)
      assert.deepEqual(day.exits,exits)
      assert.deepEqual(day.hourlyExits,hourly)
    }
  })

for (const [date,total,entryTotal,assigned] of [
  ['2025-08-12',776725,778020,772735],['2025-08-13',798392,800230,794422],['2025-08-14',840435,843684,835715],
  ['2026-03-03',212256,null,207702],['2026-03-04',209527,null,204997],['2026-03-05',215054,null,210125]
]){
  test(date+' station counts, hours and modeled journeys',{skip:!existsSync(fileFor(date))},()=>{
    const day=JSON.parse(readFileSync(fileFor(date)))
    assert.equal(day.date,date)
    checkGeometry(day,entryTotal?83:50)
    const sum=arr=>arr.reduce((s,n)=>s+(n??0),0)
    assert.equal(sum(day.origins),total)
    assert.equal(sum(day.exits),total)
    if(entryTotal){
      assert.equal(sum(day.entries),entryTotal)
      assert.deepEqual(day.hourlyEntries.map(sum),day.entries)
    }
    assert.deepEqual(day.hourlyExits.map(sum),day.exits)
    const model=simulate(day)
    assert.equal(model.total,total)
    assert.equal(total-model.local-model.unplaced,assigned)
    assert.equal(dotWeight(model.runs),25)
    balance(model)
    auditRuns(day,model)
  })
}
