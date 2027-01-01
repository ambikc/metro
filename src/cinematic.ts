import {dwell,type Day,type Run,type stationStats} from './engine.ts'
import {replayTime} from './platform.ts'

// Score whole-minute starts that show the full stop in the shortest clip.
// Allow a little approach time so passengers are visible before doors open.
export function stationPeak(day:Day,runs:Run[],station:number){
  const first=480,last=1260
  const latestArrival=replayTime(0,6)-dwell
  const activity=new Float64Array(last-first+1).fill(-1)
  for(const run of runs){
    const ids=day.lines[run.line].ids
    for(let i=0;i<ids.length;i++){
      if(ids[run.dir===1?i:ids.length-1-i]!==station)continue
      const arrival=run.start+i*run.step
      if(arrival<first||arrival>last)continue
      const start=Math.max(first,Math.ceil(arrival-latestArrival))
      const end=Math.max(first,Math.floor(arrival-.2))
      for(let minute=start;minute<=end;minute++){
        const index=minute-first
        activity[index]=Math.max(0,activity[index])+run.board[i]+run.off[i]
      }
    }
  }
  const peak=Math.max(...activity)
  return peak<0?undefined:first+activity.indexOf(peak)
}

export function cinematicFocus(day:Day,runs:Run[],totals:ReturnType<typeof stationStats>){
  let station=0
  totals.forEach(({board,off},id)=>{
    if(board+off>totals[station].board+totals[station].off)station=id
  })
  return {station,time:stationPeak(day,runs,station)??540}
}
