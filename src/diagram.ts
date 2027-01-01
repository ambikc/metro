import type {Arrival} from './exchanges.ts'
import {demand} from './demand.ts'
import {type Day,type Run,dotWeight} from './engine.ts'
import {plan,diagramRailWidth,type Stop} from './lanes.ts'
import {trainTargets} from './ride.ts'
import {drawTrains,transferPath,trainCenter} from './diagram-trains.ts'

import {theme} from './themes.ts'
const linear=(v:number)=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
const font=(px:number)=>'bold '+px+'px system-ui,sans-serif'

// Browsers report mouse wheels in pixels, lines or pages. Trackpad pinch
// normally arrives as a fine-grained Ctrl+wheel sequence.
export function wheelMotion(e:WheelEvent){
  const unit=e.deltaMode===1?16:e.deltaMode===2?innerHeight:1
  const x=unit*e.deltaX,y=unit*e.deltaY
  if(e.shiftKey||Math.abs(x)>Math.abs(y))return {pan:x||y,factor:1}
  const gain=(e.ctrlKey||e.metaKey) ? .01 : .0025
  return {pan:0,factor:Math.exp(clamp(-y*gain,-.65,.65))}
}

export function createDiagram(day:Day,runs:Run[],select:(id:number)=>void,paint:()=>void){
  let {sheet:paper,ink}=theme
  const {lanes,groups,connections,stops,left,right,height}=plan(day)
  const canvas=document.createElement('canvas')
  canvas.id='diagram'
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','Schematic routes. Drag or use arrow keys to pan, plus and minus to zoom. Use Stations to select a stop.')

  const c=canvas.getContext('2d')!
  const base=document.createElement('canvas')
  const b=base.getContext('2d')!
  let w=0,h=0,dpi=1,gutter=0,top=0,dirty=true,fit=false
  let autoFrame=true
  let cx=0,cy=height/2-100,z=1,initial=true,weight=dotWeight(runs)
  let flow=demand(day,runs),flowHour=-1
  let selected=-1,labels=true,hidden=false
  const targets=trainTargets()
  let rider:Run|undefined,rideCallback:((r:Run)=>void)|undefined
  let previous:{cx:number,cy:number,z:number,fit:boolean}|undefined
  let rideResize=false
  function onRide(callback:(r:Run)=>void){rideCallback=callback}
  function target(run:Run,px:number,py:number){targets.add(run,x(px),top+y(py),65*z,7*z)}
  function hit(px:number,py:number){
    if(px>=gutter&&px<=w&&py>=top&&py<=top+h)return targets.hit(px,py)
  }
  function follow(run:Run|undefined){
    if(rider===run)return
    if(run){
      if(!rider&&w)previous={cx,cy,z,fit}
      fit=false
      z=w&&w<600?1.22:1.65
    }else if(previous){
      ;({cx,cy,z,fit}=previous)
      previous=undefined
    }
    rider=run
    rideResize=true
  }
  const positions:{x:number,y:number,id:number,width:number,height:number}[]=[]
  const scroll=document.createElement('input')
  scroll.id='travel';scroll.type='range';scroll.max='1000'
  scroll.setAttribute('aria-label','Pan across routes')
  function active(on:boolean){
    if(on===canvas.isConnected)return
    if(on){
      document.querySelector('main')!.append(canvas)
      document.querySelector('#scroll')!.append(scroll)
    }else{
      canvas.remove();scroll.remove()
    }
  }
  // A national network has hundreds of rows. Fit columns independently
  // when a uniform scale would compress the entire diagram into a ribbon.
  const columnScale=()=>fit&&z<.07?Math.min(.18,(w-gutter)/(right-left)):z
  const x=(n:number)=>(w+gutter)/2+(n-cx)*columnScale()
  const y=(n:number)=>h/2+(n-cy)*z
  function bounds(){
    if(fit)z=Math.min(1,(w-gutter)/(right-left),h/height)
    const width=(w-gutter)/z
    cx=fit||width>=right-left?(right+left)/2:clamp(cx,left+width/2,right-width/2)
    cy=fit||h/z>=height?height/2-100:clamp(cy,-100+h/z/2,height-100-h/z/2)
    scroll.disabled=!!rider||fit||width>=right-left
    scroll.value=scroll.disabled?'500':String(Math.round(1000*(cx-left-width/2)/(right-left-width)))
    dirty=true
  }
  function resize(){
    const box=(tag:string)=>document.querySelector(tag)!.getBoundingClientRect()
    top=hidden?0:Math.ceil(Math.max(box('header').bottom,box('aside').bottom)+8)
    const card=document.querySelector('article')!
    const floor=hidden?innerHeight:Math.min(box('footer').top,card.hidden?innerHeight:box('article').top)-6
    w=innerWidth;h=Math.max(48,Math.floor(floor-top))
    gutter=w<600||h<180?76:116
    if(initial)autoFrame=true
    if(autoFrame&&!rider&&!fit&&selected<0){
      // Keep whole rows in the first view, including when rotating a phone.
      // Odd row counts center a track, even counts center the gap between tracks.
      const rows=clamp(Math.floor(h/100),1,Math.min(4,lanes.length))
      z=clamp(h/(rows*200),.5,w<600?.6:.78)
      const first=Math.floor((lanes.length-rows)/2)
      cy=(first+(rows-1)/2)*200-(rows===1?18:10)
    }
    if(initial){
      initial=false
      if(rider){
        previous={cx,cy,z,fit}
        z=w<600?1.22:1.65
      }
    }
    rideResize=false
    dpi=Math.min(2,devicePixelRatio)
    canvas.style.top=top+'px'
    canvas.style.height=h+'px'
    for(const surface of [canvas,base]){
      surface.width=Math.round(w*dpi);surface.height=Math.round(h*dpi)
    }
    bounds()
  }
  function zoom(factor:number,px=(w+gutter)/2,py=h/2){
    autoFrame=false
    const next=clamp(z*factor,Math.min(.45,(w-gutter)/(right-left)),2.4)
    cx+=(px-(w+gutter)/2)*(1/columnScale()-1/next)
    cy+=(py-h/2)*(1/z-1/next)
    z=next;fit=false;bounds()
    if(!rider)document.querySelector('#camera')!.textContent='Fit'
    paint()
  }
  function pan(dx:number,dy:number){
    if(fit||rider)return
    autoFrame=false
    cx+=dx/z;cy+=dy/z;bounds();paint()
  }
  function focus(id:number){
    selected=id
    if(id>=0){
      autoFrame=false
      initial=false
      const [s]=groups[id].slice().sort((a,b)=>Math.abs(a.y-cy)-Math.abs(b.y-cy))
      fit=false;z=Math.max(.95,z);cx=s.x;cy=s.y
    }
    resize()
  }
  function toggleFit(){
    fit=!fit
    if(!fit){cx=0;initial=true;resize();return}
    bounds()
  }
  function point(s:Stop){
    if(x(s.x)<gutter-20||x(s.x)>w+20||y(s.y)<-20||y(s.y)>h+20)return
    const hub=groups[s.id].length>1
    const lane=lanes[s.line]
    const radius=clamp(z*(hub?10:7),2,16)
    // A perpendicular cap identifies the end of this service row. A shared
    // station keeps its interchange ring even when one service ends there.
    if(z>=.35&&(s.x===lane.x[0]||s.x===lane.x.at(-1))){
      const end=x(s.x)+Math.sign(s.x-(lane.x[0]+lane.x.at(-1)!)/2)*(radius+4*z)
      b.beginPath();b.moveTo(end,y(s.y)-radius*1.5);b.lineTo(end,y(s.y)+radius*1.5)
      b.strokeStyle=lane.color;b.lineWidth=clamp(z*4,2,6);b.stroke()
    }
    b.beginPath();b.arc(x(s.x),y(s.y),radius,0,Math.PI*2)
    b.fillStyle=paper;b.fill()
    b.strokeStyle=hub?ink:lanes[s.line].color;b.lineWidth=clamp(z*3,1,5);b.stroke()
    if(hub||s.id===selected){
      b.beginPath();b.arc(x(s.x),y(s.y),radius*.45,0,Math.PI*2)
      b.fillStyle=s.id===selected?'#d86d1e':lanes[s.line].color;b.fill()
    }
  }
  function title(s:Stop){
    const px=x(s.x),py=y(s.y),size=clamp(17*z,11,22)
    if(px<gutter||px>w||py<0||py>h)return
    b.font=font(size)
    const name=day.names[s.id]
    const lines:string[]=[]
    for(const word of name.split(' ')){
      const last=lines.at(-1)
      if(last&&b.measureText(last+' '+word).width<156*z)lines[lines.length-1]+=' '+word
      else lines.push(word)
    }
    // Wrap long official names without squeezing all remaining words into
    // one line. Leave the adjacent service row clear at small zoom levels.
    const maxLines=clamp(Math.floor((140*z-8)/(size+2)),2,4)
    if(lines.length>maxLines)lines.splice(maxLines-1,Infinity,lines.slice(maxLines-1).join(' '))
    const width=Math.min(160*z,Math.max(...lines.map(l=>b.measureText(l).width)))+8
    const height=(size+2)*lines.length+4
    const bottom=py-Math.max(12,(h<80?30:48)*z)
    if(width<24||bottom<height||px-width/2<gutter||px+width/2>w)return
    if(z<.5&&(lines.length>1||b.measureText(name).width>160*z))return
    b.fillStyle=paper;b.fillRect(px-width/2,bottom-height,width,height)
    b.textAlign='center';b.textBaseline='middle'
    b.fillStyle=s.id===selected?theme.accent:ink
    lines.forEach((l,i)=>b.fillText(l,px,bottom-height+2+(size+2)*(i+.5),width-8))
    positions.push({x:px,y:bottom-height/2,width,height,id:s.id})
  }
  function background(){
    dirty=false
    positions.length=0
    b.setTransform(dpi,0,0,dpi,0,0)
    b.fillStyle=paper;b.fillRect(0,0,w,h)
    b.save();b.beginPath();b.rect(gutter,0,w-gutter,h);b.clip()
    b.lineCap='round';b.lineJoin='round'
    b.strokeStyle=theme.guide;b.lineWidth=1
    for(let i=Math.ceil(left/176);i<=right/176;i++){
      b.beginPath();b.moveTo(x(i*176),0);b.lineTo(x(i*176),h);b.stroke()
    }
    const compact=z<.07
    const inView=(s:Stop)=>x(s.x)>=gutter&&x(s.x)<=w&&y(s.y)>=0&&y(s.y)<=h
    for(const [a,d] of connections){
      if(lanes.length>50&&selected!==a.id&&(compact||!inView(a)&&!inView(d)))continue
      b.beginPath()
      for(let i=0;i<=48;i++){
        const [px,py]=transferPath(a.x,a.y,d.x,d.y,i/48)
        b.lineTo(x(px),y(py))
      }
      b.strokeStyle=selected===a.id?'#df9429':theme.link
      b.lineWidth=clamp(5*z,1,9);b.stroke()
    }
    const rail=compact?Math.min(2,120*z):diagramRailWidth(z),casing=compact?rail:rail+clamp(4*z,2,5)
    b.globalAlpha=.24
    if(!compact)lanes.forEach((lane,k)=>{
      if(y(lane.y)<-32||y(lane.y)>h+32)return
      b.strokeStyle=lane.color
      for(let i=0;i<lane.x.length-1;i++){
        const strength=flow.width(flowHour,k,i)
        if(!strength)continue
        b.beginPath();b.moveTo(x(lane.x[i]),y(lane.y));b.lineTo(x(lane.x[i+1]),y(lane.y))
        b.lineWidth=casing+clamp(19*z,5,27)*strength
        b.stroke()
      }
    })
    b.globalAlpha=1
    for(const lane of lanes){
      if(y(lane.y)<-10||y(lane.y)>h+10)continue
      b.beginPath();b.moveTo(x(lane.x[0]),y(lane.y));b.lineTo(x(lane.x.at(-1)!),y(lane.y))
      b.lineWidth=casing;b.strokeStyle=paper;b.stroke()
      b.lineWidth=rail;b.strokeStyle=lane.color;b.stroke()
    }
    if(compact){b.restore();return}
    for(const s of stops)point(s)
    if(labels)for(const s of stops)title(s)
    b.restore()
    b.textAlign='center';b.textBaseline='middle'
    const small=gutter<100
    for(const lane of lanes){
      const track=y(lane.y)
      if(track<0||track>h)continue
      // Retain the full badge for a visible track without drawing fragments
      // from rows just outside the frame while panning or following a train.
      const bw=gutter-12,bh=Math.min(small?24:30,155*z)
      const cy=clamp(track,bh/2+1,h-bh/2-1)
      b.fillStyle=lane.color;b.strokeStyle=lane.color;b.lineWidth=2
      b.beginPath();b.roundRect(6,cy-bh/2,bw,bh,bh/2);b.fill();b.stroke()
      // Choose the higher-contrast ink for each sRGB line badge.
      const rgb=parseInt(lane.color.slice(1),16)
      const light=.2126*linear(rgb>>16)+.7152*linear(rgb>>8&255)+.0722*linear(rgb&255)>.179
      b.fillStyle=light?'#000':'#fff';b.font=font(Math.min(small?11:14,bh*.6))
      b.fillText(lane.title,gutter/2,cy,bw-9)
    }
  }
  function draw(time:number,show:boolean,clean:boolean,arrival?:Arrival){
    if(paper!==theme.sheet){paper=theme.sheet;ink=theme.ink;dirty=true}
    if(show!==labels){labels=show;dirty=true}
    if(clean!==hidden||!w||rideResize){hidden=clean;resize()}
    targets.reset()
    if(rider){
      const p=trainCenter(lanes[rider.line],rider,time)
      if(p&&(cx!==p.x||cy!==p.y)){
        cx=p.x;cy=p.y;dirty=true
      }
    }
    if(flowHour!==Math.floor(time/60)){flowHour=Math.floor(time/60);dirty=true}
    if(dirty)background()
    c.setTransform(1,0,0,1,0,0);c.drawImage(base,0,0)
    c.save();c.beginPath();c.rect(gutter*dpi,0,(w-gutter)*dpi,h*dpi);c.clip()
    c.setTransform(dpi*columnScale(),0,0,dpi*z,x(0)*dpi,y(0)*dpi)
    drawTrains(c,day,runs,time,weight,lanes,target,rider,arrival?(run,i,px,py)=>{
      if(x(px)>=gutter&&x(px)<=w&&y(py)>=0&&y(py)<=h)arrival(run,i,x(px),top+y(py))
    }:undefined)
    c.restore()
    // Keep moving transfers underneath station lettering.
    for(const l of positions){
      const left=Math.floor((l.x-l.width/2)*dpi),top=Math.floor((l.y-l.height/2)*dpi)
      const width=Math.ceil(l.width*dpi)+1,height=Math.ceil(l.height*dpi)+1
      c.drawImage(base,left,top,width,height,left,top,width,height)
    }
  }
  const pointers=new Map<number,{x:number,y:number}>()
  let dragged=false,distance=0,tapped:Run|undefined
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    tapped=hit(e.clientX,e.clientY)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});dragged=pointers.size>1
    if(dragged)distance=separation()
  }
  function separation(){
    const [a,b]=pointers.values()
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  canvas.onpointermove=e=>{
    const p=pointers.get(e.pointerId)
    if(!p)return
    const dx=p.x-e.clientX,dy=p.y-e.clientY
    if(!dragged&&Math.hypot(dx,dy)<4)return
    p.x=e.clientX;p.y=e.clientY;dragged=true
    if(pointers.size>=2){
      const next=separation()
      const [a,b]=pointers.values()
      zoom(next/distance,(a.x+b.x+dx)/2,(a.y+b.y+dy)/2-top)
      pan(dx/2,dy/2)
      distance=next
    }else pan(dx,dy)
  }
  canvas.onpointercancel=e=>{pointers.delete(e.pointerId);dragged=true}
  canvas.onpointerup=e=>{
    pointers.delete(e.pointerId)
    if(dragged||hidden)return
    const px=e.clientX,py=e.clientY-top
    if(px<gutter)return
    if(tapped&&rideCallback){rideCallback(tapped);return}
    const label=positions.find(l=>Math.abs(l.x-px)<l.width/2&&Math.abs(l.y-py)<l.height/2)
    const stop=stops.find(s=>Math.abs(x(s.x)-px)<Math.min(17,85*columnScale())&&Math.abs(y(s.y)-py)<Math.min(21,96*z))
    if(label||stop)select((label??stop)!.id)
  }
  canvas.onwheel=e=>{
    e.preventDefault()
    const motion=wheelMotion(e)
    if(motion.pan)pan(motion.pan,0)
    else if(motion.factor!==1)zoom(motion.factor,e.clientX,e.clientY-top)
  }
  canvas.onkeydown=e=>{
    const step:Record<string,number[]>={ArrowLeft:[-120,0],ArrowRight:[120,0],ArrowUp:[0,-100],ArrowDown:[0,100]}
    if(step[e.key]){e.preventDefault();pan(step[e.key][0],step[e.key][1])}
    if(e.key==='+'||e.key==='=')zoom(1.25)
    if(e.key==='-')zoom(.8)
  }
  scroll.oninput=()=>{autoFrame=false;cx=left+(w-gutter)/z/2+Number(scroll.value)/1000*(right-left-(w-gutter)/z);bounds();paint()}
  return {active,draw,resize,focus,toggleFit,zoom,follow,hit,onRide,isFit:()=>fit,
    update(list:Run[]){follow(undefined);targets.reset();runs=list;weight=dotWeight(list);flow=demand(day,list);dirty=true}}
}
