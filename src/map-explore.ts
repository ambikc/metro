import type {Day,Point} from './engine.ts'
import {gestures} from './explore-gestures.ts'
import {theme,gateColor,passengerColors} from './themes.ts'
import {networkTracks} from './tracks.ts'
import {palette} from './lanes.ts'

type Position={x:number,y:number}
export type Camera=Position & {scale:number}
type River={a:number,b:number,points:Point[],color:string,width:number,direction:number}
type Segment={ids:number[],color:string}
type WatchFrame={time:number,phase:number,night:number,levels:number[],heartbeat:boolean}
type Lens={
  id:number,locked:boolean,inspect:(id:number,lock:boolean)=>void,maximum:number,
  board:Float64Array,exit:Float64Array,activity:Float64Array
}
export type Feature={
  lens?:Lens
  train?: (ctx:CanvasRenderingContext2D, path:(a:number,b:number)=>Point[])=>void
  cutaway?:{fold:()=>void,draw:(ctx:CanvasRenderingContext2D,w:number,h:number,phase:number)=>void}
  station?:number,time?:number,pin?:Position
  watch?:WatchFrame
  focus?:number[], origin?:number, targets?:number[], counts?:ArrayLike<number>, second?:ArrayLike<number>,
  route?:number[], step?:number, progress?:number, segments?:Segment[], fresh?:number[],
  rivers?:River[], edge?:number, pickEdge?:(id:number)=>void, pick?:(id:number)=>void,
  colors?:string[], transfers?:number[], caption?:string
}
export type ShowFeature=(feature:Feature)=>void

// The camera and overlay share the overview's metre coordinates. Keep the
// user's pan, playback time and selected station untouched while exploring.
export function mapTour(day:Day,stations:Position[],panel:HTMLElement,render:(view:Camera)=>void,initial:Camera){
  const canvas=document.createElement('canvas')
  canvas.id='featureLayer'

  const ctx=canvas.getContext('2d')!
  const caption=document.createElement('div')
  caption.id='mapCaption'
  document.body.append(canvas,caption)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let current=initial,from=initial,to=initial,frame=0,start=0,changed=0
  const tip=document.createElement('div')
  tip.id='mapStation'
  tip.hidden=true
  document.body.append(tip)
  let mode='',manual=false,hovered=-1,chosen=-1
  let labels:{id:number,x:number,y:number,half:number}[]=[]
  let feature:Feature={},visible=true,dirty=true,area={w:0,h:0}
  const links=new Map<number,Point[]>()
  const key=(a:number,b:number)=>a*stations.length+b
  const tracks=networkTracks(day.lines)
  function path(a:number,b:number){
    if(!links.size)for(const [k,line] of day.lines.entries()){
      const {p,indices}=tracks[k]
      for(let i=1;i<line.ids.length;i++){
        const u=line.ids[i-1],v=line.ids[i]
        const points=p.slice(indices[i-1],indices[i]+1)
        links.set(key(u,v),points)
        links.set(key(v,u),points.slice().reverse())
      }
    }
    return links.get(key(a,b))??[a,b].map((id):Point=>[stations[id].x,stations[id].y])
  }
  const screen=({x,y}:Position):Point=>[current.x+x*current.scale,current.y+y*current.scale]
  const point=(id:number)=>screen(stations[id])
  function fit(ids?:number[]){
    const box=panel.getBoundingClientRect()
    const side=box.width<innerWidth*.8
    area={w:side?box.left:innerWidth,h:side?innerHeight:box.top}
    const pts=ids?.length?ids.map(i=>stations[i]):stations
    const xx=pts.map(p=>p.x),yy=pts.map(p=>p.y)
    const x0=Math.min(...xx),x1=Math.max(...xx),y0=Math.min(...yy),y1=Math.max(...yy)
    const framing=panel.dataset.mode==='film'?.78:panel.dataset.mode?1:.9
    const scale=framing*Math.min(area.w*.78/Math.max(1700,x1-x0),area.h*.69/Math.max(1700,y1-y0))
    return {x:area.w/2-(x0+x1)*scale/2,y:area.h*.47-(y0+y1)*scale/2,scale}
  }
  function stationAt(x:number,y:number){
    let id=-1,best=14
    for(let i=0;i<stations.length;i++){
      const [u,v]=point(i),d=Math.hypot(x-u,y-v)
      if(d<best){best=d;id=i}
    }
    return labels.find(l=>Math.abs(x-l.x)<=l.half&&Math.abs(y-l.y+4)<9)?.id??id
  }
  function edgeAt(x:number,y:number){
    let best=10,index=-1
    feature.rivers?.forEach(({points},i)=>{
      for(let j=1;j<points.length;j++){
        const [u,v]=points[j-1],[a,b]=points[j]
        const dx=(a-u)*current.scale,dy=(b-v)*current.scale
        const px=x-current.x-u*current.scale,py=y-current.y-v*current.scale
        const part=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)))
        const d=Math.hypot(px-part*dx,py-part*dy)
        if(d<best){best=d;index=i}
      }
    })
    return index
  }
  // Work in map pixels until the final clipped projection. Only the lens
  // expands coordinates. The camera and ordinary pan/zoom stay untouched.
  let lensPointer:Point|undefined
  let magnification=2.25
  let lensGeometry:{x:number,y:number,cx:number,cy:number,radius:number}|undefined
  function inspect(lens:Lens,x:number,y:number,pin:boolean){
    if(x<0||y<0||x>area.w||y>area.h||lens.locked&&!pin)return
    const g=lensGeometry
    if(pin&&g&&Math.hypot(x-g.x,y-g.y)<g.radius){
      x=g.cx+(x-g.x)/magnification
      y=g.cy+(y-g.y)/magnification
    }else if(pin){
      const label=labels.find(l=>Math.abs(x-l.x)<=l.half&&Math.abs(y-l.y+4)<9)
      if(label){[x,y]=point(label.id)}
    }
    let nearest=-1,best=Infinity
    for(let i=0;i<stations.length;i++){
      const [u,v]=point(i)
      if(u<0||u>area.w||v<0||v>area.h)continue
      const d=(x-u)**2+(y-v)**2
      if(d<best){nearest=i;best=d}
    }
    if(nearest<0)return
    lensPointer=pin?undefined:[x,y]
    lens.inspect(nearest,pin)
    request()
  }
  function hover(x:number,y:number){
    if(feature.lens){
      tip.hidden=true
      canvas.style.cursor=feature.lens.locked?'pointer':'crosshair'
      inspect(feature.lens,x,y,false)
      return
    }
    hovered=feature.cutaway||x<0||y<0?-1:stationAt(x,y)
    canvas.style.cursor=hovered>=0?'pointer':'grab'
    tip.hidden=hovered<0
    if(hovered<0)return
    tip.textContent=day.english?.[hovered]||day.names[hovered]
    tip.style.left=Math.max(90,Math.min(area.w-90,x))+'px'
    tip.style.top=(y<45?y+20:y-40)+'px'
  }
  function move(dx:number,dy:number,zoom:number,x=area.w/2,y=area.h/2){
    hover(-100,-100)
    if(feature.cutaway){
      if(zoom<1)feature.cutaway.fold()
      return
    }
    lensPointer=undefined
    const min=fit().scale*.65
    const scale=Math.min(2,Math.max(min,current.scale*zoom))
    const factor=scale/current.scale
    current=to=from={scale,x:x+(current.x+dx-x)*factor,y:y+(current.y+dy-y)*factor}
    dirty=manual=true;start=-1000;request()
  }
  function pick(x:number,y:number){
    if(feature.cutaway)return
    if(feature.lens)return inspect(feature.lens,x,y,true)
    const id=stationAt(x,y)
    if(id>=0){
      chosen=feature.watch?.heartbeat&&chosen===id?-1:id;hover(-100,-100)
      if(feature.pick)feature.pick(id)
      else{
        const [a,b]=point(id)
        move(area.w/2-a,area.h*.45-b,1.5)
        caption.textContent=day.names[id]
      }
    }else if(feature.pickEdge){
      const index=edgeAt(x,y)
      if(index>=0)feature.pickEdge(index)
    }
    request()
  }
  const controls=gestures(canvas,{move,hover,pick,fit:()=>{
    if(feature.cutaway)return feature.cutaway.fold()
    lensPointer=undefined
    manual=true;from=current;to=fit();start=performance.now();dirty=true;request()
  }})
  function dot(p:Point,r:number,color:string){
    ctx.beginPath();ctx.arc(...p,r,0,2*Math.PI)
    ctx.fillStyle=color;ctx.fill()
    ctx.lineWidth=1.4;ctx.strokeStyle=theme.sheet;ctx.stroke()
  }
  function stroke(points:Point[],color:string,width:number){
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(...screen({x,y}))
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  // Draw on the existing geography. Stations pulse in proportion to modeled
  // boarding + alighting volumes. Each station has a stable phase offset.
  function atmosphere({levels,night,phase,heartbeat}:WatchFrame){
    const shade=heartbeat?1:night
    const dusk=ctx.createLinearGradient(0,0,0,area.h)
    dusk.addColorStop(0,'rgba(4,18,40,'+(.96*shade)+')')
    dusk.addColorStop(.65,'rgba(11,31,55,'+(.87*shade)+')')
    dusk.addColorStop(1,heartbeat?'#113e54f0':'rgba(185,88,49,'+(.6*night)+')')
    ctx.fillStyle=dusk
    ctx.fillRect(0,0,innerWidth,innerHeight)
    if(shade>0){
      ctx.globalAlpha=shade*.8
      for(const [i,tr] of tracks.entries())stroke(tr.p,palette[day.lines[i].key],1.65)
      ctx.globalAlpha=1
    }
    const hue=heartbeat?'#63ffe4':'#ffd379'
    for(let id=0;id<levels.length;id++){
      const volume=levels[id]
      if(!volume)continue
      const [x,y]=point(id)
      if(x< -50||x>area.w+50||y< -50||y>area.h+50)continue
      const wave=(phase*(heartbeat?.58:.36)+id*.618)%1
      const radius=1.1+volume*(heartbeat?9:6)
      ctx.fillStyle=night>.3?hue:theme.accent
      if(volume>.24){
        ctx.globalAlpha=.15*volume
        ctx.beginPath();ctx.arc(x,y,radius*2.4,0,2*Math.PI);ctx.fill()
      }
      ctx.globalAlpha=.22+.6*volume
      ctx.beginPath();ctx.arc(x,y,radius,0,2*Math.PI);ctx.fill()
      if(volume>.14){
        ctx.strokeStyle=ctx.fillStyle
        ctx.lineWidth=1+volume*1.6
        ctx.globalAlpha=(1-wave)*volume
        ctx.beginPath();ctx.arc(x,y,radius+wave*(6+volume*(heartbeat?35:19)),0,2*Math.PI);ctx.stroke()
      }
    }
    ctx.globalAlpha=1
  }
  let rails:Path2D[]|undefined
  function magnify(lens:Lens){
    const {w,h}=area
    const radius=Math.min(154,w*.44,h*.32)
    if(radius<12)return
    const {id,maximum,activity,board,exit}=lens
    const [sx,sy]=point(id)
    const [cx,cy]=lensPointer&&!lens.locked?lensPointer:[sx,sy]
    const x=Math.max(radius+5,Math.min(w-radius-5,cx))
    const y=Math.max(radius+6,Math.min(h-radius-54,cy))
    lensGeometry=undefined
    if(cx<0||cy<0||cx>w||cy>h)return
    lensGeometry={x,y,cx,cy,radius}
    // Tight inner-city stops should still separate on a narrow map.
    magnification=Math.min(8,Math.max(2.25,.018/current.scale))
    const scale=current.scale*magnification
    const on=passengerColors[gateColor(false)],off=passengerColors[gateColor(true)]
    ctx.save()
    ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2)
    ctx.shadowColor='#10183045';ctx.shadowBlur=17;ctx.shadowOffsetY=5
    ctx.fillStyle=theme.sheet;ctx.fill()
    ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0
    ctx.lineWidth=7;ctx.strokeStyle=theme.sheet;ctx.stroke()
    ctx.lineWidth=2;ctx.strokeStyle=theme.ink;ctx.stroke()
    ctx.clip()
    // Cache the real route curves once, including parallel shared services.
    rails??=tracks.map(track=>{
      const p=new Path2D()
      for(const [a,b] of track.p)p.lineTo(a,b)
      return p
    })
    ctx.save()
    ctx.translate(x+(current.x-cx)*magnification,y+(current.y-cy)*magnification)
    ctx.scale(scale,scale)
    ctx.globalAlpha=.67
    ctx.lineWidth=3/scale
    for(const [i,p] of rails.entries()){
      ctx.strokeStyle=palette[day.lines[i].key];ctx.stroke(p)
    }
    ctx.restore()
    function station(i:number){
      const u=x+(current.x+stations[i].x*current.scale-cx)*magnification
      const v=y+(current.y+stations[i].y*current.scale-cy)*magnification
      const n=activity[i],r=n?Math.max(2,Math.min(18,radius*.14)*Math.sqrt(n/maximum)):2
      if((x-u)**2+(y-v)**2>(radius+r+5)**2)return
      if(i===id){
        ctx.beginPath();ctx.arc(u,v,r+5,0,2*Math.PI)
        ctx.strokeStyle=theme.sheet;ctx.lineWidth=5;ctx.stroke()
        ctx.strokeStyle=theme.ink;ctx.lineWidth=1.8;ctx.stroke()
      }
      dot([u,v],r,n?on:theme.link)
      if(!exit[i])return
      ctx.beginPath();ctx.moveTo(u,v)
      ctx.arc(u,v,r,-Math.PI/2,Math.PI*(2*exit[i]/n-.5))
      ctx.closePath();ctx.fillStyle=off;ctx.fill()
    }
    for(let i=0;i<stations.length;i++)if(i!==id)station(i)
    station(id)
    const name=day.english?.[id]||day.names[id]
    const nearby=Math.hypot(sx-cx,sy-cy)*magnification<radius
    if(nearby&&radius>=100){
      ctx.textAlign='center'
      const width=radius*1.43,ty=y+(sy>cy?-.58:.58)*radius
      ctx.fillStyle=theme.ink
      ctx.beginPath();ctx.roundRect(x-width/2,ty-19,width,38,12);ctx.fill()
      ctx.fillStyle=theme.sheet
      ctx.font='600 12px system-ui';ctx.fillText(name,x,ty-4,width-12)
      ctx.font='11px system-ui'
      ctx.fillText(board[id].toLocaleString('en-US')+' in · '+exit[id].toLocaleString('en-US')+' out (est.)',x,ty+11,width-12)
    }
    ctx.restore()
  }
  function overlay(now:number){
    const {w,h}=area
    const ratio=Math.min(devicePixelRatio,2)
    if(canvas.width!==Math.round(innerWidth*ratio)||canvas.height!==Math.round(innerHeight*ratio)){
      canvas.width=Math.round(innerWidth*ratio);canvas.height=Math.round(innerHeight*ratio)
    }
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.clearRect(0,0,innerWidth,innerHeight)
    ctx.lineCap='round';ctx.lineJoin='round'
    const {origin,targets,counts,second,route,segments,fresh,rivers,edge}=feature
    const t=reduced.matches?1:Math.max(0,Math.min(1,(now-changed)/580))
    const motion=reduced.matches?0:now/46
    if(feature.cutaway){
      labels=[]
      feature.cutaway.draw(ctx,w,h,t*t*(3-2*t))
      caption.style.left=w/2+'px';caption.style.top=h-34+'px';caption.style.maxWidth=w*.94+'px'
      return
    }
    if(feature.watch)atmosphere(feature.watch)
    if(rivers){
      for(const r of rivers)stroke(r.points,r.color,r.width)
      const selected=rivers[edge!]
      if(selected){
        stroke(selected.points,theme.ink,selected.width+5)
        stroke(selected.points,selected.color,selected.width+1)
      }
      for(const r of rivers)if(r.direction&&r.width>=3){
        ctx.setLineDash([3,10]);ctx.lineDashOffset=-motion*r.direction
        stroke(r.points,'#fffaf0',Math.min(2.5,r.width*.39))
      }
      ctx.setLineDash([])
    }
    if(segments){
      for(const {ids,color} of segments)for(let i=1;i<ids.length;i++)stroke(path(ids[i-1],ids[i]),color,4)
      for(const id of fresh??[])dot(point(id),3+2*t,theme.ink)
    }
    if(route){
      for(let i=1;i<route.length;i++){
        const line=path(route[i-1],route[i])
        if(!feature.pin)stroke(line,theme.sheet,10)
        stroke(line,feature.colors?.[i-1]??theme.ink,feature.pin?2:6)
      }
      for(const id of route)dot(point(id),3.5,theme.ink)
      const i=feature.step??0
      const pts=i<route.length-1?path(route[i],route[i+1]):undefined
      let rider=point(route[i])
      if(pts){
        const v=(feature.progress??0)*(pts.length-1),j=Math.floor(v)
        const [a,b]=pts[j],[c,d]=pts[j+1]??pts[j]
        rider=screen({x:a+(c-a)*(v-j),y:b+(d-b)*(v-j)})
      }
      for(const id of feature.transfers??[]){
        dot(point(id),7,theme.ink)
        dot(point(id),3,theme.sheet)
      }
      for(const [index,id] of [route[0],route.at(-1)!].entries()){
        const [x,y]=point(id)
        dot([x,y],8,theme.ink)
        dot([x,y+19],10,theme.ink)
        ctx.fillStyle=theme.sheet;ctx.font='bold 12px system-ui';ctx.textAlign='center'
        ctx.fillText(index?'B':'A',x,y+23)
      }
      if(feature.train)feature.train(ctx,(a,b)=>path(a,b).map(([x,y])=>screen({x,y})))
      else dot(feature.pin?screen(feature.pin):rider,6,'#ed8710')
    }
    for(let id=0;id<stations.length;id++){
      const [x,y]=point(id)
      if(x<0||x>w||y<0||y>h||route?.includes(id))continue
      if(!feature.watch&&(rivers||route||segments||current.scale>.035))dot([x,y],rivers?3:2,theme.ink)
    }
    if(rivers&&edge!==undefined){
      for(const id of [rivers[edge].a,rivers[edge].b])dot(point(id),6,theme.ink)
    }
    if(chosen>=0&&!route&&!rivers&&origin===undefined){
      ctx.beginPath();ctx.arc(...point(chosen),13,0,Math.PI*2)
      ctx.strokeStyle=theme.ink;ctx.lineWidth=2;ctx.stroke()
    }
    if(counts){
      let peak=1
      for(let i=0;i<counts.length;i++)peak=Math.max(peak,Math.abs(counts[i]),second?.[i]??0)
      ctx.globalAlpha=.82
      for(let i=0;i<counts.length;i++){
        const [x,y]=point(i)
        const radius=(value:number)=>t*12*Math.sqrt(Math.abs(value)/peak)
        if(counts[i])dot([x-(second?4:0),y],radius(counts[i]),counts[i]<0?'#bd4726':'#008878')
        if(second?.[i])dot([x+4,y],radius(second[i]),'#d77a18')
      }
      ctx.globalAlpha=1
    }
    if(origin!==undefined){
      const [x,y]=point(origin)
      for(const id of targets??[]){
        const [a,b]=point(id)
        ctx.beginPath();ctx.moveTo(x,y)
        ctx.quadraticCurveTo((x+a)/2+(b-y)*.18,(b+y)/2+(x-a)*.18,a,b)
        ctx.strokeStyle=theme.ink;ctx.lineWidth=2;ctx.setLineDash([4,6]);ctx.lineDashOffset=-motion;ctx.stroke();ctx.setLineDash([])
      }
      dot([x,y],8,theme.ink)
      if(!reduced.matches){
        const wave=(now%1650)/1650
        ctx.beginPath();ctx.arc(x,y,10+20*wave,0,Math.PI*2)
        ctx.globalAlpha=1-wave;ctx.strokeStyle=theme.ink;ctx.stroke();ctx.globalAlpha=1
      }
    }
    labels=[]
    if(panel.dataset.mode==='film'){
      const wide=panel.dataset.filmFormat==='landscape'
      const half=wide?Math.min(w*.43,h*.7):Math.min(w*.42,h*.225)
      ctx.lineWidth=2;ctx.strokeStyle=theme.ink
      for(const dx of [-1,1])for(const dy of [-1,1]){
        const x=w/2+dx*half,y=h*.46+dy*half*(wide?9/16:16/9)
        ctx.beginPath();ctx.moveTo(x-dx*15,y);ctx.lineTo(x,y);ctx.lineTo(x,y-dy*15);ctx.stroke()
      }
    }else{
      const ids=origin===undefined?[]:[origin]
      if(route)ids.push(route[0],route.at(-1)!,...feature.transfers??[],route[feature.step??0])
      if(rivers&&edge!==undefined)ids.push(rivers[edge].a,rivers[edge].b)
      if(chosen>=0)ids.push(chosen)
      if(targets)ids.push(...targets)
      if(fresh)ids.push(...fresh)
      if(feature.focus)ids.push(...feature.focus)
      if(feature.watch)ids.push(hub)
      ids.push(...day.names.keys())
      const placed:number[][]=[]
      ctx.font='600 12px system-ui'
      ctx.textAlign='center';ctx.lineJoin='round';ctx.lineWidth=4
      if(feature.watch&&feature.watch.night>.3){
        ctx.strokeStyle='#16263d';ctx.fillStyle='#fffbf2'
      }else{ctx.strokeStyle=theme.map;ctx.fillStyle=theme.ink}
      for(const id of new Set(ids)){
        const [sx,sy]=point(id)
        if(sx<4||sx>w-4||sy<4||sy>h-50)continue
        const name=day.english?.[id]||day.names[id]
        const half=Math.min(90,ctx.measureText(name).width/2)
        const x=Math.max(half+8,Math.min(w-half-8,sx)),y=sy<36?sy+28:sy-17
        if(placed.some(([px,py,r])=>Math.abs(x-px)<half+r+12&&Math.abs(y-py)<24))continue
        placed.push([x,y,half]);labels.push({x,y,id,half})
        ctx.strokeText(name,x,y,180);ctx.fillText(name,x,y,180)
        if(placed.length>=(feature.watch?Math.max(3,w/160):Math.max(5,w/95)))break
      }
    }
    if(feature.lens)magnify(feature.lens)
    caption.style.left=w/2+'px';caption.style.top=h-34+'px'
    caption.style.maxWidth=w*.94+'px'
  }
  function animate(now:number){
    frame=0
    if(!visible)return
    const v=reduced.matches?1:Math.max(0,Math.min(1,(now-start)/740))
    const k=v*v*(3-2*v)
    if(dirty||current!==to){
      current=v===1?to:{scale:from.scale+(to.scale-from.scale)*k,x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k}
      if(feature.watch&&!feature.watch.heartbeat&&!manual&&!reduced.matches){
        // Two slow camera moves around the busiest station in the opening
        // window. End at the network scale and give control to any gesture.
        const f=feature.watch.phase/60
        const zoom=1+1.65*k*Math.cos(Math.PI*f*1.5)**4
        const anchor=stations[hub]
        current={scale:current.scale*zoom,x:current.x-anchor.x*current.scale*(zoom-1),
          y:current.y-anchor.y*current.scale*(zoom-1)}
      }
      render(current)
      dirty=false
    }
    overlay(now)
    if(!reduced.matches&&(v<1||now-changed<600||feature.origin!==undefined||feature.rivers))request()
  }
  function request(){if(!frame)frame=requestAnimationFrame(animate)}
  function reframe(){
    from=current;to=fit(feature.focus);start=performance.now()
    dirty=true;request()
  }
  let hub=0
  const show:ShowFeature=next=>{
    if(next.time!==undefined)dirty=true
    if(next.watch){
      if(!feature.watch){
        const levels=next.watch.levels
        hub=levels.indexOf(Math.max(...levels))
      }
      dirty=true
    }
    const same=(feature.rivers&&next.rivers)||(feature.route&&feature.route===next.route&&next.time===undefined)||
      (!!next.focus&&next.origin===feature.origin&&next.focus.join()===feature.focus?.join())
    const switched=mode!==panel.dataset.mode
    if(switched){
      mode=panel.dataset.mode??'';manual=false;chosen=-1;hover(-100,-100)
    }
    if(!!next.cutaway!==!!feature.cutaway){
      manual=false;hover(-100,-100)
      controls.hidden=!!next.cutaway
    }
    if(next.lens?.locked||!next.lens)lensPointer=undefined
    if(mode==='film'&&!same)manual=false
    if(next.lens&&next.focus!==feature.focus)manual=false
    if(!next.lens)lensGeometry=undefined
    feature=next
    if(!same||switched){
      changed=performance.now()
      if(!manual)reframe()
    }
    if(caption.textContent!==next.caption)caption.textContent=next.caption??''
    request()
  }
  function close(){
    visible=false;cancelAnimationFrame(frame)
    canvas.remove();caption.remove();controls.remove();tip.remove()
  }
  // Center the visible geographic crop in the full export canvas.
  function filmCamera(){
    const factor=Math.min(innerWidth/area.w,innerHeight/area.h)
    return {scale:to.scale*factor,x:innerWidth/2+(to.x-area.w/2)*factor,
      y:innerHeight/2+(to.y-area.h/2)*factor}
  }
  return {show,close,reframe,filmCamera,restoreCamera:()=>render(current),refresh:()=>{dirty=true;request()}}
}
