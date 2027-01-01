import {dwell,type Day,type Run} from './engine.ts'
import {titles} from './lanes.ts'

export type Arrival=(run:Run,i:number,x:number,y:number)=>void

// Only one readout occupies the footer. Tapping it freezes a snapshot of
// all visible trains at platforms, including simultaneous opposite directions.
export function exchanges(){
  const strip=document.querySelector<HTMLButtonElement>('#exchange')!
  const dialog=document.querySelector<HTMLDialogElement>('#arrivals')!
  const list=dialog.querySelector('div')!
  const name=strip.querySelector('strong')!
  const board=strip.querySelector('.boarding')!,exit=strip.querySelector('.leaving')!
  const number=(n:number)=>n.toLocaleString('en-US')
  const rows:{run:Run,i:number,id:number,score:number}[]=[]
  const snapshot:typeof rows=[]
  let shownAt=-Infinity,snapshotDay:Day,focus=-1,following:Run|undefined
  let day:Day,time=0,selected=-1,rider:Run|undefined,count=0,last='',best=-1
  function begin(data:Day,t:number,station:number,ride?:Run){
    if(snapshotDay!==data||t<time||focus!==station||following!==ride){
      shownAt=-Infinity;last=''
    }
    focus=station;following=ride
    day=data;time=t;selected=station;rider=ride;count=0;best=-1
  }
  const arrival:Arrival=(run,i,x,y)=>{
    const ids=day.lines[run.line].ids
    const id=ids[run.dir===1?i:ids.length-1-i]
    const age=time-run.start-i*run.step
    if(age< -1e-7||age>=dwell||x<0||x>innerWidth||y<0||y>innerHeight)return
    // Keep the same stop readable as the camera moves or another train arrives.
    const held=last!==''&&snapshot[0]?.run===run&&snapshot[0].i===i
    const score=run===rider?-3:id===selected?(held?-2:-1):held?-.5:Math.hypot(x/innerWidth-.5,y/innerHeight-.46)
    const row=rows[count]??={run,i,id,score}
    row.run=run;row.i=i;row.id=id;row.score=score
    if(best<0||score<rows[best].score)best=count
    count++
  }
  function finish(){
    // Keep a snapshot long enough to tap after the dwell.
    // If several trains stop together prefer the followed or selected one.
    let row=rows[best]
    const recent=!row&&time-shownAt<.95
    if(row){
      shownAt=time;snapshotDay=day
      snapshot.length=count
      for(let i=0;i<count;i++){
        const slot=snapshot[i]??={...rows[i]}
        Object.assign(slot,rows[i])
      }
      if(best>0)[snapshot[0],snapshot[best]]=[snapshot[best],snapshot[0]]
    }else if(recent)row=snapshot[0]
    const key=row?day.date+'/'+row.run.index+'/'+row.i+'/'+recent:'empty'
    if(last===key)return
    last=key
    name.textContent=row?(recent?'Last · ':'')+day.names[row.id]:'At stops'
    board.textContent=row?'In '+number(row.run.board[row.i]):'Boarding'
    exit.textContent=row?'Out '+number(row.run.off[row.i]):'Exiting'
    strip.disabled=!row
    strip.title=row?'Estimated per train · Show all visible stops':'Estimated passengers per train'
  }
  strip.onclick=()=>{
    list.replaceChildren()
    for(const {run,i,id} of snapshot){
      const line=day.lines[run.line]
      const destination=day.names[run.dir===1?line.ids.at(-1)!:line.ids[0]]
      const item=document.createElement('p')
      const heading=document.createElement('strong')
      heading.textContent=day.names[id]+' · '+titles[line.key]+' → '+destination
      item.append(heading,document.createElement('br'),number(run.board[i])+' boarding · '+number(run.off[i])+' exiting')
      list.append(item)
    }
    dialog.showModal()
  }
  return {begin,arrival,finish}
}
