import {indiaLines} from './india-lines.ts'
import {networkOnly} from './india.ts'
import type {Run,Day} from './engine.ts'

// A common visual scale, independent of any operator passenger records.
export const models:Record<string,Record<string,number[]>>=Object.fromEntries(
  ['bengaluru','hyderabad','chennai','delhi','mumbai'].map(city=>[city,{'model-2026-12':[5000*networkOnly(city).names.length]}])
)
export const isIndiaModel=(city:string)=>Object.hasOwn(models,city)
export const modelDates=(city:string)=>Object.keys(models[city])
export const hours=Array.from({length:17},(_,i)=>i+6)
// Assumed two-peak commuter profile, independent of operator data.
export const weights=[2,4,8,10,7,5,4,4,4,4,5,8,10,8,5,3,2]
export function split(total:number,weights:number[]){
  const sum=weights.reduce((a,b)=>a+b,0)
  if(!sum||!Number.isSafeInteger(total)||total<0)throw Error('Invalid allocation')
  const raw=weights.map(w=>w*total/sum)
  const result=raw.map(Math.floor)
  const order=raw.map((_,i)=>i).sort((a,b)=>(raw[b]-result[b])-(raw[a]-result[a])||a-b)
  const remaining=total-result.reduce((a,b)=>a+b,0)
  for(let i=0;i<remaining;i++)result[order[i]]++
  return result
}
type Event={run:Run,i:number,weight:number}
export function indiaModel(city:string,date:string){
  const day:Day=networkOnly(city)
  day.date=date;day.hours=hours
  const amounts=models[city][date]
  const runs:Run[]=[]
  const hubs=day.names.map((_,id)=>day.lines.filter(l=>l.ids.includes(id)).length>1)
  const slots=amounts.map(()=>hours.map(()=>[] as Event[]))
  const pairs=day.lines.map(()=>new Map<number,number>()),n=day.names.length
  day.lines.forEach(({key,ids},line)=>{
    const size=ids.length
    // Weight departures by reachable destinations, using the same
    // distance decay and hub preference as the destination split below.
    const interval=indiaLines[key][2]
    const first=key==='yellow'?390:330
    for(const dir of [1,-1]){
      for(let start=first+(dir===1?0:2);start<1380;start+=interval){
        const zeros=()=>ids.map(()=>0)
        const run={line,dir,start,step:2,board:zeros(),off:zeros(),load:zeros(),
          transferOn:zeros(),transferOff:zeros(),index:runs.length,connections:[]}
        runs.push(run)
        for(let i=0;i<size-1;i++){
          const h=Math.floor((start+2*i)/60)-6
          if(h<0||h>=hours.length)continue
          let weight=0
          for(let d=1;d<size-i;d++){
            const dest=ids[dir===1?i+d:size-1-i-d]
            weight+=d*Math.exp(-d/4)*(hubs[dest]?2:1)
          }
          slots[0][h].push({run,i,weight})
        }
      }
    }
  })
  slots.forEach((row,k)=>{
    const hourly=split(amounts[k],weights.map((w,i)=>row[i].length?w:0))
    row.forEach((events,h)=>{
      if(!events.length)return
      const shares=split(hourly[h],events.map(e=>e.weight))
      events.forEach(({run,i},j)=>{run.board[i]+=shares[j]})
    })
  })
  for(const r of runs){
    const ids=day.lines[r.line].ids
    const id=(i:number)=>ids[r.dir===1?i:ids.length-1-i]
    let load=0
    r.board.forEach((count,i)=>{
      if(count){
        const choices=ids.slice(i+1).map((_,j)=>(j+1)*Math.exp(-(j+1)/4)*(hubs[id(i+j+1)]?2:1))
        split(count,choices).forEach((v,j)=>{
          if(!v)return
          r.off[i+j+1]+=v
          const key=(Math.floor((r.start+i*r.step)/60)*n+id(i))*n+id(i+j+1)
          pairs[r.line].set(key,(pairs[r.line].get(key)??0)+v)
        })
      }
      load+=count-r.off[i]
      r.load[i]=load
    })
    if(load!==0)throw Error('Unbalanced train')
  }
  // Chennai Central and Alandur are linked by two independent services.
  // Preserve the assigned line even when the station pair and hour match.
  day.tripLines=[]
  for(const [line,rows] of pairs.entries())for(const [k,v] of rows){
    day.trips.push([Math.floor(k/n/n),Math.floor(k/n)%n,k%n,v])
    day.tripLines.push(line)
  }
  const total=amounts.reduce((a,b)=>a+b,0)
  if(day.trips.reduce((sum,t)=>sum+t[3],0)!==total)throw Error('Daily mismatch')
  return {day,runs,total,local:0,unplaced:0,transfers:0}
}
