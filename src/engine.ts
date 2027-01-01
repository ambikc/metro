export type Point = [number,number]
export type Line = {key:string,years?:number[],path:Point[],indices:number[],ids:number[]}
export type Day = {tripLines?:number[],date:string,period?:string,unavailableExits?:number[],packed?:Uint32Array,profile?:string,reportedExits?:number[],basis?:'inferredEntry',entryTotal?:number,entries?:number[],hourlyEntries?:number[][],origins?:number[],exits?:number[],hourlyExits?:(number|null)[][],official?:number,mirrored?:number,hours?:number[],codes?:string[],english?:string[],names:string[],lines:Line[],trips:[number,number,number,number][]}
type Edge = {line:number,from:number,to:number}
export type Connection = {from:number,to:number,next:number,count:number}
export type Run = {line:number,dir:number,start:number,step:number,board:number[],off:number[],load:number[],transferOn:number[],transferOff:number[],connections:Connection[],index:number}
export const dwell = .8
export const specs:Record<string,number[]> = {
  redShuttle:[3,10,360,360],jadeShuttle:[4,10,360,360],orangeBranch:[12,5,360,360],circular:[31,6,360,360],
  sh2east:[25,5,330,330],sh3:[62,5,330,330],sh4:[54,5,330,330],sh4close:[3,5,330,330],
  sh5:[25,5,330,330],sh6:[60,5,330,330],sh7:[75,5,330,330],sh9:[70,5,330,330],
  sh10branch:[9,5,330,330],sh11:[90,5,330,330],sh11branch:[24,5,330,330],
  sh12:[75,5,330,330],sh13:[40,5,330,330],sh16:[60,5,330,330],
  sh1:[68,5,330,330],sh2:[55,5,330,330],sh8:[70,5,330,330],sh10:[65,5,330,330],
  red:[54,5,360,360],blue:[48,5,360,360],jade:[38,5,360,360],
  brown:[46,5,360,360],orange:[46,5,360,360],
  bartYellow:[105,20,300,300],bartOrange:[75,20,300,300],bartGreen:[78,20,300,300],
  bartRed:[80,20,300,300],bartBlue:[65,20,300,300],bartAirport:[8,6,300,300],
  ktmSeremban:[166,45,315,315],ktmKlang:[175,45,355,355],
  ktmIpoh:[116,90,280,330],ktmPadang:[111,55,320,320],
  purple:[80,5,300,300], green:[66,5,300,300], yellow:[35,25,430,390]
}

// Full-network estimates have up to several million nonzero cells.
// Pack each as two words so the worker can transfer one buffer.
export const packedStationBits=(size:number)=>size>1024?13:10

export function* tripRows(day:Day):Generator<[number,number,number,number]>{
  if(!day.packed){yield* day.trips;return}
  const data=day.packed
  const bits=packedStationBits(day.names.length),mask=(1<<bits)-1
  for(let i=0;i<data.length;i+=2){
    const key=data[i]
    yield [key>>>(bits*2),(key>>>bits)&mask,key&mask,data[i+1]]
  }
}

function routes(day:Day) {
  const graph:Edge[][] = day.names.map(()=>[])
  day.lines.forEach(({ids},line)=>ids.forEach((id,i)=>{
    if(i) graph[id].push({line,from:i,to:i-1})
    if(i+1<ids.length) graph[id].push({line,from:i,to:i+1})
  }))
  const shared=day.profile||day.lines.some(l=>l.key.startsWith('bart')||l.key.startsWith('ktm'))

  // Keep one shortest-path tree per requested origin. Expand only paths
  // carrying demand, retaining the original service order for tied paths.
  function fromStation(origin:number){
    const previous:Edge[]=[]
    const queue=[origin]
    for(const id of queue)for(const edge of graph[id]){
      const next=day.lines[edge.line].ids[edge.to]
      if(next===origin||previous[next])continue
      previous[next]=edge
      queue.push(next)
    }
    const known:Edge[][]=[]
    return (dest:number)=>{
      if(known[dest])return known[dest]
      if(!previous[dest])throw Error('Unconnected stations')
      const legs:Edge[]=[]
      const stops=[dest]
      for(let id=dest;id!==origin;){
        const edge=previous[id]
        id=day.lines[edge.line].ids[edge.from]
        if(shared)stops.push(id)
        else{
          const last=legs.at(-1)
          if(last?.line===edge.line)legs[legs.length-1]={...edge,to:last.to}
          else legs.push(edge)
        }
      }
      if(!shared)return known[dest]=legs.reverse()
      // Prefer the longest matching service over shared track. Split ties
      // deterministically by station pair and position along this path.
      stops.reverse()
      for(let i=0;i<stops.length-1;){
        let longest=0
        const candidates:Edge[]=[]
        for(const {line,from,to} of graph[stops[i]]){
          const {ids}=day.lines[line],dir=to-from
          if(ids[to]!==stops[i+1])continue
          let n=0
          while(i+n+1<stops.length&&ids[from+(n+1)*dir]===stops[i+n+1])n++
          if(n>longest){longest=n;candidates.length=0}
          if(n===longest&&n)candidates.push({line,from,to:from+n*dir})
        }
        if(!longest)throw Error('No matching service')
        legs.push(candidates[(origin*17+dest*31+i)%candidates.length])
        i+=longest
      }
      return known[dest]=legs
    }
  }

  // Large generated profiles emit trips grouped by origin, so the last
  // tree is enough. Archives can interleave origins across several hours.
  const trees:ReturnType<typeof fromStation>[]=[]
  let last=-1
  return (origin:number,dest:number)=>{
    if(day.names.length>1024&&origin!==last){
      if(last>=0)delete trees[last]
      last=origin
    }
    return (trees[origin]??=fromStation(origin))(dest)
  }
}

export function simulate(day:Day){
  const paths=routes(day)
  const runs=new Map<number,Run>()
  let total=0,local=0,transfers=0,unplaced=0
  const hours=new Array(day.lines.some(l=>l.key.startsWith('bart'))?27:24).fill(0)
  let seed=123
  for(const [hour,a,b,count] of tripRows(day)){
    if(!Number.isSafeInteger(count)||count<0||!Number.isInteger(hour)||hour<0||hour>=hours.length||
       !day.names[a]||!day.names[b])throw Error('Invalid station pair')
    total+=count
    hours[hour]+=count
    if(a===b){local+=count;continue}
    const path=paths(a,b)
    // Shanghai uses inferred entry hours. Assign those journeys forward.
    const enter=day.basis==='inferredEntry'
    const last=enter?path[0]:path.at(-1)!
    const {ids,key}=day.lines[last.line]
    const [duration,gap,fwd,rev]=specs[key]
    const anchor=enter?last.from:last.to
    const first=(last.to>last.from?fwd:rev)+duration*(last.to>last.from?anchor:ids.length-1-anchor)/(ids.length-1)
    const begin=Math.max(0,Math.ceil((hour*60-first)/gap))
    const end=Math.ceil((hour*60+60-first)/gap)
    if(end<=begin){unplaced+=count;continue}
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const groups=Math.ceil(count/8)
    for(let j=0;j<groups;j++){
      const n=Math.min(8,count-j*8)
      let deadline=first+gap*(begin+Math.floor((j+seed/2**32)*(end-begin)/groups))
      const assignments:[Run,number,number][]=[]
      for(let k=path.length-1;k>=0;k--){
        const {line,from,to}=path[enter?path.length-1-k:k]
        const l=day.lines[line], size=l.ids.length,dir=Math.sign(to-from)
        const [minutes,interval,forward,reverse]=specs[l.key]
        const step=minutes/(size-1)
        const base=dir===1?forward:reverse
        const i=dir===1?from:size-1-from, h=i+Math.abs(to-from)
        const start=base+interval*(enter?Math.ceil((deadline-i*step-base-1e-7)/interval):
          Math.floor((deadline-h*step-base+1e-7)/interval))
        if(start<base) break
        const id=(line*2+(dir===1?1:0))*10000+start
        let run=runs.get(id)
        if(!run){
          const zeros=()=>new Array(size).fill(0)
          run={line,dir,start,step,board:zeros(),off:zeros(),load:zeros(),
            transferOn:zeros(),transferOff:zeros(),connections:[],index:runs.size}
          runs.set(id,run)
        }
        assignments.push([run,i,h])
        deadline=enter?start+step*h+3:start+step*i-3
      }
      if(assignments.length!==path.length){unplaced+=n;continue}
      transfers+=n*(path.length-1)
      if(enter)assignments.reverse()
      // Stored in reverse time. Each connection represents a single
      // platform-to-platform movement, including time waiting to reboard.
      for(let leg=0;leg<assignments.length;leg++){
        const [run,i,h]=assignments[leg]
        if(leg){
          const [next,to]=assignments[leg-1]
          run.transferOff[h]+=n
          next.transferOn[to]+=n
          let link=run.connections.find(c=>c.next===next.index&&c.from===h&&c.to===to)
          if(!link){
            link={from:h,to,next:next.index,count:0}
            run.connections.push(link)
          }
          link.count+=n
        }
        run.board[i]+=n
        run.off[h]+=n
      }
    }
  }
  for(const run of runs.values()){
    let load=0
    run.board.forEach((v,i)=>{load+=v-run.off[i];run.load[i]=load})
  }
  return {runs:[...runs.values()],hours,total,local,transfers,unplaced}
}

export function ease(t:number){
  t=Math.max(0,Math.min(1,t))
  return t*t*(3-2*t)
}
// Integrate a smooth velocity ramp at either end of each hop. The middle
// section cruises at constant speed. Distance, speed and acceleration all
// join continuously, including the stationary dwell at either platform.
export function trainTravel(t:number){
  if(t<=0)return 0
  if(t>=1)return 1
  const ramp=.32
  const d=Math.min(t,1-t),u=d/ramp
  const s=(d<ramp?ramp*u*u*u*(1-u/2):d-ramp/2)/(1-ramp)
  return t<.5?s:1-s
}
export function phase(run:Run,time:number){
  const k=(time-run.start)/run.step, i=Math.floor(k)
  if(i<0||i>=run.load.length) return
  const elapsed=(k-i)*run.step
  if(i===run.load.length-1 && elapsed>dwell) return
  // Fade only while parked at the two terminals (0.5 seconds at normal
  // playback). Derive this from simulation time so seeks and replays agree.
  const opacity=i===0?ease(elapsed/dwell):i===run.load.length-1?ease(1-elapsed/dwell):1
  return {i,elapsed,travel:trainTravel((elapsed-dwell)/(run.step-dwell)),opacity}
}

export function dotWeight(runs:Run[]){
  return Math.max(25,5*Math.ceil(Math.max(...runs.map(r=>Math.max(...r.load)))/540))
}

export function splitDots(n:number,unit:number){
  return {groups:Math.floor(n/unit),singles:n%unit}
}

export function stationStats(day:Day,runs:Run[]){
  const totals=day.names.map(()=>({board:0,off:0}))
  for(const run of runs){
    const ids=day.lines[run.line].ids
    for(let i=0;i<ids.length;i++){
      const row=totals[ids[run.dir===1?i:ids.length-1-i]]
      row.board+=run.board[i]
      row.off+=run.off[i]
    }
  }
  return totals
}
