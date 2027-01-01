import {seats} from './ride.ts'
import {doorway,doorSide,platformFade,platformStep,transferStep} from './platform.ts'
import type {Arrival} from './exchanges.ts'
import {gateColor,passengerColors} from './themes.ts'
import {dwell,ease,phase,splitDots,type Day,type Run,type Connection} from './engine.ts'

export type Lane={y:number,x:number[],color:string}
type Context=CanvasRenderingContext2D
type Window={trains:Run[],links:{run:Run,link:Connection}[]}
const windows=new WeakMap<Run[],Window[]>()

// A transfer can outlive its arriving train. Index the whole wait separately
// and reuse that index through pans, zooms and date scrubbing.
function indexDay(runs:Run[]){
  const slots:Window[]=Array.from({length:288},()=>({trains:[],links:[]}))
  for(const run of runs){
    const end=run.start+run.step*(run.load.length-1)
    for(let i=Math.floor((run.start-1.6)/5);i<=Math.floor((end+1.35)/5);i++)
      slots[i]?.trains.push(run)
    for(const link of run.connections){
      const next=runs[link.next]
      const first=run.start+link.from*run.step,last=next.start+link.to*next.step+dwell
      const record={run,link}
      for(let i=Math.floor(first/5);i<=Math.floor(last/5);i++)slots[i]?.links.push(record)
    }
  }
  windows.set(runs,slots)
  return slots
}

// Rounded straight → diagonal → straight. The same curve traversed in
// reverse connects riders traveling the other way between these platforms.
function ramp(x:number,r:number){
  if(x<=-r)return 0
  if(x>=r)return x
  return (x+r)**2/(4*r)
}
export function transferPath(ax:number,ay:number,bx:number,by:number,t:number,p:[number,number]=[0,0]){
  if(t<=0){p[0]=ax;p[1]=ay;return p}
  if(t>=1){p[0]=bx;p[1]=by;return p}
  const dx=bx-ax,dy=by-ay
  const major=Math.max(Math.abs(dx),Math.abs(dy)),minor=Math.min(Math.abs(dx),Math.abs(dy))
  const k=(major-minor)/2,r=Math.min(22,k,minor/2),z=t*major
  const offset=ramp(z-k,r)-ramp(z-k-minor,r)
  if(Math.abs(dx)>Math.abs(dy)){p[0]=ax+dx*t;p[1]=ay+Math.sign(dy)*offset}
  else{p[0]=ax+Math.sign(dx)*offset;p[1]=ay+dy*t}
  return p
}

const ink='#211e19'
const amber='#ef9a16'
const pitch=22
// Keep the end car and its stroke inside either terminal, even on
// right-to-left rows. Gate and transfer dots use the same door positions.
function stationX(lane:Lane,r:Run,i:number){
  const j=r.dir===1?i:lane.x.length-1-i
  const x=lane.x[j]
  if(j===0||j===lane.x.length-1){
    const neighbor=lane.x[j===0?1:j-1]
    return x+Math.sign(neighbor-x)*67
  }
  return x
}
const direction=(lane:Lane,r:Run)=>lane.x[1]<lane.x[0]?-r.dir:r.dir
function centerX(lane:Lane,r:Run,i:number,travel:number){
  const a=stationX(lane,r,i),b=stationX(lane,r,i+1)??a
  return a+(b-a)*travel
}
export function trainCenter(lane:Lane,r:Run,time:number){
  const state=phase(r,time)
  if(state)return {x:centerX(lane,r,state.i,state.travel),y:lane.y+16*direction(lane,r)}
}
const door=(i:number)=>(i%6-2.5)*pitch+doorSide(i)*5
const passenger={along:0,out:0}
const transfer={along:0,out:0,walk:0,reach:0}
const point:[number,number]=[0,0]
function dot(c:Context,x:number,y:number,r:number){
  c.moveTo(x+r,y)
  c.arc(x,y,r,0,2*Math.PI)
}

function train(c:Context,x:number,y:number,color:string,n:number,weight:number,dir:number,focused:boolean){
  // Carriage centers are 22 units apart. Keep six columns of three full
  // groups per car, with a fourth row reserved for single passengers.
  c.fillStyle='#665948'
  c.fillRect(x-55,y-1.4,110,2.8)
  c.fillStyle=color
  c.beginPath()
  for(let i=0;i<6;i++)c.roundRect(x+pitch*(i-2.5)-10,y-7,20,14,3.6)
  c.fill()
  c.strokeStyle=focused?'#302418':'#4f31134d';c.lineWidth=focused?1.6:.8;c.stroke()
  c.fillStyle='#fff9e9bd'
  c.beginPath()
  for(let i=0;i<6;i++)c.roundRect(x+pitch*(i-2.5)-8.8,y-5.3,17.6,10.6,2.4)
  c.fill()
  c.fillStyle='#fff9de'
  c.fillRect(x+dir*64-0.7,y-2,1.4,4)
  const {groups,singles}=splitDots(n,weight)
  c.fillStyle=ink
  c.beginPath()
  for(let i=0;i<groups;i++){
    dot(c,x+pitch*(i%6-2.5)+seats[i].x*2.8,y-1+seats[i].y*2.8,1.26)
  }
  for(let i=0;i<singles;i++){
    const car=i%6,cols=Math.ceil((singles-car)/6)
    dot(c,x+pitch*(car-2.5)+(Math.floor(i/6)-(cols-1)/2)*Math.min(2.7,16/cols),y+4.4,.62)
  }
  c.fill()
}

function gate(c:Context,r:Run,i:number,x:number,y:number,dt:number,weight:number,exit:boolean,dir:number,opacity:number){
  if(exit?dt<0:dt>=dwell)return
  const n=exit?r.off[i]-r.transferOff[i]:r.board[i]-r.transferOn[i]
  if(!n)return
  const {groups,singles}=splitDots(n,weight),count=groups+singles
  c.fillStyle=passengerColors[gateColor(exit)]
  const visible=doorway(dt,exit)
  c.globalAlpha=platformFade(dt,exit)*opacity*visible
  c.beginPath()
  for(let j=0;j<count;j++){
    platformStep(passenger,j,dt,exit,r.index*7+i)
    const px=x+door(j)+passenger.along*.21
    const py=y+dir*(2+4*visible+passenger.out*.16)
    dot(c,px,py,j<groups?1.45:.76)
  }
  c.fill();c.globalAlpha=1
}

export function drawTrains(ctx:Context,day:Day,runs:Run[],time:number,weight:number,lanes:Lane[],
  target?:(r:Run,x:number,y:number)=>void,rider?:Run,arrival?:Arrival){
  const slot=(windows.get(runs)??indexDay(runs))[Math.floor(time/5)]
  if(!slot||lanes.length!==day.lines.length)return
  const m=ctx.getTransform()
  const left=-m.e/m.a-76,right=(ctx.canvas.width-m.e)/m.a+76
  const top=-m.f/m.d-46,bottom=(ctx.canvas.height-m.f)/m.d+46
  // Rows and opposite directions already have separate lanes. Only
  // approaching silhouettes on the same side of one row need clearance.
  const opacity=new Map<Run,number>()
  if(rider){
    const accepted:{x:number,y:number}[]=[]
    for(let n=-1;n<slot.trains.length;n++){
      const r:Run=n===-1?rider:slot.trains[n]
      if(n>=0&&r===rider)continue
      const p=trainCenter(lanes[r.line],r,time)
      if(!p||p.y<top||p.y>bottom)continue
      let gap=1
      for(const prev of accepted)if(prev.y===p.y)gap=Math.min(gap,(Math.abs(prev.x-p.x)-134)/38)
      opacity.set(r,ease(gap))
      if(gap>0)accepted.push(p)
    }
  }
  ctx.save()
  for(let n=0;n<slot.trains.length+(rider?1:0);n++){
    const r=n===slot.trains.length?rider!:slot.trains[n]
    if(r===rider&&n!==slot.trains.length)continue
    const alpha=opacity.get(r)??1
    if(!alpha)continue
    const lane=lanes[r.line],dir=direction(lane,r),y=lane.y+16*dir
    if(y<top||y>bottom)continue
    const state=phase(r,time)
    if(state){
      const {i,elapsed,travel}=state
      const x=centerX(lane,r,i,travel)
      const aboard=elapsed<dwell?r.load[i]-r.board[i]:r.load[i]
      if(x>=left&&x<=right){
        const visibility=alpha*state.opacity
        ctx.globalAlpha=visibility
        train(ctx,x,y,lane.color,aboard,weight,dir,r===rider)
        ctx.globalAlpha=1
        if(elapsed<dwell&&visibility>0)arrival?.(r,i,x,y)
        if(visibility>.5)target?.(r,x,y)
      }
    }
    const tick=(time-r.start)/r.step
    for(let i=Math.max(0,Math.ceil(tick-1.35/r.step));i<=Math.min(r.load.length-1,Math.floor(tick+1.6/r.step));i++){
      const x=stationX(lane,r,i)
      if(x<left||x>right)continue
      const dt=time-r.start-i*r.step
      gate(ctx,r,i,x,y,dt,weight,true,dir,alpha)
      gate(ctx,r,i,x,y,dt,weight,false,dir,alpha)
    }
  }
  ctx.fillStyle=amber;ctx.strokeStyle='#803e09';ctx.lineWidth=.48
  for(const {run,link} of slot.links){
    const next=runs[link.next]
    const start=run.start+link.from*run.step,end=next.start+link.to*next.step+dwell
    if(time<start||time>=end)continue
    const alpha=run===rider||next===rider?1:Math.min(opacity.get(run)??1,opacity.get(next)??1)
    if(!alpha)continue
    const a=lanes[run.line],b=lanes[next.line]
    // Follow the same rounded connector as the schematic, including the
    // gap between the station symbol and a train inset at a terminus.
    const ax=a.x[run.dir===1?link.from:a.x.length-1-link.from]
    const bx=b.x[next.dir===1?link.to:b.x.length-1-link.to]
    if(Math.max(ax,bx)<left-67||Math.min(ax,bx)>right+67||Math.max(a.y,b.y)<top||Math.min(a.y,b.y)>bottom)continue
    const seed=run.index*3+next.index
    const {groups,singles}=splitDots(link.count,weight)
    const boarding=end-time<=dwell
    const visible=boarding?doorway(dwell-(end-time),false):doorway(time-start,true)
    ctx.globalAlpha=alpha*visible
    const dx=boarding?stationX(b,next,link.to):stationX(a,run,link.from)
    const dir=boarding?direction(b,next):direction(a,run)
    const dy=(boarding?b.y:a.y)+dir*(18+4*visible)
    const offset=3.5/Math.max(1,Math.hypot(bx-ax,b.y-a.y))
    ctx.beginPath()
    for(let j=0;j<groups+singles;j++){
      transferStep(transfer,j,time-start,end-start,seed)
      const {walk,reach,along,out}=transfer
      transferPath(ax,a.y,bx,b.y,walk,point)
      const angle=(seed+j)*2.39996,radius=Math.sqrt(j+1)*2.2
      const x=point[0]+Math.cos(angle)*radius-(b.y-a.y)*offset
      const y=point[1]+Math.sin(angle)*radius+(bx-ax)*offset
      dot(ctx,(dx+door(j)+along*.21)*(1-reach)+x*reach,
        (dy+dir*out*.16)*(1-reach)+y*reach,j<groups?1.56:.86)
    }
    ctx.fill();ctx.stroke()
  }
  ctx.restore()
}
