import {sources} from './profiles.ts'
import {isIndiaModel,modelDates} from './india-model.ts'
// Only the public site may export. Private review files may share city IDs.
const cc='CC BY 4.0 · creativecommons.org/licenses/by/4.0/'
const malaysia=['KTMB & Ministry of Transport Malaysia · data.gov.my',cc]
const india=['Approximate stops · Wikidata contributors · CC0','wikidata.org/wiki/Wikidata:Licensing']
export const credits:Record<string,[string,string,string[]]>={
  bengaluru:['Bengaluru','INDIA',india],
  delhi:['Delhi','INDIA',india],
  mumbai:['Mumbai','INDIA',[...india,'Line 2B · Approximate station positions']],
  chennai:['Chennai','INDIA',india],
  hyderabad:['Hyderabad','INDIA',india],
  bay:['San Francisco Bay Area','PUBLIC-BART',[
    'BART provisional exits · CC BY · bart.gov/about/reports/ridership',
    'USDOT BTS National Transit Map · CC BY 3.0 US',
    'creativecommons.org/licenses/by/3.0/us/']],
  utara:['KTM Komuter Utara','MALAYSIA',malaysia],
  komuter:['Klang Valley','MALAYSIA',malaysia],
  taipei:['Taipei','TAIPEI',[
    'Taipei Rapid Transit Corporation · Six lines',
    'Official hourly OD · Partial coverage · See date and sources',
    'Station coordinates and route service · 2026 snapshots',
    'Open Government Data License 1.0 · data.gov.tw/license']]
}

export function clip(
  root:HTMLElement,canvas:HTMLCanvasElement,city:string,date:string,initialTime:number,
  draw:(time:number,elapsedSeconds:number)=>void,restore:()=>void,
  stations:{names:string[],initial:number,center:(id:number,at:number)=>void,peak:(id:number)=>number|undefined},period?:string
):()=>void{
  const data=document.body.dataset
  const profile=JSON.parse(decodeURIComponent(data.profiles??'{}'))[city]?.[date]
  if(profile)credits[city]=[city[0].toUpperCase()+city.slice(1),city.toUpperCase(),sources[city].estimate?.credits??sources[city].credit.split(' · ').reduce<string[]>((lines,part,i)=>{
    if(i%2===0)lines.push(part)
    else lines[lines.length-1]+=' · '+part
    return lines
  },[])]
  const menu:Record<string,string[]>=JSON.parse(data.cities??'{}')
  const network=isIndiaModel(city)
  if(data.online===undefined||!Object.hasOwn(credits,city)||!(network?modelDates(city).includes(date):menu[city]?.includes(date))){
    root.textContent='Choose a public replay or network preview to export a video.'
    return ()=>{}
  }
  const [title,note,source]=credits[city]
  const link=network?'github.com/ambikc/metro/blob/main/docs/INDIA.md':'metro.ambarish.io/'+note+'.txt'
  const mime=typeof MediaRecorder==='function'&&typeof canvas.captureStream==="function"&&
    ['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported(m))
  if(!mime){
    root.textContent='This browser cannot record canvas video. Try a current version of Chrome or Firefox.'
    return ()=>{}
  }
  const ext=mime.includes('mp4')?'mp4':'webm'
  root.innerHTML=`<div class="filmPreview">
    <label>Station <select aria-label="Station"></select></label>
    <label>Local time <input type="time" aria-label="Local time" min="08:00" max="21:00" required></label>
    <small role="alert" hidden>Choose a local time between 08:00 and 21:00.</small>
    <canvas width="1080" height="1920" aria-label="Portrait preview" style="position:static;width:auto;height:min(40dvh,340px);max-width:100%;object-fit:contain;border-radius:12px;border:1px solid #382b201a;margin:auto"></canvas>
    <div><small>1080 × 1920 · SILENT</small>
    <p>Choosing a station sets its busiest time. Edit Local time to start elsewhere. Keep this tab visible and its size fixed while recording.</p>
    <label>Film title <input type="text" aria-label="Film title" maxlength="48" style="width:100%;cursor:text;font:inherit;border:1px solid var(--border);border-radius:8px;background:var(--sheet);color:inherit;padding:8px"></label>
    <p><label>Format <select aria-label="Format"><option value="portrait">Portrait · 9:16</option><option value="landscape">Landscape · 16:9</option></select></label></p>
    <p><label>Duration <select aria-label="Duration"><option value="6">6 seconds</option><option value="15">15 seconds</option><option value="34">34 seconds</option></select></label></p>
    <p><label><input type="checkbox" style="min-width:0"> Crop to fill the frame</label></p>
    <button type="button" class="primaryAction">Record clip</button>
    <progress hidden style="display:block;max-width:100%;margin-top:12px;accent-color:#256959" aria-label="Recording progress"></progress>
    <p role="status"></p><a hidden style="color:#125552;font-weight:650"></a></div></div>`
  const station=root.querySelector<HTMLSelectElement>('select[aria-label=Station]')!
  const {names,initial}=stations
  const ids=names.map((_,id)=>id).sort((a,b)=>names[a].localeCompare(names[b]))
  station.add(new Option('Busiest · '+names[initial],String(initial)))
  for(const id of ids)if(id!==initial)station.add(new Option(names[id],String(id)))
  const localTime=root.querySelector<HTMLInputElement>('input[type=time]')!
  localTime.valueAsNumber=initialTime*60000
  const loop=document.querySelector<HTMLAnchorElement>('#morningFilm')
  const originalLink=loop?.href
  const output=root.querySelector('canvas')!
  const c=output.getContext('2d',{alpha:false})!
  const duration=root.querySelector<HTMLSelectElement>('select[aria-label=Duration]')!
  const crop=root.querySelector<HTMLInputElement>('input[type=checkbox]')!
  const format=root.querySelector<HTMLSelectElement>('select[aria-label=Format]')!
  const heading=root.querySelector<HTMLInputElement>('input[type=text]')!
  let stationName=names[initial]
  heading.value=stationName
  heading.placeholder=title
  const record=root.querySelector('button')!,save=root.querySelector('a')!
  const status=root.querySelector<HTMLElement>('[role=status]')!,progress=root.querySelector('progress')!
  const weight=document.querySelector('#legend b')?.textContent
  const stamp=period?period+' · Estimated daily average':city==='switzerland'?'Jul–Sep 2026 · Modeled train times':profile?profile:date==='model-2026-12'?'December 2026 · Fully modeled':new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
  const frame=(elapsed:number)=>{
    draw(localTime.valueAsNumber/60000,elapsed)
    const {width,height}=output
    const wide=width>height
    const top=wide?130:310,bottom=wide?864:1570
    const scale=(crop.checked?Math.max:Math.min)(width/canvas.width,(bottom-top)/canvas.height)
    const w=canvas.width*scale,h=canvas.height*scale
    c.fillStyle='#fff6e4'
    c.fillRect(0,0,width,height)
    c.save()
    c.beginPath();c.rect(0,top,width,bottom-top);c.clip()
    c.drawImage(canvas,(width-w)/2,(top+bottom-h)/2,w,h)
    c.restore()
    restore()
    const line=(text:string,y:number,font:string,color='#30291f',x=66,max=948)=>{
      c.fillStyle=color;c.font=font;c.fillText(text,x,y,max)
    }
    const custom=heading.value.trim()||title
    const label=(custom===title?'':title+'   /   ')+stamp+'   /   '+localTime.value+' · Map'
    const attribution=date==='model-2026-12'?'Fully simulated · No observed counts':city==='switzerland'?'Swiss rail · Estimated flows · Partial coverage':profile?'Metro network · Estimated flows, hours and trains':network?'Daily ridership · Estimated station flows, hours and trains':'Estimated passenger flows · Modeled train times'
    const key='Large dot = '+weight+' riders   /   Small dot = 1 rider'+(network?'':'   /   Amber transfers')
    const notes=[...source,'Adapted for animation · '+link]
    c.fillStyle='#31201040'
    for(const y of [top-10,bottom+10])c.fillRect(66,y,width-132,2)
    line('M E T R O   I N   M O T I O N',wide?42:96,wide?'bold 23px system-ui':'bold 28px system-ui','#155651')
    line(custom,wide?99:192,wide?'56px Georgia,serif':'86px Georgia,serif')
    if(wide){
      line(label,90,'30px system-ui','#30291f',1040,814)
      line(attribution,954,'bold 28px system-ui','#30291f',66,790)
      if(weight)line(key,1003,'26px system-ui','#30291f',66,790)
      notes.forEach((s,i)=>line(s,1045-(notes.length-1-i)*32,'25px system-ui','#524d43',913,941))
    }else{
      line(label,260,'34px system-ui')
      line(attribution,1640,'bold 32px system-ui')
      if(weight)line(key,1690,'30px system-ui')
      notes.forEach((s,i)=>line(s,1860-(notes.length-1-i)*34,'27px system-ui','#524d43'))
    }
  }
  let recorder:MediaRecorder|undefined,stream:MediaStream|undefined,raf=0,url=''
  const release=()=>{
    if(url)URL.revokeObjectURL(url)
    url='';save.hidden=true;save.removeAttribute('href')
  }
  const clear=(message:string)=>{
    cancelAnimationFrame(raf)
    if(recorder){
      recorder.onstop=recorder.onerror=recorder.ondataavailable=null
      if(recorder.state!=='inactive')recorder.stop()
      recorder=undefined
    }
    stream?.getTracks().forEach(t=>t.stop())
    stream=undefined
    station.disabled=localTime.disabled=duration.disabled=crop.disabled=heading.disabled=format.disabled=false
    record.textContent='Record clip'
    progress.hidden=true
    status.textContent=message
  }
  const fail=()=>clear('Recording failed. Try a shorter clip or a different browser.')
  record.onclick=()=>{
    if(recorder){clear('Recording canceled.');return}
    if(!localTime.reportValidity())return
    release()
    const seconds=Number(duration.value)
    const chunks:Blob[]=[]
    try{
      frame(0)
      stream=output.captureStream(30)
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8000000})
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      recorder.onerror=fail
      recorder.onstop=()=>{
        if(!chunks.length){fail();return}
        url=URL.createObjectURL(new Blob(chunks,{type:mime}))
        save.href=url
        save.download='metro-'+city+'-'+(date||'network')+'-map-'+format.value+'.'+ext
        save.textContent='Download '+ext.toUpperCase()
        save.hidden=false
        clear('Clip ready. Save before closing.')
      }
      recorder.start()
      record.textContent='Cancel recording'
      station.disabled=localTime.disabled=duration.disabled=crop.disabled=heading.disabled=format.disabled=true
      progress.value=0;progress.max=seconds;progress.hidden=false
      status.textContent='Recording…'
      const start=performance.now()
      let last=-100
      function next(now:number){
        if(!recorder)return
        const elapsed=Math.max(0,(now-start)/1000)
        if(elapsed>=seconds){
          if(recorder.state==='recording')recorder.stop()
          return
        }
        if(now-last>=1000/30-1){
          try{frame(elapsed)}catch{fail();return}
          progress.value=elapsed
          last=now
        }
        raf=requestAnimationFrame(next)
      }
      raf=requestAnimationFrame(next)
    }catch{fail()}
  }
  const interrupt=()=>{if(recorder)clear('Recording canceled because the tab or window changed.')}
  document.addEventListener('visibilitychange',interrupt)
  window.addEventListener('resize',interrupt)
  const panel=root.closest('dialog')
  let previewStart=performance.now(),lastPreview=0,live=0
  function animate(now:number){
    if(!recorder&&!document.hidden&&localTime.validity.valid&&now-lastPreview>=1000/15){
      frame((Math.max(0,now-previewStart)/1000)%Number(duration.value))
      lastPreview=now
    }
    live=requestAnimationFrame(animate)
  }
  function resetPreview(){
    release()
    status.textContent=''
    if(loop){
      if(localTime.validity.valid)loop.href='./film.html?city='+encodeURIComponent(city)+'&station='+station.value+'&time='+localTime.value
      else loop.removeAttribute('href')
    }
    root.querySelector<HTMLElement>('[role=alert]')!.hidden=localTime.validity.valid
    if(!localTime.validity.valid)return
    previewStart=performance.now()
    frame(0)
  }
  station.onchange=()=>{
    const id=Number(station.value)
    if(heading.value===stationName)heading.value=names[id]
    stationName=names[id]
    const peak=stations.peak(id)
    if(peak!==undefined)localTime.valueAsNumber=peak*60000
    stations.center(id,localTime.validity.valid?localTime.valueAsNumber/60000:initialTime)
    resetPreview()
  }
  localTime.oninput=resetPreview
  const preview=()=>{
    const wide=format.value==='landscape'
    output.width=wide?1920:1080
    output.height=wide?1080:1920
    output.ariaLabel=wide?'Landscape preview':'Portrait preview'
    root.querySelector('.filmPreview div small')!.textContent=output.width+' × '+output.height+' · SILENT'
    if(panel)panel.dataset.filmFormat=format.value
    resetPreview()
  }
  format.onchange=preview
  crop.onchange=heading.oninput=duration.onchange=resetPreview
  preview()
  live=requestAnimationFrame(animate)
  return ()=>{
    if(panel)delete panel.dataset.filmFormat
    cancelAnimationFrame(live)
    if(loop&&originalLink)loop.href=originalLink
    clear('');release()
    window.removeEventListener('resize',interrupt)
    document.removeEventListener('visibilitychange',interrupt)
  }
}
