import test from 'node:test'
import {plan,mapRailWidth,diagramRailWidth} from '../src/lanes.ts'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {drawTrains,transferPath} from '../src/diagram-trains.ts'
import {simulate,phase,dotWeight,dwell} from '../src/engine.ts'
import {releases} from '../scripts/releases.js'
test('route strokes stay visible in overview and slim at close zoom',()=>{
  for(const unit of [.4,1,2.8,5,20]){
    let last=0
    for(const scale of [.003,.02,.08,.125,.2,.375,.6,1,2]){
      const width=mapRailWidth(unit,scale)*scale
      // Logarithmic caching may round by half a step, just under 3%.
      assert.ok(width>=1.5*.97&&width<=6*1.03)
      assert.ok(width>=last*.94)
      last=width
    }
  }
  assert.equal(mapRailWidth(1,.25)*.25,4)
  assert.equal(diagramRailWidth(.04),2)
  assert.equal(diagramRailWidth(1),8)
  assert.equal(diagramRailWidth(2.4),10)
})

test('rounded transfer paths are continuous and reversible',()=>{
for(const x of [-520,-200,-20,0,10,150,200,258,500,3000])for(const y of [-1000,-450,-100,0,200,600]){
  let prev=transferPath(0,0,x,y,0)
  for(let i=0;i<=100;i++){
    const t=i/100,r=transferPath(0,0,x,y,t),s=transferPath(x,y,0,0,1-t)
    assert.ok(Math.hypot(r[0]-s[0],r[1]-s[1])<1e-8)
    assert.ok(Math.hypot(r[0]-prev[0],r[1]-prev[1])<=Math.hypot(x,y)/100*1.42+1e-8)
    prev=r
  }
}
})
const files=Object.entries(releases).flatMap(([city,item])=>item.dates.map(date=>'public/'+(city==='taipei'?'':city+'/')+date+'.json'))
files.push(...[12,13,14].map(d=>'public/2025-08-'+d+'.json'))
const noop=()=>{}
const ctx={canvas:{width:20000,height:20000},getTransform:()=>({a:1,d:1,e:10000,f:10000}),beginPath:noop,fillRect:noop,roundRect:noop,moveTo:noop,fill:noop,stroke:noop,save:noop,restore:noop}
for(const file of files)test(file+' schematic topology and passenger conservation',{skip:!fs.existsSync(file)},()=>{
  const d=JSON.parse(fs.readFileSync(file))
  const {runs}=simulate(d),w=dotWeight(runs)
  const {lanes,groups,connections}=plan(d)
  assert.equal(new Set(lanes.map(l=>l.y)).size,d.lines.length)
  assert.ok(lanes.every(l=>l.color&&l.title&&Number.isFinite(l.y)))
  d.lines.forEach((line,l)=>{
    const xs=lanes[l].x
    assert.equal(xs.length,line.ids.length)
    const dir=Math.sign(xs[1]-xs[0])
    line.ids.forEach((id,i)=>{
      assert.ok(groups[id].some(s=>s.line===l&&s.x===xs[i]))
      if(i)assert.ok((xs[i]-xs[i-1])*dir>=150)
    })
  })
  assert.equal(connections.length,groups.flat().length-d.names.length)
  for(const [a,b] of connections){
    assert.equal(a.id,b.id)
    assert.notEqual(a.line,b.line)
  }
  for(const t of [480.13,519.41,540.99,589.2,637.34,809.04,1093.19,1176.87,1259.53]){
    let riders=0,gates=0,links=0,actualRiders=0,actualGates=0,actualLinks=0
    ctx.arc=(x,y,r,start,end)=>{
      assert.equal(start,0)
      assert.equal(end,2*Math.PI)
      assert.ok(Number.isFinite(x)&&Number.isFinite(y))
      switch(r){
        case 1.26: actualRiders+=w; break
        case .62: actualRiders++; break
        case 1.45: actualGates+=w; break
        case .76: actualGates++; break
        case 1.56: actualLinks+=w; break
        case .86: actualLinks++; break
        default: throw Error('bad radius')
      }
    }
    drawTrains(ctx,d,runs,t,w,lanes)
    for(const r of runs){
      const state=phase(r,t)
      if(state)riders+=r.load[state.i]-(state.elapsed<dwell?r.board[state.i]:0)
      for(let i=0;i<r.load.length;i++){
        const dt=t-r.start-r.step*i
        if(dt>=-1.6&&dt<dwell)gates+=r.board[i]-r.transferOn[i]
        if(dt>=0&&dt<=1.35)gates+=r.off[i]-r.transferOff[i]
      }
      for(const {next,from,to,count} of r.connections){
        const n=runs[next]
        if(r.start+r.step*from<=t&&t<n.start+n.step*to+dwell)links+=count
      }
    }
    assert.deepEqual([riders,gates,links],[actualRiders,actualGates,actualLinks],file+' '+t+' '+[riders,gates,links]+' vs '+[actualRiders,actualGates,actualLinks])
  }
})
