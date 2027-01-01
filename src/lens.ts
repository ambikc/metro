import type {Day,Run} from './engine.ts'
import {clock,element,format,selectField,type Choice} from './insights/controls.ts'
import type {ShowFeature} from './map-explore.ts'
import {watchActivity} from './watch.ts'
import {gateColor,passengerColors} from './themes.ts'

// The same half-open replay window and station-call convention as Heartbeat.
// Keep the two counts separate. A change of trains contributes one of each.
export function lensHours(day:Day,runs:Run[]){
  const {on,off}=watchActivity(day,runs)
  const hours=Array.from({length:on.length/4},(_,i)=>{
    const board=new Float64Array(day.names.length),exit=board.slice()
    for(let j=4*i;j<4*i+4;j++)for(let id=0;id<board.length;id++){
      board[id]+=on[j][id]
      exit[id]+=off[j][id]
    }
    return {board,exit,activity:board.map((n,id)=>n+exit[id])}
  })
  const high=day.names.map((_,id)=>Math.max(...hours.map(row=>row.activity[id])))
  const peak=high.map((n,id)=>hours.findIndex(row=>row.activity[id]===n))
  return {hours,peak,high,maximum:Math.max(...high,0)}
}

export function lens(panel:HTMLElement,day:Day,runs:Run[],project:ShowFeature,selected:number,time:number){
  const {hours,peak,high,maximum}=lensHours(day,runs)
  if(!maximum){
    panel.append('No modeled station activity in this replay.')
    return ()=>{}
  }
  let index=Math.min(hours.length-1,Math.max(0,Math.floor(time/60)-8))
  const initial=hours[index].activity
  let id=selected>=0?selected:Math.max(...initial)?initial.indexOf(Math.max(...initial)):high.indexOf(maximum)
  const name=(i:number)=>day.english?.[i]||day.names[i]
  const choices=day.names.map((_,i):Choice=>[i,name(i)]).sort((a,b)=>a[1].localeCompare(b[1]))
  panel.className='watchPlayer'
  const fields=element(panel,'div','','fields')
  fields.style.gridTemplateColumns='1fr'
  const picker=selectField(fields,'Station',choices,id)
  const top=element(panel,'div','','watchTop')
  top.style.marginTop='12px'
  const local=element(top,'time')
  const intensity=element(top,'strong')
  const pair=element(panel,'div','','pair')
  const counts=['Boarding','Exiting'].map((label,i)=>{
    const cell=element(pair,'div')
    const number=element(cell,'strong')
    number.style.cssText='display:block;font-size:22px;color:'+passengerColors[gateColor(i===1)]
    element(cell,'small',label+' · est.')
    return number
  })
  const graph=element(panel,'div','','watchSeek')
  const bars=element(graph,'div')
  bars.ariaHidden='true'
  const columns=hours.map(()=>element(bars,'i'))
  const range=element(graph,'input')
  range.type='range';range.min='8';range.max='20';range.step='1'
  range.ariaLabel='Station activity by hour'
  const ends=element(panel,'div','','watchEnds')
  for(const h of [8,14,20])element(ends,'span',clock(h))
  const actions=element(panel,'div','','watchActions')
  const jump=element(actions,'button'),pin=element(actions,'button')
  jump.dataset.play=''
  const help=element(panel,'p','','watchDetail')
  element(panel,'p','Larger circles show more boarding and exiting during the hour. A transfer counts at both trains. Peak compares hours from 08:00 to 21:00. These estimates measure activity, not crowd density.','note')

  let locked=selected>=0,focus:number[]=selected>=0?[selected]:[]
  function display(){
    const row=hours[index]
    picker.value=String(id)
    local.textContent=clock(index+8)
    range.value=String(index+8)
    range.setAttribute('aria-valuetext',clock(index+8)+' to '+clock(index+9))
    counts[0].textContent=format(row.board[id])
    counts[1].textContent=format(row.exit[id])
    intensity.textContent=high[id]?Math.round(100*row.activity[id]/high[id])+'% of peak':'No activity'
    columns.forEach((bar,i)=>{
      bar.style.height=100*hours[i].activity[id]/(high[id]||1)+'%'
      bar.className=i===index?'current':i<index?'past':''
    })
    jump.textContent=high[id]?'Peak · '+clock(peak[id]+8):'No peak'
    jump.disabled=!high[id]
    pin.textContent=locked?'Release pin':'Pin station'
    help.textContent=locked?'Pinned · Tap another station or release to scan.':'Move over the map to scan. Tap a station to pin it.'
  }
  function inspect(next:number,pinStation:boolean){
    if(next===id&&locked===pinStation)return
    id=next;locked=pinStation
    display()
  }
  function draw(){
    display()
    project({focus,time:(index+8)*60+30,caption:'Modeled activity · '+clock(index+8)+'–'+clock(index+9),
      lens:{get id(){return id},get locked(){return locked},inspect,maximum,...hours[index]}})
  }
  picker.onchange=()=>{
    id=Number(picker.value);locked=true;focus=[id]
    draw()
  }
  jump.onclick=()=>{index=peak[id];draw()}
  pin.onclick=()=>{locked=!locked;draw()}
  range.oninput=()=>{index=Number(range.value)-8;draw()}
  draw()
  return ()=>{picker.onchange=jump.onclick=pin.onclick=range.oninput=null}
}
