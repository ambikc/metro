import {ease,type Point} from './engine.ts'
import type {Leg} from './travel.ts'

// Preserve timetable minutes, including after midnight. Long waits and
// journeys compress separately so even short hops remain legible.
export function nightTimeline(legs:Leg[]){
  if(!legs.length)throw Error('A last train needs at least one leg')
  const stages:{step:number,begin:number,finish:number,from:number,to:number,waiting:boolean,change:boolean}[]=[]
  let duration=0
  function add(step:number,from:number,to:number,length:number,waiting:boolean,change=false){
    stages.push({step,begin:duration,finish:duration+length,from,to,waiting,change})
    duration+=length
  }
  for(const [step,leg] of legs.entries()){
    const prev=legs[step-1]
    if(prev&&leg.start>prev.end){
      const change=prev.train!==leg.train
      add(step,prev.end,leg.start,change?2.4:Math.min(1,.25*(leg.start-prev.end)),true,change)
    }
    add(step,leg.start,leg.end,Math.min(4,.72+.16*(leg.end-leg.start)),false)
  }
  function sample(second:number){
    const s=stages.find(s=>second<s.finish)??stages.at(-1)!
    const t=Math.max(0,Math.min(1,(second-s.begin)/(s.finish-s.begin)))
    return {time:s.from+t*(s.to-s.from),step:s.step,waiting:s.waiting,change:s.change,
      progress:s.waiting?0:ease(t),arrived:second>=duration}
  }
  return {duration,sample}
}

type Position=ReturnType<ReturnType<typeof nightTimeline>['sample']>

// Distances are measured in screen pixels on the same curves as the map.
// Cars follow the tangent individually and never cross the train's endpoints.
export function nightTrain(legs:Leg[],state:Position,ctx:CanvasRenderingContext2D,path:(a:number,b:number)=>Point[]){
  const {step,progress,change}=state
  const train=legs[step].train
  let start=step,end=step
  while(start>0&&legs[start-1].train===train)start--
  while(end+1<legs.length&&legs[end+1].train===train)end++
  const points:Point[]=[],distance:number[]=[]
  let length=0,from=0,to=0
  for(let i=start;i<=end;i++){
    const prev=length
    for(const p of path(legs[i].from,legs[i].to)){
      const q=points.at(-1)
      if(q){
        const d=Math.hypot(q[0]-p[0],q[1]-p[1])
        if(!d)continue
        length+=d
      }
      points.push(p);distance.push(length)
    }
    if(i===step){from=prev;to=length}
  }
  if(!length)return
  ctx.save()
  const pitch=Math.min(15,length/3)
  const stop=(s:number)=>Math.max(1.5*pitch,Math.min(length-1.5*pitch,s))
  const center=stop(from)+(stop(to)-stop(from))*progress
  if(change){
    const [x,y]=points[0]
    ctx.fillStyle='#ffad36';ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.fill()
  }else{
    let i=1
    for(let car=-1;car<=1;car++){
      const s=center+car*pitch
      while(i<distance.length-1&&distance[i]<s)i++
      const [x,y]=points[i-1],[u,v]=points[i]
      const part=(s-distance[i-1])/(distance[i]-distance[i-1])
      ctx.save()
      ctx.translate(x+part*(u-x),y+part*(v-y))
      ctx.rotate(Math.atan2(v-y,u-x))
      ctx.scale(pitch/15,pitch/15)
      ctx.shadowColor='#ffc451';ctx.shadowBlur=car===1?12:4
      ctx.fillStyle='#ffc451';ctx.lineWidth=1.4;ctx.strokeStyle='#301c11'
      ctx.beginPath();ctx.roundRect(-7,-5,14,10,3);ctx.fill();ctx.stroke()
      ctx.shadowBlur=0;ctx.fillStyle='#372e37'
      for(let j=-4;j<=2;j+=3)ctx.fillRect(j,-2,2,4)
      if(car===1){ctx.fillStyle='#fff';ctx.fillRect(5,-2,1.5,4)}
      ctx.restore()
    }
  }
  ctx.restore()
}
