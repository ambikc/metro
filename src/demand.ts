import type {Day,Run} from './engine.ts'

// Segment crossings by modeled departure hour. Each rider contributes once
// to each segment traveled. Keep a fixed peak across all hours of the day.
export function demand(day:Day,runs:Run[]){
  const hourly=Array.from({length:24},()=>day.lines.map(l=>new Float64Array(l.ids.length-1)))
  let peak=0
  for(const r of runs)for(let i=0;i<r.load.length-1;i++){
    const h=Math.floor((r.start+i*r.step)/60)
    if(h<0||h>=24)continue
    const segment=r.dir===1?i:r.load.length-2-i
    peak=Math.max(peak,hourly[h][r.line][segment]+=r.load[i])
  }
  return {hourly,peak,width:(h:number,line:number,i:number)=>
    Math.sqrt(hourly[h][line][i]/Math.max(1,peak))}
}
