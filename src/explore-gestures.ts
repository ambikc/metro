import {wheelMotion} from './diagram.ts'
import type {Point} from './engine.ts'

type Actions={
  move:(dx:number,dy:number,zoom:number,x?:number,y?:number)=>void
  pick:(x:number,y:number)=>void
  hover:(x:number,y:number)=>void
  fit:()=>void
}

// Track a complete gesture so releasing the last finger after a pinch or
// drag never changes the station underneath it.
export function gestures(canvas:HTMLCanvasElement,actions:Actions){
  const pointers=new Map<number,Point>()
  const controls=document.createElement('div')
  controls.id='mapNavigation'
  const {move,fit,pick,hover}=actions
  function button(label:string,text:string,click:()=>void){
    const b=document.createElement('button')
    b.textContent=text;b.title=label;b.ariaLabel=label;b.onclick=click
    controls.append(b)
  }
  button('Zoom out','−',()=>move(0,0,1/1.4))
  button('Zoom in','+',()=>move(0,0,1.4))
  button('Fit network','Fit',fit)
  document.body.append(controls)
  canvas.tabIndex=0
  canvas.ariaLabel='Explore stations. Drag or use arrow keys to pan. Zoom with plus and minus. Home fits the network. Station controls are also in the feature panel.'
  let moved=false
  canvas.onpointerdown=e=>{
    if(e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,[e.clientX,e.clientY])
    moved=pointers.size>1
    hover(-100,-100)
  }
  canvas.onpointermove=e=>{
    const old=pointers.get(e.pointerId)
    const x=e.clientX,y=e.clientY
    if(!old){if(!pointers.size&&e.pointerType==='mouse')hover(x,y);return}
    const dx=x-old[0],dy=y-old[1]
    if(!moved&&Math.hypot(dx,dy)<5)return
    moved=true
    pointers.set(e.pointerId,[x,y])
    if(pointers.size===1)move(dx,dy,1)
    if(pointers.size===2){
      const [u,v]=Array.from(pointers.entries()).find(([id])=>id!==e.pointerId)![1]
      const distance=(a:number,b:number)=>Math.max(1,Math.hypot(u-a,v-b))
      move(dx/2,dy/2,distance(x,y)/distance(...old),(u+x)/2,(v+y)/2)
    }
  }
  canvas.onpointerup=e=>{
    if(pointers.delete(e.pointerId)&&!moved&&!pointers.size)pick(e.clientX,e.clientY)
  }
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{pointers.delete(e.pointerId);moved=true}
  canvas.onpointerleave=()=>hover(-100,-100)
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    const {pan,factor}=wheelMotion(e)
    move(-pan,0,factor,e.clientX,e.clientY)
  },{passive:false})
  canvas.onkeydown=e=>{
    const step:Record<string,()=>void>={
      '=':()=>move(0,0,1.3),'+':()=>move(0,0,1.3),'-':()=>move(0,0,1/1.3),Home:fit,
      ArrowRight:()=>move(-65,0,1),ArrowLeft:()=>move(65,0,1),
      ArrowUp:()=>move(0,65,1),ArrowDown:()=>move(0,-65,1)
    }
    if(Object.hasOwn(step,e.key)&&!e.ctrlKey&&!e.metaKey){e.preventDefault();step[e.key]()}
  }
  return controls
}
