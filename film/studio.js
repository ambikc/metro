import {orderedCities} from '../src/city-order.ts'
import {films,notes} from './networks.js'
import {prepare} from './camera.js'

const get=s=>document.querySelector(s)
const city=get('#city'),format=get('#format'),save=get('#save'),button=get('button')
const status=get('[role=status]'),progress=get('progress')
for(const id of orderedCities(Object.keys(films)))city.add(new Option(films[id].title,id))
city.value='switzerland'
const params=new URLSearchParams(location.search)
const time=get('#time'),station=get('#station')
const linkedTime=params.get('time')
if(/^([01]\d|2[0-3]):[0-5]\d$/.test(linkedTime))time.value=linkedTime
const tag=()=>time.value==='09:00'?'9am':time.value.replace(':','')
if([...city.options].some(option=>option.value===params.get('city')))city.value=params.get('city')
format.value=params.get('format')==='x'?'x':'portrait'
city.onchange=()=>{
  const url=new URL(location.href)
  url.searchParams.set('city',city.value)
  url.searchParams.delete('station')
  url.searchParams.set('format',format.value)
  url.searchParams.set('time',time.value)
  location.assign(url)
}
const swiss=city.value==='switzerland'
get('#credit').innerHTML=swiss?
  'Estimated flows and trains, partial coverage. Adapted from <a href="https://statistik.admin.ch/de/asset/36947505">BFS (OeV)</a>, Jul–Sep 2026, and <a href="https://opentransportdata.swiss/">SBB</a>, 19 Dec 2026.':
  city.value==='bay'?
  'Modeled trains and flows. Adapted from <a href="https://www.bart.gov/about/reports/ridership">BART provisional exits</a> (CC BY) and USDOT BTS National Transit Map (<a href="https://creativecommons.org/licenses/by/3.0/us/">CC BY 3.0 US</a>). <a href="https://metro.ambarish.io/PUBLIC-BART.txt">Source notes</a>.':
  city.value==='madrid'?'Estimated flows and trains. Elaboración propia con datos extraídos del sitio web del INE: www.ine.es · CC BY 4.0. Station geography from Wikidata (CC0).':
  city.value==='taipei'?'Estimated journeys from Taipei Rapid Transit Corporation hourly exits, Sep–Nov 2026. Partial coverage. <a href="https://data.gov.tw/license">Open Government Data License 1.0</a>.':
  films[city.value].source==='MALAYSIA'?'Adapted from KTMB and Ministry of Transport Malaysia via <a href="https://data.gov.my/">data.gov.my</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.':
  'Simulated trains and riders. Station locations adapted from <a href="https://www.wikidata.org/wiki/Wikidata:Licensing">Wikidata · CC0</a>.'
const source=document.createElement('a')
source.href=notes(city.value)
source.textContent='Sources and licenses'
get('#credit').append(' ',source)
function ready({canvas,render,selectTime,live,thumbnail,names,peak}){
  const ids=names.map((_,id)=>id).sort((a,b)=>names[a].localeCompare(names[b]))
  for(const id of ids)station.add(new Option(names[id],String(id)))
  const selected=params.get('station')
  if(ids.some(id=>String(id)===selected))station.value=selected
  station.disabled=false
  get('figure').append(canvas)
  const tall=()=>format.value==='portrait'
  const music=get('#music'),player=get('audio')
  const supported=types=>types.find(m=>MediaRecorder.isTypeSupported(m))
  const soundMime=music&&player&&window.MediaRecorder&&canvas.captureStream&&window.AudioContext&&supported([
    'video/mp4;codecs=avc1.420028,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4','video/webm'])
  if(music&&!soundMime){music.checked=false;music.disabled=true}
  const silentMime=window.MediaRecorder&&canvas.captureStream&&
    ['video/mp4;codecs=avc1.420028','video/mp4','video/webm;codecs=vp9','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))
  const type=()=>music?.checked?soundMime:silentMime
  const extension=m=>m?.includes('mp4')?'mp4':'webm'
  let active,url
  function reset(){
    if(url)URL.revokeObjectURL(url)
    url=null
    save.hidden=true
    save.removeAttribute('href')
  }
  let previewFrame
  function animate(){
    cancelAnimationFrame(previewFrame)
    const start=performance.now()
    let last=start
    live(0,tall())
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    function tick(now){
      if(active)return
      if(now-last>=40){
        live((now-start)/1000,tall())
        last=now
      }
      previewFrame=requestAnimationFrame(tick)
    }
    previewFrame=requestAnimationFrame(tick)
  }
  function preview(){
    reset()
    cancelAnimationFrame(previewFrame)
    const minute=time.valueAsNumber/60000
    const id=station.value===''?undefined:Number(station.value)
    const visit=Number.isFinite(minute)&&selectTime(minute,id)
    station.options[0].textContent=visit&&id===undefined?'Busiest · '+names[visit.id]:'Busiest station'
    if(!visit){
      canvas.hidden=true
      button.disabled=true
      get('#covers').replaceChildren()
      status.textContent=time.value?'No modeled stops near this time. Choose another local time.':'Choose a local time to preview.'
      return
    }
    canvas.hidden=false
    const links=['a','b'].map(variant=>{
      const a=document.createElement('a')
      const img=new Image()
      img.alt=''
      img.src=a.href=thumbnail(tall(),variant).toDataURL('image/png')
      a.download=city.value+'-'+tag()+'-'+format.value+'-cover-'+variant+'.png'
      a.append(img,variant==='a'?'A · Station':'B · Where to next?')
      return a
    })
    get('#covers').replaceChildren(...links)
    animate()
    const mime=type(),ext=extension(mime)
    status.textContent=mime?canvas.width+' × '+canvas.height+' · '+ext.toUpperCase()+' · Saved locally after download.':'Canvas recording is unavailable. Try another browser.'
    button.disabled=!mime
  }
  function stop(message){
    const job=active
    active=null
    if(job){
      cancelAnimationFrame(job.frame)
      if(job.context)job.context.close().catch(()=>{})
      if(job.recorder?.state==='recording')job.recorder.stop()
      job.stream?.getTracks().forEach(t=>t.stop())
    }
    progress.hidden=true
    if(music)music.disabled=!soundMime
    station.disabled=format.disabled=city.disabled=time.disabled=false
    animate()
    button.textContent='Record film'
    status.textContent=message
  }
  button.onclick=async()=>{
    if(active){stop('Recording canceled.');return}
    reset()
    const mime=type(),ext=extension(mime)
    player?.pause()
    const job=active={chunks:[]}
    button.textContent='Cancel recording'
    if(music)music.disabled=true
    cancelAnimationFrame(previewFrame)
    station.disabled=format.disabled=city.disabled=time.disabled=true
    const fail=e=>{console.warn(e?.error?.message||e?.message||'No frames');if(job===active)stop('Recording failed. Try a different browser.')}
    try{
      if(music?.checked){
        status.textContent='Preparing the soundtrack…'
        const context=job.context=new AudioContext({sampleRate:48000})
        await context.resume()
        const response=await window.fetch(player.src)
        if(!response.ok)throw Error('Soundtrack unavailable')
        const buffer=await context.decodeAudioData(await response.arrayBuffer())
        if(job!==active)return
        job.source=context.createBufferSource()
        job.source.buffer=buffer
        job.source.onended=()=>{
          if(active===job&&job.recorder?.state==='recording')job.recorder.stop()
        }
        job.output=context.createMediaStreamDestination()
        job.source.connect(job.output)
      }
      render(0,tall())
      job.stream=canvas.captureStream(30)
      if(job.output)job.stream.addTrack(job.output.stream.getAudioTracks()[0])
      const recorder=job.recorder=new MediaRecorder(job.stream,{mimeType:mime,videoBitsPerSecond:8000000})
      recorder.ondataavailable=e=>{if(e.data.size)job.chunks.push(e.data)}
      recorder.onerror=fail
      recorder.onstop=()=>{
        if(active!==job)return
        if(!job.chunks.length){fail();return}
        url=URL.createObjectURL(new Blob(job.chunks,{type:mime}))
        save.href=url
        save.download=city.value+'-'+tag()+'-'+format.value+'.'+ext
        save.textContent='Download '+ext.toUpperCase()
        save.hidden=false
        stop('Your film is ready. Download it before changing your settings.')
      }
      recorder.start()
      const audioStart=job.context?.currentTime
      job.source?.start(audioStart)
      progress.value=0
      progress.hidden=false
      status.textContent='Recording… Keep this tab visible for 24 seconds.'
      const start=performance.now()
      let last=-100
      function tick(now){
        if(active!==job)return
        const elapsed=job.context?job.context.currentTime-audioStart:Math.max(0,(now-start)/1000)
        if(elapsed>=24){
          if(!job.context)recorder.stop()
          return
        }
        if(now-last>=32){
          try{render(elapsed,tall())}catch(e){fail(e);return}
          progress.value=elapsed
          last=now
        }
        job.frame=requestAnimationFrame(tick)
      }
      job.frame=requestAnimationFrame(tick)
    }catch(e){fail(e)}
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&active)stop('Recording canceled because the tab was hidden.')
  })
  if(music)music.onchange=preview
  function chooseStation(){
    if(station.value!==''){
      const minute=peak(Number(station.value))
      if(minute!==undefined)time.valueAsNumber=minute*60000
    }
    preview()
  }
  station.onchange=chooseStation
  time.onchange=format.onchange=preview
  // An explicit time from Share can be a manual override.
  if(linkedTime===time.value)preview()
  else chooseStation()
}
prepare(city.value).then(ready).catch(e=>{
  console.error(e)
  status.textContent='Could not prepare this network. Reload the page or select another network.'
})
