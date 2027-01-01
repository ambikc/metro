import {dwell,ease,phase,type Day,type Run} from './engine.ts'

type Station={x:number,y:number}

// Count modeled exchanges near 09:00, giving extra weight to trains already
// at a platform. This is a camera preference only, never a demand adjustment.
export function openingActivity(day:Day,runs:Run[]){
  const activity=day.names.map(()=>0)
  const present=day.names.map(()=>0)
  for(const run of runs){
    const ids=day.lines[run.line].ids
    const underway=(phase(run,540)?.opacity??0)>.5
    for(let i=0;i<ids.length;i++){
      const dt=run.start+i*run.step-540
      if(dt< -1||dt>3)continue
      const id=ids[run.dir===1?i:ids.length-1-i]
      const count=run.board[i]+run.off[i]
      activity[id]+=count
      if(underway&&dt>=-.6&&dt<=.45)present[id]+=count
    }
  }
  return {activity,present}
}

// Each threshold is the largest scale that keeps a stop inside a rectangle.
// Fit three unique stops in the clear area and keep other platforms off screen.
export function neighborhood(stations:Station[],traffic:ReturnType<typeof openingActivity>,w:number,h:number,platforms:Station[][]=stations.map(p=>[p])){
  const {activity,present}=traffic
  const rank=(i:number)=>activity[i]+2*present[i]
  const candidates=stations.map((_,i)=>i).sort((a,b)=>
    Number(!!present[b])-Number(!!present[a])||rank(b)-rank(a))
  const top=Math.min(h*.31,w<700?256:204)
  const bottom=h-Math.min(h*.26,w<700?200:216)
  const left=Math.min(40,w*.1),right=w-left
  const limit=(d:number,lo:number,hi:number)=>d===0?Infinity:(d<0?lo:hi)/d
  const offsets=[.5,.35,.65,.2,.8,.1,.9]
  let best=Infinity,result={...stations[candidates[0]],scale:.2,focus:candidates[0],factor:2}
  for(const id of candidates.slice(0,16)){
    const focus=stations[id]
    let exact=false
    for(const fx of offsets)for(const fy of offsets){
      const x=left+(right-left)*fx,y=top+(bottom-top)*fy
      const threshold=(p:Station)=>Math.min(
        limit(p.x-focus.x,left-x,right-x),limit(p.y-focus.y,top-y,bottom-y))
      // Find the two neighbors without sorting the whole city at each anchor.
      let a=-1,b=-1,first=0,second=0
      for(let i=0;i<stations.length;i++){
        if(i===id)continue
        const max=threshold(stations[i])
        if(max>first){second=first;b=a;first=max;a=i}
        else if(max>second){second=max;b=i}
      }
      if(!Number.isFinite(second)||!second)continue
      const scale=second*.985
      let extra=0,obscured=false
      for(let i=0;i<stations.length;i++){
        if(i===id||i===a||i===b)continue
        for(const mark of platforms[i]){
          const u=x+(mark.x-focus.x)*scale,v=y+(mark.y-focus.y)*scale
          if(u>=0&&u<=w&&v>=0&&v<=h)obscured=true
          if(u>=-12&&u<=w+12&&v>=-12&&v<=h+12){extra++;break}
        }
      }
      const cost=extra*10+Number(obscured)*100+Math.hypot(fx-.5,fy-.5)
      if(cost>=best)continue
      best=cost
      exact=extra===0
      const closest=Math.max(...[a,b].map(i=>{
        const p=stations[i]
        return Math.min(w*.52/Math.abs(p.x-focus.x),h*.56/Math.abs(p.y-focus.y))
      }))
      result={x:focus.x+(w/2-x)/scale,y:focus.y+(h*.46-y)/scale,scale,focus:id,
        factor:Math.min(6,Math.max(1.8,closest/scale))}
    }
    if(exact)break
  }
  return result
}

// Re-evaluate the crowd when a new zoom starts. Lock that station for the
// whole move, even when the clock is scrubbed or a different train arrives.
export function stationTour(day:Day,runs:Run[],stations:Station[]){
  const lines=stations.map(()=>new Set<number>())
  day.lines.forEach(({ids},line)=>ids.forEach(id=>lines[id].add(line)))
  const remaining=new Set<number>()
  const refill=()=>stations.forEach((_,id)=>remaining.add(id))
  let previous=-1,from=-1,target=-1
  function choose(start:number,end:number){
    const crowds=new Float64Array(stations.length)
    for(const run of runs){
      const ids=day.lines[run.line].ids
      const first=Math.max(0,Math.ceil((start-dwell-run.start)/run.step))
      for(let i=first;i<ids.length&&run.start+i*run.step<=end;i++){
        const id=ids[run.dir===1?i:ids.length-1-i]
        crowds[id]+=run.board[i]+run.off[i]
      }
    }
    if(!remaining.size)refill()
    const last=stations[target]
    let best=-1,next=target
    for(const id of remaining){
      if(id===target&&stations.length>1)continue
      const p=stations[id]
      const distance=Math.hypot(p.x-last.x,p.y-last.y)
      const different=[...lines[id]].every(line=>!lines[target].has(line))
      // Prefer a different corridor and avoid showing the same neighborhood
      // twice when nearby stations have comparable activity.
      const score=(1+crowds[id])*(different?1.3:1)*(.5+.5*Math.min(1,distance/3000))
      if(score>best){best=score;next=id}
    }
    remaining.delete(next)
    return next
  }
  return (seconds:number,time:number,focus:number)=>{
    const first=7.5,outward=5,wide=.25,inward=5,hold=6
    const duration=outward+wide+inward+hold
    const elapsed=seconds-(first-outward)
    const leg=Math.max(0,Math.floor(elapsed/duration))
    const t=leg===0?seconds:elapsed%duration
    const out=leg===0?first:outward
    const arrival=out+wide+inward
    if(leg!==previous){
      if(previous<0||leg<previous){
        refill()
        remaining.delete(focus)
        target=focus
      }
      // Pick both endpoints before moving. Predict crowds at arrival.
      from=target
      const start=time+(arrival-t)*dwell/2
      target=choose(start,start+hold*dwell/2)
      previous=leg
    }
    const outbound=t<out+wide
    const zoom=1-ease(t/out)+ease((t-out-wide)/inward)
    // Concentrate travel around the widest view to avoid racing past stops.
    const travel=ease(ease(t/arrival))
    return {id:outbound?from:target,from,to:target,travel,firstLeg:leg===0,
      opening:leg===0&&outbound,zoom,pullingBack:t<out}
  }
}
