import {createScene} from '../src/scene.ts'
import {indiaModel} from '../src/india-model.ts'
import {theme} from '../src/themes.ts'
import {stationPeak} from '../src/cinematic.ts'
import {replayTime} from '../src/platform.ts'
import {ease,simulate,phase} from '../src/engine.ts'

import {profileDay} from '../src/profiles.ts'
import {networkTracks} from '../src/tracks.ts'

import {films,datasets,notes} from './networks.js'
import {junction,coverArt,busyStation,filmTime} from './junction.js'
import {archiveDay} from '../src/taipei-archive.ts'

async function model(city){
  if(!Object.hasOwn(datasets,city))return indiaModel(city,'model-2026-12')
  let day
  if(city==='taipei')day=await archiveDay('2026-11-30')
  else{
    const response=await fetch('./'+datasets[city])
    if(!response.ok)throw Error('Missing public replay for '+city)
    const data=await response.json()
    day=data.samples?profileDay(data,data.samples[0].id):data
  }
  return {day,runs:simulate(day).runs}
}

export async function prepare(city){
  if(!Object.hasOwn(films,city))throw Error('Unknown film')
  const {title,line,station,start,clock,cover,label,rate=1}=films[city]
  const swiss=city==='switzerland'
  const {day,runs}=await model(city)
  const id=day.names.findIndex(name=>name===station||name.endsWith(', '+station))
  const route=day.lines.findIndex(l=>l.key===line)
  const stop=day.lines[route].ids.indexOf(id)
  const train=runs.find(r=>r.line===route&&r.dir===1&&r.start===start)
  if(!train||stop<1||theme.map!=='#fff6e4')throw Error('Check Calm and the scheduled stop')
  const tracks=networkTracks(day.lines)
  const track=city==='bengaluru'?null:tracks[route]
  const scene=await createScene(day,runs,{width:540,height:960})
  const map=document.querySelector('canvas')
  const grain=new Image()
  grain.src=document.querySelector('#grain').style.backgroundImage.slice(5,-2)
  await grain.decode()
  const next=scene.stations[day.lines[route].ids[stop+1]]
  const w=540,h=960
  const hub=scene.stations[id],previous=scene.stations[day.lines[route].ids[stop-1]]
  scene.draw(540,0,true)
  const fit=scene.camera()
  // Frame a few local stops even on long regional lines. The X crop
  // leaves 500 map pixels at scene resolution, slightly less than its width.
  const close=w/1120
  const span=Math.hypot(next.x-previous.x,next.y-previous.y)
  const localScale=Math.min(close*.7,Math.max(2*fit.scale,Math.min(close*.32,420/Math.max(1,span))))
  scene.follow(train)
  scene.draw(540,0,false)
  const ride=scene.camera()
  const startX=(w/2-ride.x)/ride.scale
  const canvas=document.createElement('canvas')
  canvas.width=1080
  const ctx=canvas.getContext('2d')
  let lastFrame,lastReturning
  let story
  function selectTime(minute,selected){
    const visit=busyStation(day,runs,minute,selected)
    junctionMap=lastFrame=undefined
    story=undefined
    if(!visit)return false
    const path=tracks[visit.line]
    const a=path.stops[visit.index],b=path.stops[visit.other]
    const other=day.lines[visit.line].ids[visit.other]
    const wideScale=Math.min(close*.7,Math.max(fit.scale*2,Math.min(close*.32,420/Math.max(1,Math.abs(b-a)))))
    story={minute,visit,path,a,b,other,wideScale}
    scene.follow(undefined)
    return visit
  }
  function drawLocal(t,tall,returning,seconds,preview){
    const {minute,visit,path,a,b,other,wideScale}=story
    // Both sides of the traffic dissolve use the same camera at each instant.
    const travel=preview?0:ease(ease((t-3)/7))-ease(ease((t-12)/12))
    const pull=preview?0:ease((t-3)/3.5)-ease((t-6.5)/3.5)+ease((t-12)/5)-ease((t-17)/7)
    const scale=close*(wideScale/close)**pull
    const {x,y}=path.pose(a+(b-a)*travel)
    const time=replayTime(minute,seconds*rate)
    scene.draw(time,seconds,false,-1,{scale,x:w/2-x*scale,y:h/2-y*scale})
    const caption=travel<.08?day.names[visit.id]:travel>.92?day.names[other]:
      'Towards '+day.names[t<12?other:visit.id]
    paint(tall,filmTime(returning?minute:time),caption)
  }
  function live(seconds,tall){
    drawLocal(0,tall,false,seconds%60,true)
  }
  function draw(t,tall,returning=false){
    // Keep the opening station fixed as the camera dives back into the map.
    // The inbound train accelerates into real playback speed at the cut.
    const before=t-24
    const seconds=returning?1.5*Math.tanh(before/1.5):t
    if(story)return drawLocal(t,tall,returning,seconds,false)
    const simTime=replayTime(clock,seconds*rate)
    const time=returning?clock:simTime
    const cameraTime=returning?0:t
    const pan=ease((cameraTime-4.3)/3),depart=ease((cameraTime-9.8)/3)*.84
    const pull=returning?1-ease((t-17.6)/6.4):ease((t-9.5)/6.9)
    const scale=close*(localScale/close)**pull
    const mix=(a,b,k)=>a+(b-a)*k
    const arrival=mix(startX+145,previous.x-80,ease((cameraTime-.35)/2.2))
    // Both timelines use the same moving center during the dissolve.
    // A quadratic curve through the corridor avoids drifting to the city center.
    const glide=ease((t-11)/12)
    const corridor=axis=>mix(mix(next[axis],hub[axis],glide),mix(hub[axis],previous[axis],glide),glide)
    const factor=localScale/scale*pull
    let x=mix(mix(arrival,mix(hub.x,next.x,depart),pan),corridor('x'),factor)
    let y=mix(mix(previous.y,mix(hub.y,next.y,depart),pan),corridor('y'),factor)
    if(track){
      // Ease the camera along the same curved rail as the train. Hold back
      // during each departure so carriages visibly pass the platform.
      const {i,travel}=phase(train,simTime)
      const d=mix(track.stops[i],track.stops[i+1],travel)
      const focus=track.pose(d)
      const offset=135*Math.sin(travel*Math.PI*2)*(1-pull)
      x=mix(focus.x,corridor('x'),factor)+Math.cos(focus.r)*offset
      y=mix(focus.y,corridor('y'),factor)+Math.sin(focus.r)*offset
    }
    if(lastFrame!==t||lastReturning!==returning){
      scene.draw(simTime,seconds,false,-1,{scale,x:w/2-x*scale,y:h/2-y*scale})
      lastFrame=t
      lastReturning=returning
    }

    // Use the same opening label and clock as we reach the station.
    if(returning)t=t<21?17:0
    const counts=i=>train.off[i]+' off, '+train.board[i]+' on'
    const arrivalTime=train.start+train.step*stop
    const current=phase(train,time)
    const name=i=>day.names[day.lines[route].ids[i]]
    const local=t>=17?day.names.length.toLocaleString('en-US')+' stations  ·  '+title:
      current.elapsed<.8?name(current.i)+'  ·  '+counts(current.i):
      label+'  ·  Next stop, '+name(current.i+1)
    const caption=city==='chennai'?
      time<542?'Blue Line  ·  From Mannadi':time<542.8?'High Court  ·  '+counts(stop):time<544?'Next stop, Chennai Central':time<544.8?'Chennai Central  ·  '+counts(stop+1):t<17?'Blue Line  ·  Towards the airport':'51 stations  ·  3 lines':
      city==='bay'?
      time<arrivalTime?'Blue Line  ·  Next stop, Powell St':time<arrivalTime+.8?'Powell St  ·  '+counts(stop):time<arrivalTime+train.step?'Next stop, Civic Center':t<17?'BART  ·  San Francisco':'50 stations  ·  Bay Area Rapid Transit':
      swiss?
      t<2?'S9  ·  Zürich Stadelhofen':t<5.125?'Next stop, Zürich HB':t<7.125?'Zürich HB  ·  '+train.off[stop]+' off, '+train.board[stop]+' on':t<12.625?'S9  ·  Towards Hardbrücke':t<14.625?'Zürich Hardbrücke':t<17?'Zürich  ·  S-Bahn':'1,710 stations  ·  Swiss rail':
      city!=='bengaluru'?local:t<4?'Purple Line  ·  KSR Bengaluru':t<7.5?'Next stop, Majestic':t<9.5?'Majestic  ·  '+train.off[stop]+' off, '+train.board[stop]+' on':t<17?'Purple Line  ·  Towards Whitefield':day.names.length+' stations  ·  '+day.lines.length+' lines'
    paint(tall,filmTime(time),caption)
  }
  function paint(tall,stamp,caption){
    const height=tall?1920:1350
    if(canvas.height!==height)canvas.height=height
    ctx.drawImage(map,0,(height-1920)/2,1080,1920)
    const top=tall?210:156,bottom=height-(tall?270:194)
    const titleY=top-(tall?34:29)
    ctx.fillStyle=theme.map
    ctx.fillRect(0,0,1080,top)
    ctx.fillRect(0,bottom,1080,height-bottom)
    ctx.save()
    ctx.scale(2,2)
    ctx.fillStyle=ctx.createPattern(grain,'repeat')
    ctx.globalAlpha=.34
    ctx.fillRect(0,0,540,height/2)
    ctx.restore()
    function text(value,y,font,color=theme.ink,x=66){
      ctx.font=font
      ctx.fillStyle=color
      ctx.fillText(value,x,y,x===793?221:y===titleY?690:948)
    }
    ctx.fillStyle='#382b2030'
    for(const y of [top-2,bottom])ctx.fillRect(66,y,948,2)
    text('M E T R O   I N   M O T I O N',titleY-82,'bold 25px system-ui','#155651')
    text(title,titleY,'76px Georgia')
    text(stamp,titleY-5,'41px Georgia',theme.ink,793)
    text(caption,bottom+53,'45px Georgia')
    if(city==='bay'){
      text('Modeled trains  ·  Provisional BART exits, Sep–Nov 2026',bottom+94,'27px system-ui','#62574c')
      text('Adapted from BART (CC BY) and USDOT BTS National Transit Map (CC BY 3.0 US)',bottom+127,'22px system-ui','#62574c')
    }else if(swiss){
      text('Modeled trains and flows  ·  Partial coverage',bottom+94,'28px system-ui','#62574c')
      text('Adapted from BFS (OeV) and SBB  ·  opentransportdata.swiss',bottom+127,'23px system-ui','#62574c')
    }else if(city==='taipei'){
      text('Modeled trains  ·  2026 hourly exits, partial coverage',bottom+94,'27px system-ui','#62574c')
      text('Adapted from Taipei Rapid Transit Corporation  ·  data.gov.tw/license  ·  '+notes(city).slice(8),bottom+127,'22px system-ui','#62574c')
    }else if(city==='madrid'){
      text('Estimated flows and trains  ·  INE, CC BY 4.0  ·  Wikidata CC0',bottom+94,'27px system-ui','#62574c')
      text('Elaboración propia con datos extraídos del sitio web del INE: www.ine.es',bottom+127,'23px system-ui','#62574c')
    }else if(city==='utara'||city==='komuter'){
      text('Estimated flows and trains  ·  Adapted from KTMB and MOT Malaysia',bottom+94,'26px system-ui','#62574c')
      text('data.gov.my  ·  CC BY 4.0  ·  creativecommons.org/licenses/by/4.0/',bottom+127,'23px system-ui','#62574c')
    }else if(city==='mumbai'){
      text('Simulated trains and riders  ·  Wikidata CC0',bottom+94,'28px system-ui','#62574c')
      text('Line 2B station positions are approximate',bottom+127,'23px system-ui','#62574c')
    }else text('Simulated trains and riders   /   Wikidata · CC0',bottom+94,'28px system-ui','#62574c')
    text('X   @ambarish',bottom+166,'500 29px system-ui','rgba(42,74,68,0.67)')
  }
  // At the widest local framing both timelines share the same projection.
  // Transition the moving traffic here. The entire return zoom is one shot.
  const wide=document.createElement('canvas')
  wide.width=canvas.width
  wide.height=1920
  function render(t,tall){
    if(t<=16.4)return draw(t,tall)
    if(t>=17.6)return draw(t,tall,true)
    draw(t,tall)
    wide.getContext('2d').drawImage(canvas,0,0)
    draw(t,tall,true)
    ctx.save()
    ctx.globalAlpha=1-ease((t-16.4)/1.2)
    ctx.drawImage(wide,0,0)
    ctx.restore()
  }
  const morning=junction(day,runs)
  let junctionMap
  function thumbnail(tall,variant){
    const spot=story?{id:story.visit.id,time:story.visit.at+.38}:morning
    if(!junctionMap){
      const focus=scene.stations[spot.id]
      const scale=swiss?.24:.39
      scene.follow(undefined)
      scene.draw(spot.time,0,false,-1,{scale,x:w/2-focus.x*scale,y:h/2-focus.y*scale})
      junctionMap=document.createElement('canvas')
      junctionMap.width=1080
      junctionMap.height=1920
      junctionMap.getContext('2d').drawImage(map,0,0,1080,1920)
      if(!story)scene.follow(train)
      lastFrame=undefined
    }
    const credit=({SWITZERLAND:'BFS & SBB · opentransportdata.swiss · Partial coverage',
      'PUBLIC-BART':'BART CC BY · USDOT BTS CC BY 3.0 US',
      MALAYSIA:'KTMB & MOT Malaysia · data.gov.my · CC BY 4.0',
      MADRID:'INE · ine.es · CC BY 4.0 · Wikidata CC0',
      TAIPEI:'Taipei Rapid Transit Corporation · 2026 · data.gov.tw/license'})[films[city].source]||'Wikidata · CC0'
    return coverArt(junctionMap,grain,title,day.names[spot.id],credit,tall,variant,story&&filmTime(story.minute))
  }
  const names=day.names.map((name,id)=>day.english?.[id]||name)
  return {canvas,render,cover,thumbnail,selectTime,live,names,peak:id=>stationPeak(day,runs,id)}
}

export async function record(preview,city){
  const {canvas,render,thumbnail,selectTime,live}=await prepare(city)
  async function save(name,image=canvas){
    const blob=await new Promise(resolve=>image.toBlob(resolve,name.endsWith('jpg')?'image/jpeg':'image/png',.975))
    if(!blob||!(await fetch(name,{method:'POST',body:blob})).ok)throw Error('Failed saving '+name)
  }
  for(const tall of [true,false]){
    for(const variant of ['a','b']){
      const image=thumbnail(tall,variant)
      await save('cover-'+(tall?'portrait':'x')+'-'+variant+'.png',image)
      if(tall&&variant==='a')await save('cover.png',image)
    }
  }
  const times=[0,1,3,5,6,7,8,9,10,12,15,17,18,19,20,21,22,23,719/30,24]
  for(const frame of preview?times.map(t=>Math.round(30*t)):Array.from({length:720},(_,i)=>i)){
    for(const tall of [true,false]){
      render(frame/30,tall)
      if(preview)await save('preview-'+(frame===719?(tall?99:199):frame/30+(tall?0:100))+'.png')
      else await save((tall?'portrait':'x')+'-'+frame+'.jpg')
    }
  }
  // Exercise the interactive studio path separately from the curated CLI film.
  if(preview)for(const minute of [540,1080]){
    if(!selectTime(minute))throw Error('Missing service at '+minute)
    for(const tall of [true,false]){
      const pixels=()=>canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
      render(0,tall)
      const start=pixels()
      render(24,tall)
      if(!pixels().every((v,i)=>v===start[i]))throw Error('Studio loop does not close at '+minute)
      live(3,tall)
      if(!pixels().some((v,i)=>v!==start[i]))throw Error('Station preview is static')
      render(17,tall)
      if(!pixels().some((v,i)=>v!==start[i]))throw Error('Camera did not move')
    }
  }
  await fetch('done',{method:'POST'})
}
