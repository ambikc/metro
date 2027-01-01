import {doorway,seatExchange,doorSide,platformFade,platformStep,transferStep} from './platform.ts'
import {openingActivity,neighborhood,stationTour} from './opening.ts'
import {demand} from './demand.ts'
import {flowHints} from './hover.ts'
import type {Arrival} from './exchanges.ts'
import {theme,gateColor,passengerColors} from './themes.ts'
import {palette,mapRailWidth} from './lanes.ts'
import {Application, Container, Graphics, Sprite, Texture} from 'pixi.js'
import {phase,ease,dwell,dotWeight,splitDots,type Day,type Run} from './engine.ts'
import {seats,trainScale,trainTargets,rideTraffic,platformDistance,carriagePose,carsAt} from './ride.ts'
import {networkTracks} from './tracks.ts'

function surface(width:number,height:number){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  return canvas.getContext('2d')!
}
function paper(){
  const c=surface(512,512)
  let seed=87
  function rand(){seed=Math.imul(seed,16807)>>>0;return seed/2**32}
  const img=c.createImageData(512,512)
  for(let i=0;i<img.data.length;i+=4){
    const v=216+rand()*39
    img.data.set([42,29,10,255-v],i)
  }
  c.putImageData(img,0,0)
  c.strokeStyle='#4d351922';c.lineWidth=.7
  for(let i=0;i<3500;i++){
    const x=rand()*512,y=rand()*512
    c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*5-2,y+rand()*4-2);c.stroke()
  }
  document.querySelector<HTMLElement>('#grain')!.style.backgroundImage='url('+c.canvas.toDataURL()+')'
}
function carriage(color:string,focused=false){
  const c=surface(200,96)
  c.fillStyle='#28180948';c.beginPath();c.roundRect(5,8,190,87,20);c.fill()
  c.fillStyle=color;c.beginPath();c.roundRect(2,1,192,88,19);c.fill()
  c.fillStyle='#fffcde99';c.beginPath();c.roundRect(11,8,173,72,12);c.fill()
  c.fillStyle='#fff8dfb0';c.fillRect(17,6,155,3)
  // Folded edge, recessed door thresholds and short end windows.
  c.fillStyle='#341f193b'
  c.fillRect(17,81,158,4)
  for(const x of [6,183]){
    c.beginPath();c.roundRect(x,26,6,37,3);c.fill()
  }
  for(const x of [33,141]){
    c.fillStyle='#fff9e1cf'
    c.fillRect(x,1,22,6);c.fillRect(x,82,22,6)
  }
  if(focused){
    c.strokeStyle='#302418';c.lineWidth=5
    c.beginPath();c.roundRect(4,3,188,85,17);c.stroke()
  }
  return Texture.from(c.canvas)
}

// Software WebGL rasterization is much slower than Pixi's Canvas backend
// for these overlapping sprites. Keep hardware rendering on WebGL.
function backend(){
  const requested=new URLSearchParams(location.search).get('renderer')
  if(requested==='canvas'||requested==='webgl')return requested
  const gl=document.createElement('canvas').getContext('webgl2',{failIfMajorPerformanceCaveat:true})
  if(!gl)return 'canvas'
  const debug=gl.getExtension('WEBGL_debug_renderer_info')
  const software=debug&&/SwiftShader|llvmpipe|software rasterizer/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return software?'canvas':'webgl'
}

export async function createScene(day:Day,runs:Run[],film?:{width:number,height:number}){
  paper()
  const national=day.lines[0].key.startsWith('ch')
  const app=new Application()
  await app.init({canvas:document.querySelector('canvas')!,width:film?.width??innerWidth,height:film?.height??innerHeight,
    // Avoid tessellating thousands of national station rings and flow
    // bands into GPU meshes. Rasterize the static backdrop once instead.
    preference:film||national?'canvas':backend(),
    antialias:true,background:theme.map,autoStart:false,autoDensity:true,resolution:film?2:Math.min(2,devicePixelRatio)})
  const world=new Container()
  app.stage.addChild(world)
  const tracks=networkTracks(day.lines)
  const paths=tracks.map(track=>track.p)
  const colors=day.lines.map(l=>palette[l.key])
  const dense=day.names.length>=100
  let weight=dotWeight(runs)
  // Keep a complete train inside even the shortest shuttle at far zoom.
  const stops=tracks.map(t=>t.stops.map(s=>({...t.pose(s),distance:s})))
  // Include platform activity on both sides of each 5-minute bucket.
  function buckets(list:Run[]){
    const slots:Run[][]=Array.from({length:288},()=>[])
    for(const run of list){
      const first=Math.max(0,Math.ceil((run.start-7)/5))
      const last=Math.min(287,Math.floor((run.start+(run.load.length-1)*run.step+2)/5))
      for(let i=first;i<=last;i++)slots[i].push(run)
    }
    return slots
  }
  function platform(r:Run,i:number){
    return stops[r.line][r.dir===1?i:r.load.length-1-i]
  }
  const passenger={along:0,out:0}
  const transfer={along:0,out:0,walk:0,reach:0}
  const platformCars:ReturnType<typeof carriagePose>[]=[]
  let platformUnit=0
  function positionPlatforms(u:number){
    if(platformUnit===u)return
    platformUnit=u
    tracks.forEach((t,l)=>t.stops.forEach((s,i)=>{
      const d=platformDistance(t,s,trainScale(t,u))
      if(d!==s||stops[l][i].distance!==s)
        Object.assign(stops[l][i],t.pose(d),{distance:d})
    }))
  }
  // Bucket by the whole wait, which can extend beyond the first train's
  // retirement. Each link appears once per bucket, even across a day change.
  function interchange(list:Run[]){
    type Leg={run:Run,next:Run,a:typeof stops[number][number],b:typeof stops[number][number],
      dir:number,nextDir:number,start:number,end:number,n:number,angle:number}
    const slots:Leg[][]=Array.from({length:288},()=>[])
    for(const r of list)for(const c of r.connections){
      const next=list[c.next]
      const start=r.start+r.step*c.from,end=next.start+next.step*c.to+dwell
      const leg={run:r,next,a:platform(r,c.from),b:platform(next,c.to),dir:r.dir,nextDir:next.dir,
        start,end,n:c.count,angle:(r.line*13+next.line)*2.39996}
      for(let i=Math.floor(start/5);i<=Math.floor(end/5)&&i<slots.length;i++)slots[i].push(leg)
    }
    return slots
  }
  let flow=demand(day,runs),flowHour=-1
  const {showFlow,clearFlow,flowAt,refresh}=flowHints(day,tracks,camera,()=>flow,()=>flowHour)
  let links=interchange(runs)
  let active=buckets(runs)
  function update(list:Run[]){
    clearFlow();follow(undefined);targets.reset();resetPan()
    runs=list
    flow=demand(day,runs);flowHour=-1
    links=interchange(runs)
    active=buckets(runs)
    weight=dotWeight(runs)
    trafficAtOpen=openingActivity(day,runs)
    tourFrame=stationTour(day,runs,stations)
    intro=undefined
  }
  // Several hundred regional services share a small carriage palette.
  function liveries(focused:boolean){
    const cache=new Map([...new Set(colors)].map(color=>[color,carriage(color,focused)]))
    return colors.map(color=>cache.get(color)!)
  }
  const bodies=liveries(false),marked=liveries(true)
  const targets=trainTargets()
  const traffic=rideTraffic(tracks)
  let rider:Run|undefined
  function follow(run:Run|undefined){
    rider=run
    if(run)resetPan()
  }
  // Keep the same map point under the pointer even after a cinematic zoom.
  // Project onto rail segments only if the drag would lose the entire map,
  // including on sparse networks with long diagonal gaps.
  let dx=0,dy=0,constrain=false
  let magnification=1,minScale=0,maxScale=Infinity
  function easePan(ratio:number){
    const next=magnification**ratio
    const weight=ratio*magnification/next
    dx*=weight;dy*=weight;magnification=next
  }
  function resetPan(){dx=dy=0;magnification=1;constrain=false}
  function zoomAt(factor:number,x:number,y:number){
    const old=world.scale.x
    const next=Math.min(maxScale,Math.max(minScale,old*factor))
    if(next===old)return
    magnification*=next/old
    // The map point under the cursor is pivot + screenOffset / scale.
    // Compensate in world units, keeping a followed train camera-locked.
    if(!rider){
      dx+=(x-world.x)*(1/old-1/next)
      dy+=(y-world.y)*(1/old-1/next)
      constrain=true
    }
  }
  function pan(x:number,y:number){
    dx-=x/world.scale.x;dy-=y/world.scale.y
    constrain=true
  }
  function limitDrag(x:number,y:number,w:number,h:number){
    let best=Infinity,mx=0,my=0
    for(const {p} of tracks){
      for(let i=1;i<p.length;i++){
        const ax=(p[i-1][0]-x)/w,ay=(p[i-1][1]-y)/h
        const vx=(p[i][0]-p[i-1][0])/w,vy=(p[i][1]-p[i-1][1])/h
        const t=Math.max(0,Math.min(1,-(ax*vx+ay*vy)/(vx*vx+vy*vy||1)))
        const px=ax+t*vx,py=ay+t*vy,d=px*px+py*py
        if(d<=.34**2)return
        if(d<best){best=d;mx=px;my=py}
      }
    }
    const fraction=1-.34/Math.sqrt(best)
    dx+=mx*w*fraction;dy+=my*h*fraction
  }
  function distanceAt(run:Run,i:number,travel:number,u:number){
    const {stops}=tracks[run.line]
    const index=run.dir===1?i:stops.length-1-i
    const a=stops[index],b=stops[index+run.dir]??a
    return platformDistance(tracks[run.line],a+(b-a)*travel,u)
  }
  const ink=surface(48,48)
  ink.fillStyle='#201a18';ink.beginPath();ink.ellipse(24,24,22,23,.27,0,7);ink.fill()
  const dot=Texture.from(ink.canvas)

  const gold=surface(48,48)
  gold.fillStyle='#77380c';gold.beginPath();gold.arc(24,24,23,0,7);gold.fill()
  gold.fillStyle='#ef9a16';gold.beginPath();gold.arc(24,24,17,0,7);gold.fill()
  const amber=Texture.from(gold.canvas)
  const textures=[dot,amber,...passengerColors.slice(2).map(color=>{
    const c=surface(48,48)
    c.fillStyle=color;c.beginPath();c.arc(24,24,22,0,2*Math.PI);c.fill()
    return Texture.from(c.canvas)
  })]
  const bands=new Graphics()
  const backdrop=new Container()
  world.addChild(backdrop)
  backdrop.addChild(bands)
  const rail=new Graphics()
  backdrop.addChild(rail)
  const bounds=tracks.map(({p})=>{
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
    for(const [x,y] of p){
      left=Math.min(left,x);right=Math.max(right,x)
      top=Math.min(top,y);bottom=Math.max(bottom,y)
    }
    return {left,top,right,bottom}
  })
  const left=Math.min(...bounds.map(b=>b.left)),top=Math.min(...bounds.map(b=>b.top))
  const width=Math.max(...bounds.map(b=>b.right))-left,height=Math.max(...bounds.map(b=>b.bottom))-top
  const midX=left+width/2,midY=top+height/2
  // Cache the primary platform independently of the moving train inset.
  const stations=new Array<ReturnType<typeof tracks[number]['pose']>>(day.names.length)
  const platforms=day.names.map(()=>[] as typeof stations)
  stops.forEach((line,k)=>line.forEach(({x,y,r},i)=>{
    const id=day.lines[k].ids[i]
    const point={x,y,r}
    stations[id]??=point
    platforms[id].push(point)
  }))
  const hubs=stations.flatMap((_,id)=>platforms[id].length>1?[id]:[])
  let visibleBox={left:-Infinity,right:Infinity,top:-Infinity,bottom:Infinity}
  let tourFrame=stationTour(day,runs,stations)
  let previousTheme=theme,unit=0,railWidth=0
  function drawMap(size:number,width:number){
    unit=size
    railWidth=width
    // A narrow strip of the map color keeps adjacent services distinct
    // even where their translucent passenger bands overlap.
    const casing=width*1.4
    rail.clear()
    bands.clear()
    const box=visibleBox
    const onMap=(x:number,y:number)=>x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom
    tracks.forEach(({p,indices},k)=>{
      const extent=bounds[k]
      if(extent.left>box.right||extent.right<box.left||extent.top>box.bottom||extent.bottom<box.top)return
      for(let i=0;i<indices.length-1;i++){
        const strength=flow.width(flowHour,k,i)
        if(!strength)continue
        bands.moveTo(...p[indices[i]])
        for(let j=indices[i]+1;j<=indices[i+1];j++)bands.lineTo(...p[j])
        bands.stroke({width:casing+width*5*strength,color:colors[k],alpha:.24,cap:'round',join:'round'})
      }
      const color=colors[k]
      function stripe(width:number,color:string){
        rail.moveTo(...p[0])
        for(let i=1;i<p.length;i++)rail.lineTo(...p[i])
        rail.stroke({width,color,cap:'round',join:'round'})
      }
      stripe(casing,theme.map)
      stripe(width,color)
      for(const j of indices){
        const [x,y]=p[j]
        if(onMap(x,y))rail.circle(x,y,31*size).fill(color).circle(x,y,17*size).fill(theme.map)
      }
    })
    for(const id of hubs){
      const {x,y}=stations[id]
      if(onMap(x,y))rail.circle(x,y,65*size).fill(theme.ink).circle(x,y,50*size).fill(theme.map)
    }
  }
  const cars=new Container(),people=new Container()
  world.addChild(cars,people)
  function pool(layer:Container){
    const sprites:Sprite[]=[]
    let used=0
    return {
      put(tex:Texture,x:number,y:number,w:number,h:number,r=0,alpha=1){
        if(!sprites[used]){
          const sp=new Sprite(tex);sp.anchor.set(.5)
          layer.addChild(sp);sprites.push(sp)
        }
        const sp=sprites[used++]
        sp.visible=true;sp.alpha=alpha;sp.texture=tex;sp.position.set(x,y);sp.rotation=r;sp.setSize(w,h)
      },
      finish(){for(let i=used;i<sprites.length&&sprites[i].visible;i++)sprites[i].visible=false;used=0}
    }
  }
  const fleet=pool(cars),crowd=pool(people)
  // In software mode avoid thousands of sprite transforms and texture
  // resamples. Reuse a compact buffer and draw directly over the Pixi map.
  const ctx=app.canvas.getContext('2d') as CanvasRenderingContext2D|null
  const marks:number[]=[]
  let used=0
  function layeredDot(x:number,y:number,size:number,alpha:number){
    fleet.put(dot,x,y,size,size,0,alpha)
  }
  function mark(x:number,y:number,size:number,alpha=1,color=0){
    if(!ctx){crowd.put(textures[color],x,y,size,size,0,alpha);return}
    marks[used++]=x;marks[used++]=y;marks[used++]=size
    marks[used++]=alpha;marks[used++]=color
  }
  function paintMarks(c:CanvasRenderingContext2D,scale:number,x:number,y:number){
    const dpi=app.renderer.resolution
    c.save()
    c.setTransform(scale*dpi,0,0,scale*dpi,x*dpi,y*dpi)
    c.fillStyle='#201a18'
    let alpha=1,color=0
    for(let i=0;i<used;i+=5){
      const x=marks[i],y=marks[i+1],d=marks[i+2]
      if(marks[i+3]!==alpha)c.globalAlpha=alpha=marks[i+3]
      if(marks[i+4]!==color){
        color=marks[i+4]
        c.fillStyle=passengerColors[color]
      }
      if((national||color<2)&&d*scale*dpi<1.5)c.fillRect(x-d*.41,y-d*.41,d*.82,d*.82)
      else{
        c.beginPath();c.arc(x,y,d*.46,0,7);c.fill()
        if(color===1){c.strokeStyle='#77380c';c.lineWidth=d*.11;c.stroke()}
      }
    }
    c.restore()
    used=0
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let trafficAtOpen=openingActivity(day,runs)
  let intro:ReturnType<typeof neighborhood>|undefined
  let flight:{from:{x:number,y:number,scale:number},start:number}|undefined
  function flyFrom(from:ReturnType<typeof camera>){flight={from,start:performance.now()}}
  function camera(){
    const scale=world.scale.x
    return {scale,x:world.x-world.pivot.x*scale,y:world.y-world.pivot.y*scale}
  }
  function draw(time:number,seconds:number,overview:boolean,selected=-1,view?:ReturnType<typeof camera>,arrival?:Arrival,stationAnchor?:{x:number,y:number}){
    const w=film?.width??innerWidth,h=film?.height??innerHeight
    if(app.screen.width!==w||app.screen.height!==h){
      app.renderer.resize(w,h)
      intro=undefined
      if(dx||dy)constrain=true
    }
    // Leave more room above the map for the period and source controls.
    const headroom=!!day.profile&&w>=800&&h>510
    // In portrait, the two rows of controls occupy more of the top than
    // the timeline does of the bottom. Keep the opening focus unchanged.
    const portrait=w<760&&h>w
    const fit=Math.min(w*.89/width,h*(portrait?.54:headroom?.58:h>510?.66:.54)/height)
    targets.reset()
    const riding=!view&&rider&&phase(rider,time)
    intro??=neighborhood(stations,trafficAtOpen,w,h,platforms)
    const frame=tourFrame(seconds,time,intro.focus)
    const cinema=!view&&!overview&&!riding&&selected<0
    const opening=cinema&&frame.opening
    const pullingBack=cinema&&frame.pullingBack
    const zoom=riding||selected>=0?1:cinema?frame.zoom:0
    const close=Math.min(w,h)/(riding?1800:1450)
    const detail=opening?intro.scale*(reduced?1:intro.factor):close
    // Reserve the full network for Overview. Keep nearby transfers tighter.
    const from=frame.firstLeg&&reduced?intro:stations[frame.from]
    const to=stations[frame.to]
    const distance=Math.hypot(to.x-from.x,to.y-from.y)
    const wide=Math.min(close*.7,Math.max(fit*2,Math.min(close*.32,Math.min(w,h)/Math.max(1,distance))))
    const base=cinema?wide:fit
    const automatic=base*(detail/base)**zoom
    minScale=riding?close*.5:Math.min(fit*.65,automatic)
    maxScale=Math.max(close*2,automatic)
    let scale=view?.scale??Math.max(minScale,Math.min(maxScale,automatic*magnification))
    if(!view)magnification=scale/automatic
    world.scale.set(scale)
    const overviewY=portrait?.53:headroom?.49:.46
    world.position.set(w/2,h*(riding?.42:overviewY+(.46-overviewY)*zoom))
    if(cinema)world.pivot.set(from.x+(to.x-from.x)*frame.travel,from.y+(to.y-from.y)*frame.travel)
    else world.pivot.set(midX,midY)
    if(selected>=0){
      const stop=stations[selected]
      // Shift the camera in world units so wheel zoom still follows the pointer.
      world.pivot.set(stop.x+(stationAnchor?(world.x-stationAnchor.x)/close:0),stop.y+(stationAnchor?(world.y-stationAnchor.y)/close:0))
    }
    if(constrain){
      limitDrag(world.pivot.x+dx,world.pivot.y+dy,w/scale,h/scale)
      constrain=false
    }
    if(dx||dy)world.pivot.set(world.pivot.x+dx,world.pivot.y+dy)
    if(view)world.pivot.set((world.x-view.x)/scale,(world.y-view.y)/scale)
    // Bound the opening carriage size on both dense metros and sparse
    // commuter lines. Blend back to the regular scale during the pullback.
    const normal=Math.max(1,Math.min(dense?2.8:5,(.18/scale)**.63),.019/scale)
    const blend=opening?zoom:0
    const startUnit=Math.min(.26/detail,Math.max(.125/detail,normal))
    const baseUnit=normal+(startUnit-normal)*blend
    const dotBoost=1+.65*ease((scale-.07)/.13)*(1-ease((scale-.22)/.22))
    const crowdScale=Math.max(dotBoost,.32*blend/(detail*baseUnit))
    positionPlatforms(baseUnit)
    if(rider&&riding){
      const u=trainScale(tracks[rider.line],baseUnit)
      const {x,y,r}=tracks[rider.line].pose(distanceAt(rider,riding.i,riding.travel,u))
      const side=rider.dir*30*u
      world.pivot.set(x-side*Math.sin(r),y+side*Math.cos(r))
    }
    if(flight){
      const t=(performance.now()-flight.start)/720
      if(!riding||t>=1)flight=undefined
      else{
        const a=flight.from,b=camera(),k=ease(t)
        scale=a.scale+(b.scale-a.scale)*k
        world.scale.set(scale)
        world.pivot.set((world.x-a.x-(b.x-a.x)*k)/scale,(world.y-a.y-(b.y-a.y)*k)/scale)
      }
    }
    // Scale down the station symbols in nationwide overviews so adjacent
    // regional stations remain distinguishable along densely served lines.
    const minSymbol=national?Math.min(.061,.019+scale*3):.061
    const size=2**(Math.round(Math.log2(Math.max(baseUnit,minSymbol/scale))*12)/12)
    if(previousTheme!==theme){
      app.renderer.background.color=theme.map
      previousTheme=theme
      unit=0
    }
    const stroke=mapRailWidth(size,scale)
    // Cache rails around the viewport instead of tessellating every line
    // in the country when the camera is following a single train.
    const x=world.pivot.x,y=world.pivot.y,rx=w/(2*scale),ry=h/(2*scale)
    const outside=x-rx<visibleBox.left||x+rx>visibleBox.right||y-ry<visibleBox.top||y+ry>visibleBox.bottom
    if(size!==unit||stroke!==railWidth||flowHour!==Math.floor(time/60)||outside){
      if(national)visibleBox={left:x-2*rx,right:x+2*rx,top:y-2*ry,bottom:y+2*ry}
      flowHour=Math.floor(time/60)
      drawMap(size,stroke)
      if(backdrop.isCachedAsTexture)backdrop.cacheAsTexture(false)
      if(national&&Math.max(width,height)*scale*app.renderer.resolution<3000){
        backdrop.cacheAsTexture({resolution:scale*app.renderer.resolution,antialias:true})
      }
    }
    const visibleRuns=active[Math.floor(time/5)]??runs
    const fleetView=traffic(riding?rider:undefined,visibleRuns,time,baseUnit,world.pivot.x,world.pivot.y,w/2/scale,h/2/scale)
    for(const [run,layout] of fleetView){
      const state=phase(run,time)
      if(!state)continue
      const alpha=state.opacity
      if(!alpha)continue
      const {i,elapsed}=state
      const {line}=run,{x,y}=layout
      const u=trainScale(tracks[line],baseUnit)
      if(arrival&&elapsed<dwell)arrival(run,i,world.x+(x-world.pivot.x)*scale,world.y+(y-world.pivot.y)*scale)
      const {from,to,mix}=seatExchange(run,i,elapsed,weight)
      const groups=Math.max(from.groups,to.groups),singles=Math.max(from.singles,to.singles)
      for(let car=0;car<6;car++){
        const pos=layout.cars[car]
        const onboard=layout.behind&(1<<car)&&(!national||10*u*scale>.5)?layeredDot:mark
        const {x:cx,y:cy,cos,sin}=pos
        fleet.put(run===rider?marked[line]:bodies[line],cx,cy,91*u,45*u,pos.r,alpha)
        if(alpha>.5)targets.add(run,world.x+(cx-world.pivot.x)*scale,world.y+(cy-world.pivot.y)*scale,
          48*u*scale,22.5*u*scale,cos,sin)
        for(let j=car;j<groups;j+=6){
          const amount=j>=from.groups?mix:j>=to.groups?1-mix:1
          if(!amount)continue
          const {x,y}=seats[j]
          const dx=(x*12.5*amount+Math.sign(x)*25*(1-amount))*u
          const dy=((y*10.6-3)*amount+run.dir*14*(1-amount))*u
          onboard(cx+dx*cos-dy*sin,cy+dx*sin+dy*cos,10*u,alpha*amount)
        }
        for(let j=car;j<singles;j+=6){
          const amount=j>=from.singles?mix:j>=to.singles?1-mix:1
          if(!amount)continue
          // Keep the row centered while the number of singles changes.
          const a=Math.ceil((from.singles-car)/6),b=Math.ceil((to.singles-car)/6)
          const column=Math.floor(j/6)
          const start=j>=from.singles?doorSide(j)*25:(column-(a-1)/2)*Math.min(10,70/a)
          const end=j>=to.singles?doorSide(j)*25:(column-(b-1)/2)*Math.min(10,70/b)
          const dx=(start+(end-start)*mix)*u
          const dy=(15.3*amount+run.dir*14*(1-amount))*u
          onboard(cx+dx*cos-dy*sin,cy+dx*sin+dy*cos,4.5*u,alpha*amount)
        }
      }
    }
    for(const run of visibleRuns){
      // Arrivals disperse as the next platform queue builds. At short
      // headways two adjacent stations may both be active for the same run.
      const u=trainScale(tracks[run.line],baseUnit)
      const tick=(time-run.start)/run.step
      for(let i=Math.ceil(tick-1.35/run.step);i<=Math.floor(tick+1.6/run.step);i++){
        if(i<0||i>=run.load.length)continue
        const dt=time-run.start-i*run.step
        if(dt < -1.6 || dt > 1.35)continue
        const dir=run.dir
        const pos=stops[run.line][dir===1?i:run.load.length-1-i]
        if(Math.abs(pos.x-world.pivot.x)>w/2/scale+900||Math.abs(pos.y-world.pivot.y)>h/2/scale+900)continue
        platformCars.length=0
        for(let exit=0;exit<2;exit++){
          if(exit?dt<0:dt>=dwell)continue
          // Linked transfers have their own continuous path.
          const gate=exit?run.off[i]-run.transferOff[i]:run.board[i]-run.transferOn[i]
          if(!gate)continue
          const {groups,singles}=splitDots(gate,weight)
          const visible=doorway(dt,!!exit)
          const alpha=platformFade(dt,!!exit)*visible
          const layout=fleetView.get(run)
          if(layout&&!platformCars.length){
            const parked=dt>=0&&dt<dwell?layout.cars:carsAt(tracks[run.line],pos.distance,dir,u)
            platformCars.push(...parked)
          }
          for(let j=0;j<groups+singles;j++){
            // Use the actual parked carriage on bends and at inset terminals.
            const k=j%6
            const car=platformCars[k]??=carriagePose(tracks[run.line],pos.distance+(k-2.5)*94*u,dir,u)
            platformStep(passenger,j,dt,!!exit,run.index*7+i)
            const dx=(doorSide(j)*25+passenger.along)*u
            const dy=dir*(6+14*visible+passenger.out)*u
            // At close zoom platform dots are enlarged for legibility.
            // Ease back to the seated size as they cross the threshold.
            const seated=j<groups?10:4.5
            const size=(seated+((j<groups?12:5.5)*crowdScale-seated)*visible)*u
            mark(car.x+dx*car.cos-dy*car.sin,car.y+dx*car.sin+dy*car.cos,size,alpha,gateColor(!!exit))
          }
        }
      }
    }
    // Connections between the same services follow one curved corridor
    // around the station. Small parties spread along it at different times.
    for(const {run,next,a,b,dir,nextDir,start,end,n,angle} of links[Math.floor(time/5)]??[]){
      if(time<start||time>=end)continue
      if(Math.abs(a.x-world.pivot.x)>w/2/scale+1500||Math.abs(a.y-world.pivot.y)>h/2/scale+1500)continue
      const {groups,singles}=splitDots(n,weight)
      const ua=trainScale(tracks[run.line],baseUnit),ub=trainScale(tracks[next.line],baseUnit)
      const ac=Math.cos(a.r),as=Math.sin(a.r),bc=Math.cos(b.r),bs=Math.sin(b.r)
      const ax=a.x-as*dir*150*ua,ay=a.y+ac*dir*150*ua
      const bx=b.x-bs*nextDir*126*ub,by=b.y+bc*nextDir*126*ub
      const normal=a.r+dir*Math.PI/2,delta=b.r+nextDir*Math.PI/2-normal
      const bearing=normal+.5*Math.atan2(Math.sin(delta),Math.cos(delta))+.55*Math.sin(angle)
      const radius=(ua+ub)*(124+21*Math.cos(angle))
      const cx=(a.x+b.x)*.5+radius*Math.cos(bearing),cy=(a.y+b.y)*.5+radius*Math.sin(bearing)
      const boarding=end-time<=dwell
      const cars=boarding?fleetView.get(next)?.cars:time-start<dwell?fleetView.get(run)?.cars:undefined
      const side=boarding?nextDir:dir
      const visible=boarding?doorway(dwell-(end-time),false):doorway(time-start,true)
      const seed=run.index*3+next.index
      for(let j=0;j<groups+singles;j++){
        transferStep(transfer,j,time-start,end-start,seed)
        const {walk:t,reach,along,out}=transfer
        const u=ua+(ub-ua)*t,s=1-t
        const theta=angle+j*2.4,rad=Math.sqrt(j+1)*12*u
        let x=s*s*ax+2*s*t*cx+t*t*bx+Math.cos(theta)*rad
        let y=s*s*ay+2*s*t*cy+t*t*by+Math.sin(theta)*rad
        if(reach<1){
          // Use the parked car's actual door on curves and inset terminals.
          const car=cars?.[j%6],c=car?.cos??(boarding?bc:ac),sn=car?.sin??(boarding?bs:as)
          const dx=(doorSide(j)*25+along+(car?0:(j%6-2.5)*94))*u
          const dy=side*(6+14*visible+out+(car?0:30))*u
          const doorX=(car?.x??(boarding?b.x:a.x))+dx*c-dy*sn
          const doorY=(car?.y??(boarding?b.y:a.y))+dx*sn+dy*c
          x=doorX+(x-doorX)*reach;y=doorY+(y-doorY)*reach
        }
        mark(x,y,(j<groups?13:6.5)*u*crowdScale,visible,1)
      }
    }
    fleet.finish();crowd.finish();app.render()
    refresh()
    if(ctx)paintMarks(ctx,scale,world.x-world.pivot.x*scale,world.y-world.pivot.y*scale)
    return {scale,x:world.x-world.pivot.x*scale,y:world.y-world.pivot.y*scale,r:scale*baseUnit,pullingBack,opening:opening&&zoom>.75}
  }
  return {draw,camera,paths,flowAt,showFlow,clearFlow,flyFrom,flying:()=>!!flight,stations,update,pan,zoomAt,easePan,resetPan,follow,hit:targets.hit}
}
