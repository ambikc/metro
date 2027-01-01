import {ease,phase,type Run} from './engine.ts'
import type {track} from './tracks.ts'

// Use the same 18 positions per car on both canvases. Fill the two sides
// first, then the aisle. Earlier dots stay in place as the load increases.
export const seats=Array.from({length:108},(_,j)=>{
  const car=j%6,k=Math.floor(j/6)
  const row=k<12?2*((k+car)%2)-1:0
  const column=((k<12?Math.floor(k/2):k-12)*5+car*3+(row+1)*2)%6
  return {x:column-2.5,y:row}
})

// Store the exact rendered car rectangles, including curves and opposing
// platform offsets. Use CSS pixels so taps work equally at every DPR.
type Target={run:Run,x:number,y:number,halfW:number,halfH:number,cos:number,sin:number}

export function trainTargets(){
  const pool:Target[]=[]
  let count=0

  function reset(){count=0}
  function add(run:Run,x:number,y:number,halfW:number,halfH:number,cos=1,sin=0){
    let t=pool[count++]
    if(!t){
      t={run,x,y,halfW,halfH,cos,sin}
      pool.push(t)
    }else{
      t.run=run;t.x=x;t.y=y;t.halfW=halfW;t.halfH=halfH;t.cos=cos;t.sin=sin
    }
  }
  function hit(x:number,y:number){
    let result:Run|undefined
    let best=Infinity
    // In a tie prefer the last car painted, not an obscured train.
    for(let j=count-1;j>=0;j--){
      const t=pool[j],dx=x-t.x,dy=y-t.y
      const along=Math.abs(dx*t.cos+dy*t.sin),across=Math.abs(dy*t.cos-dx*t.sin)
      const a=Math.max(0,along-t.halfW),b=Math.max(0,across-t.halfH)
      const distance=a*a+b*b
      if(distance<=100&&distance<best){
        result=t.run;best=distance
        if(distance===0)break
      }
    }
    return result
  }
  return {reset,add,hit}
}


type Track=ReturnType<typeof track>
// The point at a terminus represents the platform end. Move the entire
// consist inside the track, interpolating through short end sections so
// the train never freezes while the simulation still advances.
// A short shuttle should only limit the size of its own trains.
export function trainScale(t:Track,u:number){
  return Math.min(u,t.stops.at(-1)!/1200)
}

export function platformDistance(t:Track,d:number,u:number){
  const length=t.stops.at(-1)!
  const nearest=Math.min(d,length-d)
  const inset=292*u
  const span=Math.min(length/2,inset*2)
  if(nearest>=span)return d
  // Gradually release the inset, matching the main track speed at the join.
  const f=nearest/span
  const shift=inset*(1-f)**2*(1+f)
  return d<length/2?d+shift:d-shift
}

type Car={x:number,y:number,r:number,cos:number,sin:number}
type Fleet={x:number,y:number,cars:Car[],behind:number}

// Keep the projected body inside the terminal end plane on tight bends.
export function carriagePose(t:Track,d:number,dir:number,u:number){
  const {x,y,r}=t.pose(d,u)
  const cos=Math.cos(r),sin=Math.sin(r)
  const car={x:x-dir*30*u*sin,y:y+dir*30*u*cos,r,cos,sin}
  if(t.stops){
    const length=t.stops.at(-1)!
    if(Math.min(d,length-d)<120*u){
      const end=d<length/2?0:length
      const edge=t.pose(end)
      const nx=Math.cos(edge.r)*(end?-1:1),ny=Math.sin(edge.r)*(end?-1:1)
      const radius=u*(45.5*Math.abs(nx*cos+ny*sin)+22.5*Math.abs(ny*cos-nx*sin))
      const correction=Math.max(0,Math.max(radius,45.5*u)+u-(car.x-edge.x)*nx-(car.y-edge.y)*ny)
      car.x+=nx*correction;car.y+=ny*correction
    }
  }
  return car
}

// A bend shortens the inside track. Space adjacent cars along their
// common tangent by the sum of their projected half lengths. Work out
// from the middle coupler so the camera still follows the train centre.
export function carsAt(t:Track,s:number,dir:number,u:number){
  const cars:Car[]=[]
  for(let i=0;i<6;i++){
    cars.push(carriagePose(t,s+(i-2.5)*94*u,dir,u))
  }
  function spread(a:Car,b:Car,share:number){
    const x=a.cos+b.cos,y=a.sin+b.sin,len=Math.hypot(x,y)
    if(len<1e-6)return
    const nx=x/len,ny=y/len
    const need=(91*Math.abs(nx*a.cos+ny*a.sin)+45*Math.abs(ny*a.cos-nx*a.sin)+3)*u
    const extra=need-((b.x-a.x)*nx+(b.y-a.y)*ny)
    if(extra<=0)return
    a.x-=nx*extra*share;a.y-=ny*extra*share
    b.x+=nx*extra*(1-share);b.y+=ny*extra*(1-share)
  }
  // Anchor the end carriage when spreading on a curved platform.
  // Otherwise clearance corrections can push it beyond the bumper.
  const length=t.stops?.at(-1)??Infinity
  const edge=Math.min(s,length-s)
  const anchored=edge<420*u&&t.stops?cars.map(c=>({...c})):undefined
  if(anchored){
    if(s<length/2)for(let i=1;i<6;i++)spread(anchored[i-1],anchored[i],0)
    else for(let i=5;i>0;i--)spread(anchored[i-1],anchored[i],1)
    if(edge<=320*u)return anchored
  }
  spread(cars[2],cars[3],.5)
  spread(cars[1],cars[2],1);spread(cars[0],cars[1],1)
  spread(cars[3],cars[4],0);spread(cars[4],cars[5],0)
  if(anchored){
    const blend=ease((420-edge/u)/100)
    cars.forEach((car,i)=>{
      car.x+=(anchored[i].x-car.x)*blend
      car.y+=(anchored[i].y-car.y)*blend
    })
  }
  return cars
}

// Use the four axes of the two carriage rectangles. Padding includes the
// shadow and the last row of seats. This only chooses the drawing layer.
function intersects(a:Car,b:Car,u:number){
  const dx=(b.x-a.x)/u,dy=(b.y-a.y)/u
  if(Math.abs(dx)>110||Math.abs(dy)>110)return false
  const c=Math.abs(a.cos*b.cos+a.sin*b.sin),s=Math.abs(a.cos*b.sin-a.sin*b.cos)
  const along=Math.max(Math.abs(dx*a.cos+dy*a.sin),Math.abs(dx*b.cos+dy*b.sin))
  const across=Math.max(Math.abs(dy*a.cos-dx*a.sin),Math.abs(dy*b.cos-dx*b.sin))
  return along<=46*(1+c)+24*s+2&&across<=24*(1+c)+46*s+2
}

export function rideTraffic(tracks:Track[]){
  const fleet=new Map<Run,Fleet>()
  const order:Run[]=[]
  return function frame(rider:Run|undefined,visible:Run[],time:number,u:number,cx:number,cy:number,w:number,h:number){
    fleet.clear()
    order.length=0
    for(const run of visible)if(run!==rider)order.push(run)
    // Depth is fixed per line, independent of timing, bucket or camera.
    // The followed train always travels on the top layer.
    order.sort((a,b)=>a.line-b.line||a.dir-b.dir||a.index-b.index)
    if(rider)order.push(rider)
    for(const r of order){
      const state=phase(r,time)
      if(!state)continue
      const t=tracks[r.line],idx=r.dir===1?state.i:r.load.length-1-state.i
      const local=trainScale(t,u)
      const a=t.stops[idx],b=t.stops[idx+r.dir]??a,d=platformDistance(t,a+(b-a)*state.travel,local)
      const {x,y}=t.pose(d)
      const pad=Math.max(1200,400*local)
      if(r!==rider&&(Math.abs(cx-x)>w+pad||Math.abs(cy-y)>h+pad))continue
      const cars=carsAt(t,d,r.dir,local)
      // Keep all six cars. Flag only those whose seated passengers must be
      // painted before a crossing train instead of in the final dot batch.
      for(const prior of fleet.values()){
        if(Math.abs(prior.x-x)>850*u||Math.abs(prior.y-y)>850*u)continue
        for(let i=0;i<6;i++){
          if(prior.behind&(1<<i))continue
          for(const car of cars)if(intersects(prior.cars[i],car,u)){
            prior.behind|=1<<i
            break
          }
        }
      }
      fleet.set(r,{x,y,cars,behind:0})
    }
    return fleet
  }
}
