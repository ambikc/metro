import type {Day,Run} from './engine.ts'
import type {ShowFeature} from './map-explore.ts'
import {element,format} from './insights/controls.ts'
import {palette,titles} from './lanes.ts'

type Group={to:number,count:number}
type Stop={at:number,station:number,dir:number,waiting:number,load:number,board:number,off:number,arrivals:number}

// The model has stop marginals, not an identifier for every passenger.
// Match exits to the oldest still aboard first. Keep that destination
// when a rider has to wait for a later train.
function destinations(run:Run){
  const groups:Group[][]=run.board.map(()=>[])
  const left=run.board.slice()
  let origin=0
  for(let i=0;i<left.length;i++){
    let remaining=run.off[i]
    while(remaining>0){
      while(origin<i&&!left[origin])origin++
      if(origin>=i)throw Error('More exits than riders aboard')
      const count=Math.min(remaining,left[origin])
      groups[origin].push({to:i,count})
      left[origin]-=count
      remaining-=count
    }
  }
  if(left.some(Boolean))throw Error('Missing terminal exits')
  return groups
}

// Demand arrives in batches at modeled departures. Additional trains
// collect waiting passengers between those batches, without adding demand
// before or beyond the available service window.
export function capacityModel(runs:Run[],line:number,limit:number,twice=false){
  if(!Number.isSafeInteger(limit)||limit<1)throw Error('Invalid train capacity')
  const events:Stop[]=[]
  let demand=0,boarded=0,peakLoad=0,exits=0
  for(const dir of [1,-1]){
    const service=runs.filter(r=>r.line===line&&r.dir===dir).sort((a,b)=>a.start-b.start)
    if(!service.length)continue
    const n=service[0].board.length
    const queues=Array.from({length:n},()=>({waiting:0,head:0,groups:[] as Group[]}))
    function depart(r:Run,start:number,extra:boolean){
      const off=new Float64Array(n)
      const batches=extra?undefined:destinations(r)
      let load=0
      for(let i=0;i<n;i++){
        const q=queues[i]
        load-=off[i]
        exits+=off[i]
        const arrivals=extra?0:r.board[i]
        if(batches&&arrivals){
          q.groups.push(...batches[i])
          q.waiting+=arrivals
          demand+=arrivals
        }
        let board=0
        while(q.waiting&&load<limit){
          const front=q.groups[q.head]
          const count=Math.min(limit-load,front.count)
          off[front.to]+=count
          load+=count;board+=count
          q.waiting-=count;front.count-=count
          if(!front.count)q.head++
        }
        boarded+=board
        peakLoad=Math.max(load,peakLoad)
        if(i<n-1)events.push({at:Math.round((start+r.step*i)*60),station:dir===1?i:n-1-i,dir,
          waiting:q.waiting,load,board,off:off[i],arrivals})
      }
    }
    service.forEach((r,k)=>{
      depart(r,r.start,false)
      const next=service[k+1]
      if(twice&&next&&next.start>r.start)depart(r,(r.start+next.start)/2,true)
    })
  }
  // Aggregate simultaneous events before comparing peaks. The station
  // indices here are local to this line; opposite platforms stay separate.
  events.sort((a,b)=>a.at-b.at)
  const queue=new Map<number,number>()
  const timeline:{at:number,waiting:number}[]=[]
  let peak=0,waiting=0,peakAt=events[0]?.at??0
  for(const [i,e] of events.entries()){
    const key=2*e.station+Number(e.dir>0)
    waiting+=e.waiting-(queue.get(key)??0)
    queue.set(key,e.waiting)
    if(events[i+1]?.at===e.at)continue
    timeline.push({at:e.at,waiting})
    if(waiting>peak){peak=waiting;peakAt=e.at}
  }
  if(exits!==boarded||demand!==boarded+waiting)throw Error('Unbalanced boarding totals')
  return {demand,boarded,waiting,peak,peakAt,peakLoad,events,timeline}
}

const clock=(s:number)=>{
  const mins=Math.floor(s/60)
  return String(Math.floor(mins/60)%24).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')+(mins>=1440?' +1':'')
}

export function capacityPanel(body:HTMLElement,day:Day,runs:Run[],line:number,station:number,
  show:ShowFeature,pick:(id:number)=>void,settings:{limit:number,time:number}){
  const {ids,key}=day.lines[line]
  const title=titles[key]??key
  const name=(i:number)=>day.english?.[i]||day.names[i]
  const service=runs.filter(r=>r.line===line)
  let maximum=0
  for(const r of service)maximum=Math.max(maximum,...r.load)
  if(!maximum){
    element(body,'p','No modeled train loads available for this service.')
    show({pick,origin:station,focus:ids,caption:title+' · No modeled loads'})
    return ()=>{}
  }
  const root=element(body,'div','','capacity')
  const field=element(root,'label','Assumed capacity per train')
  const value=element(field,'input')
  value.type='number';value.min='1';value.step='1';value.max='1000000'
  value.value=String(settings.limit||Math.max(1,Math.floor(maximum*.75)))
  const range=element(root,'input')
  range.type='range';range.min='1';range.max=String(maximum);range.value=value.value
  range.ariaLabel='Train capacity'
  const summary=element(root,'strong')
  const chart=element(root,'canvas')
  chart.width=660;chart.height=120;chart.ariaLabel='Queue over the modeled service day'
  const seek=element(root,'input')
  seek.type='range';seek.ariaLabel='Queue replay time'
  const buttons=element(root,'div','','fields')
  const play=element(buttons,'button','Play queues')
  const jump=element(buttons,'button','Peak queue')
  const detail=element(root,'p')
  const readout=element(root,'p')
  const totals=element(root,'p','','note')
  element(root,'p','Teal shows existing service. Orange adds one train midway between consecutive modeled departures. Both use the same limit. Tap a station to inspect its latest train.','note')
  element(root,'p','Illustrative stress test. Initial capacity is 75% of peak modeled load. Each batch arrives at its assigned stop time and queues by direction, oldest first. Exits free space before boarding. Destinations are inferred by matching earlier boardings to earlier exits. Transfers count as separate boardings and keep their original arrival times. The main replay is unchanged.','note')
  let timer=0
  let base:ReturnType<typeof capacityModel>,more:typeof base
  const stop=()=>{clearInterval(timer);timer=0;play.textContent='Play queues'}
  function sample(model:typeof base,at:number){
    const counts=day.names.map(()=>0)
    const seen=new Set<number>()
    let latest:Stop|undefined,total=0
    for(let i=model.events.length-1;i>=0;i--){
      const e=model.events[i]
      if(e.at>at)continue
      const platform=2*e.station+Number(e.dir>0)
      if(seen.has(platform))continue
      seen.add(platform)
      const id=ids[e.station]
      counts[id]+=e.waiting;total+=e.waiting
      if(id===station&&!latest)latest=e
      if(seen.size===2*(ids.length-1))break
    }
    return {counts,latest,total}
  }
  function paint(at:number){
    const ctx=chart.getContext('2d')!
    const {width,height}=chart
    ctx.clearRect(0,0,width,height)
    const first=base.timeline[0].at
    const span=Math.max(1,base.timeline.at(-1)!.at-first)
    const x=(s:number)=>(s-first)/span*width
    for(const model of [base,more]){
      ctx.strokeStyle=model===base?'#008878':'#d77a18'
      ctx.lineWidth=4;ctx.beginPath()
      for(const e of model.timeline)ctx.lineTo(x(e.at),height-4-e.waiting/Math.max(1,base.peak,more.peak)*(height-8))
      ctx.stroke()
    }
    ctx.fillStyle=getComputedStyle(root).color
    ctx.fillRect(Math.min(width-3,x(at)),0,3,height)
  }
  function draw(at:number){
    settings.time=at
    seek.value=String(at);seek.setAttribute('aria-valuetext',clock(at))
    const a=sample(base,at),b=sample(more,at)
    const caption=clock(at)+' · '+format(a.total)+' vs '+format(b.total)+' waiting'
    summary.textContent=caption
    paint(at)
    detail.textContent=name(station)+' · '+format(a.counts[station])+' vs '+format(b.counts[station])+' waiting'
    const e=a.latest
    readout.textContent=e?'Latest regular train toward '+name(e.dir>0?ids.at(-1)!:ids[0])+' · '+clock(e.at)+' · '+
      format(e.off)+' off, '+format(e.board)+' on · '+format(e.load)+' / '+format(settings.limit)+' aboard':'No departure yet at this station.'
    show({pick,counts:a.counts,second:b.counts,focus:ids,segments:[{ids,color:palette[key]}],caption})
  }
  function reset(){
    stop()
    settings.limit=+value.value
    base=capacityModel(service,line,settings.limit)
    more=capacityModel(service,line,settings.limit,true)
    seek.min=String(base.timeline[0].at);seek.max=String(base.timeline.at(-1)!.at)
    const at=settings.time<0?base.peakAt:settings.time
    totals.textContent=format(base.demand)+' requested boardings · peak queue '+format(base.peak)+' vs '+format(more.peak)+
      ' · still waiting after final service '+format(base.waiting)+' vs '+format(more.waiting)+'.'
    draw(at)
  }
  value.onchange=()=>{
    if(!value.value||!value.validity.valid){value.value=String(settings.limit);return}
    range.value=value.value;reset()
  }
  range.oninput=()=>{value.value=range.value;reset()}
  seek.oninput=()=>{stop();draw(+seek.value)}
  jump.onclick=()=>{stop();draw(base.peakAt)}
  play.onclick=()=>{
    if(timer){stop();return}
    if(settings.time>=+seek.max)draw(+seek.min)
    play.textContent='Pause'
    timer=window.setInterval(()=>{
      draw(Math.min(+seek.max,settings.time+180))
      if(settings.time>=+seek.max)stop()
    },140)
  }
  reset()
  return stop
}
