import {ease,type Day,type Point,type Run} from './engine.ts'
import {journey,suggestions} from './stories.ts'
import {credits} from './clip.ts'
import {sources} from './profiles.ts'
import {isIndiaModel,modelDates} from './india-model.ts'
import {track} from './tracks.ts'
import {palette} from './lanes.ts'
import {theme} from './themes.ts'
import {element,selectField,type Choice} from './insights/controls.ts'
import type {ShowFeature} from './map-explore.ts'

const seconds=8
export function postcardFrame(ids:number[],fraction:number){
  // Hold both endpoints long enough to read the caption.
  const position=ease((fraction-.07)/.86)*(ids.length-1)
  const step=Math.min(ids.length-1,Math.floor(position))
  return {step,progress:position-step}
}

export function postcardRoute(day:Day,ids:number[]){
  const {legs}=journey(day,ids)
  const tracks=day.lines.map(track)
  const colors:string[]=[],edges:Point[][]=[]
  const transfers=legs.slice(1).map(leg=>ids[leg.start])
  for(const {line,start,end} of legs){
    const {p,indices}=tracks[line],service=day.lines[line]
    for(let i=start;i<end;i++){
      const a=indices[service.ids.indexOf(ids[i])],b=indices[service.ids.indexOf(ids[i+1])]
      edges.push(a<b?p.slice(a,b+1):p.slice(b,a+1).reverse())
      colors.push(palette[service.key])
    }
  }
  return {tracks,edges,colors,transfers}
}

function illustration(canvas:HTMLCanvasElement,day:Day,city:string,title:string,ids:number[]){
  const {tracks,edges,colors,transfers}=postcardRoute(day,ids)
  const name=(id:number)=>day.english?.[id]||day.names[id]
  const source=sources[city]?.estimate?.credits??(sources[city]?[sources[city].credit]:credits[city][2])
  const notes=[...source,'Adapted route · metro.ambarish.io/?city='+city+' · Data & method']
  const stamp=day.period||day.profile||(day.date==='model-2026-12'?'December 2026 · Fully modeled':day.date)
  const points=edges.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys)
  const scale=Math.min(854/Math.max(1,r-l),398/Math.max(1,b-t))
  const at=([x,y]:Point):Point=>[540+(x-(l+r)/2)*scale,493+(y-(t+b)/2)*scale]
  const path=edges.map(e=>e.map(at))
  // The surrounding network and printed matter are constant for a given pair.
  const base=document.createElement('canvas')
  base.width=base.height=1080
  const {ink,sheet,accent,guide,map}=theme
  const c=base.getContext('2d')!
  c.lineCap='round';c.lineJoin='round'
  function label(text:string,x:number,y:number,size:number,max=940,color=ink,font='600 '+size+'px system-ui'){
    c.fillStyle=color;c.font=font;c.fillText(text,x,y,max)
  }
  function circle(x:number,y:number,r:number,color:string){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
  }
  function stroke(pts:Point[],color:string,width:number){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath()
    for(const p of pts)c.lineTo(...p)
    c.stroke()
  }
  c.fillStyle=sheet;c.fillRect(0,0,1080,1080)
  label('M E T R O   I N   M O T I O N     /     '+title.toUpperCase(),62,66,23,760,accent)
  for(const [index,id] of [ids[0],ids.at(-1)!].entries()){
    const y=132+index*78
    circle(83,y-8,22,index?colors.at(-1)!:colors[0])
    circle(83,y-8,15,sheet)
    label(index?'B':'A',76,y,21)
    label(name(id),126,y+10,64,732,ink,'64px Georgia,serif')
  }
  c.save();c.translate(951,132);c.rotate(.13)
  c.lineWidth=4;c.strokeStyle=accent
  c.setLineDash([4,8]);c.beginPath();c.arc(0,0,81,0,Math.PI*2);c.stroke()
  c.setLineDash([]);c.beginPath();c.arc(0,0,70,0,Math.PI*2);c.stroke()
  c.textAlign='center'
  label(String(ids.length),0,10,54,110,accent)
  label('STOPS',0,38,20,94,accent)
  c.restore()
  c.save();c.beginPath();c.roundRect(52,252,976,482,38);c.clip()
  c.fillStyle=map;c.fillRect(52,252,976,482)
  for(const {p} of tracks)stroke(p.map(at),guide,5)
  for(const p of path){stroke(p,sheet,24);stroke(p,ink,7)}
  c.restore()
  label(stamp+(city==='switzerland'?'   /   Modeled timing':day.period||sources[city]?.estimate?'   /   Estimated flows and timing':'   /   Modeled route and timing'),62,881,24,952,accent)
  notes.forEach((note,i)=>label(note,62,925+29*i,22,952,ink,'22px system-ui'))
  const output=canvas.getContext('2d',{alpha:false})!
  output.lineCap='round';output.lineJoin='round'
  const stops=[...path.map(p=>p[0]),path.at(-1)!.at(-1)!]
  function draw(fraction:number){
    const {step,progress}=postcardFrame(ids,fraction)
    output.drawImage(base,0,0)
    let rider=stops[step]
    for(let i=0;i<path.length&&i<=step;i++){
      const pts=path[i]
      output.beginPath()
      if(i<step)for(const p of pts)output.lineTo(...p)
      else{
        const n=progress*(pts.length-1),j=Math.floor(n),f=n-j
        for(let k=0;k<=j;k++)output.lineTo(...pts[k])
        const [x,y]=pts[j],[u,v]=pts[j+1]??pts[j]
        rider=[x+(u-x)*f,y+(v-y)*f];output.lineTo(...rider)
      }
      output.strokeStyle=colors[i];output.lineWidth=15;output.stroke()
    }
    function dot(p:Point,r:number,color:string){
      output.fillStyle=color;output.beginPath();output.arc(...p,r,0,2*Math.PI);output.fill()
    }
    stops.forEach((p,i)=>{
      const end=!i||i===ids.length-1
      const radius=end?24:transfers.includes(ids[i])?15:8
      dot(p,radius,ink);dot(p,radius-4,sheet)
      if(end){
        output.fillStyle=ink;output.font='bold 24px system-ui'
        output.fillText(i?'B':'A',p[0]-9,p[1]+8)
      }
    })
    const pulse=9+5*Math.sin(fraction*Math.PI*16)
    dot(rider,27+pulse,'#ffa92955')
    if(step>0&&step<ids.length-1||progress>0){
      dot(rider,19,ink);dot(rider,14,'#ffa929')
    }
    output.fillStyle=ink;output.font='500 40px system-ui'
    output.fillText(name(ids[step]),62,804,752)
    output.font='600 26px system-ui'
    output.fillText((step+1)+'  /  '+ids.length,866,803,152)
    output.fillStyle=guide;output.fillRect(62,831,952,6)
    output.fillStyle=accent;output.fillRect(62,831,952*(step+progress)/(ids.length-1),6)
    return {step,progress}
  }
  return {colors,transfers,draw}
}

export function postcard(panel:HTMLElement,day:Day,_runs:Run[],city:string,title:string,project:ShowFeature,selected:number):()=>void{
  const data=document.body.dataset
  const menu=JSON.parse(data.cities??'{}')
  const network=isIndiaModel(city)
  if(data.online===undefined||!(network?modelDates(city):menu[city])?.includes(day.date)||!Object.hasOwn(sources,city)&&!Object.hasOwn(credits,city)){
    panel.append('Postcards are available for public networks only.')
    return ()=>{}
  }
  const {origin,destination,routes}=suggestions(day,city)
  if(origin<0){panel.append('No connected stations.');return ()=>{}}
  const name=(i:number)=>day.english?.[i]||day.names[i]
  const options=day.names.map((_,id):Choice=>[id,name(id)]).sort((a,b)=>a[1].localeCompare(b[1]))
  const prompt=element(panel,'div','Tap two stations on the map or use the menus.','mapOnly routeTip')
  const fields=element(panel,'div','','fields')
  const start=selected>=0&&routes[selected][origin]&&selected!==destination?selected:origin
  const from=selectField(fields,'A · From',options,start)
  const to=selectField(fields,'B · To',options,destination)
  const art=element(panel,'canvas','','artprint')
  art.width=art.height=1080
  const actions=element(panel,'div','','pair')
  const play=element(actions,'button','Pause')
  const record=element(actions,'button','Record postcard')
  const status=element(panel,'p','','note')
  status.setAttribute('role','status')
  const save=element(panel,'a')
  save.hidden=true
  const mime=typeof MediaRecorder==='function'&&typeof art.captureStream==='function'&&
    ['video/webm;codecs=vp8','video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported(m))
  record.disabled=!mime
  element(panel,'p',mime?'8 seconds · Silent · 1080 × 1080. Keep this tab visible. The dot follows a modeled route. Recording stays on your device.':'This browser can preview the modeled route. Try Chrome or Firefox to save a video.','note')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let ids:number[],card:ReturnType<typeof illustration>,pending=-1
  let recorder:MediaRecorder|undefined,stream:MediaStream|undefined,url='',raf=0,playing=false,elapsed=0,last=0
  function release(){
    if(url)URL.revokeObjectURL(url)
    url='';save.hidden=true;save.removeAttribute('href')
  }
  function pause(){
    cancelAnimationFrame(raf);playing=false;play.textContent='Play'
  }
  function stop(message:string){
    pause()
    if(recorder){
      recorder.onstop=recorder.onerror=recorder.ondataavailable=null
      if(recorder.state!=='inactive')recorder.stop()
      recorder=undefined
    }
    stream?.getTracks().forEach(t=>t.stop())
    stream=undefined
    from.disabled=to.disabled=play.disabled=false
    record.textContent='Record postcard'
    status.textContent=message
  }
  function paint(){
    const frame=card.draw(elapsed/seconds)
    project({focus:ids,route:ids,colors:card.colors,transfers:card.transfers,pick,...frame,caption:name(ids[frame.step])})
  }
  function tick(now:number){
    elapsed+=Math.max(0,now-last)/1000;last=now
    if(recorder&&elapsed>=seconds){
      elapsed=seconds;paint()
      if(recorder.state==='recording')recorder.stop()
      return
    }
    elapsed%=seconds
    paint()
    raf=requestAnimationFrame(tick)
  }
  function animate(){
    last=performance.now();playing=true;play.textContent='Pause'
    raf=requestAnimationFrame(tick)
  }
  function pick(id:number){
    if(recorder)return
    if(pending<0){
      pause();pending=id
      play.disabled=record.disabled=true
      prompt.textContent=name(id)+' → choose a destination '
      element(prompt,'button','Cancel').onclick=choose
      project({origin:id,pick,caption:'Choose B'})
    }else if(pending!==id&&routes[pending][id]){
      from.value=String(pending);to.value=String(id);choose()
    }else project({origin:pending,pick,caption:'Choose a different connected station'})
  }
  function choose(){
    pause();release();pending=-1
    prompt.textContent='Tap two stations on the map or use the menus.'
    const a=Number(from.value),b=Number(to.value)
    const route=routes[a][b]
    const valid=!!route&&a!==b
    play.disabled=!valid;record.disabled=!valid||!mime;art.hidden=!valid
    art.style.display=valid?'block':'none'
    status.textContent=''
    if(!valid){
      status.textContent='Choose two different connected stations.'
      project({origin:a,pick,caption:status.textContent});return
    }
    ids=route;card=illustration(art,day,city,title,ids)
    art.ariaLabel='Modeled journey from '+name(a)+' to '+name(b)
    elapsed=reduced.matches?seconds:0;paint()
    if(!reduced.matches)animate()
  }
  from.onchange=to.onchange=choose
  play.onclick=()=>{if(playing)pause();else animate()}
  record.onclick=()=>{
    if(recorder){stop('Recording canceled.');return}
    if(!mime)return
    pause();release()
    const chunks:Blob[]=[]
    const fail=()=>stop('Recording failed. Try a different browser.')
    try{
      elapsed=0;paint()
      stream=art.captureStream(30)
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000})
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      recorder.onerror=fail
      recorder.onstop=()=>{
        if(!chunks.length){fail();return}
        const ext=mime.includes('mp4')?'mp4':'webm'
        url=URL.createObjectURL(new Blob(chunks,{type:mime}))
        save.href=url;save.download='postcard-'+city+'-'+ids[0]+'-'+ids.at(-1)+'.'+ext
        save.textContent='Download '+ext.toUpperCase();save.hidden=false
        stop('Postcard ready. Save before changing route or closing.')
      }
      recorder.start()
      from.disabled=to.disabled=play.disabled=true
      record.textContent='Cancel recording';status.textContent='Recording…'
      animate()
    }catch{fail()}
  }
  const interrupt=()=>{if(document.hidden){if(recorder)stop('Recording canceled because the tab was hidden.');else pause()}}
  document.addEventListener('visibilitychange',interrupt)
  choose()
  return ()=>{document.removeEventListener('visibilitychange',interrupt);stop('');release()}
}
