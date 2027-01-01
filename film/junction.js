// Rank shared stops by modeled turnover and simultaneous crossings.
// A single stop and time are used for both treatments in the comparison.
export function junction(day,runs){
  const stops=day.names.map(()=>({lines:new Set(),neighbors:new Set(),events:[]}))
  day.lines.forEach(({ids},line)=>ids.forEach((id,i)=>{
    stops[id].lines.add(line)
    for(const n of [ids[i-1],ids[i+1]])if(n!==undefined)stops[id].neighbors.add(n)
  }))
  for(const run of runs){
    const ids=day.lines[run.line].ids
    for(let i=0;i<ids.length;i++){
      const at=run.start+run.step*i
      if(at<535||at>=575)continue
      const id=ids[run.dir===1?i:ids.length-1-i]
      if(stops[id].lines.size>1)stops[id].events.push({at,line:run.line,change:run.board[i]+run.off[i]})
    }
  }
  let best
  const branches=stops.some(s=>s.neighbors.size>=3&&s.events.some(e=>e.at>=540&&e.at<570))
  stops.forEach(({events,neighbors},id)=>{
    if(branches&&neighbors.size<3)return
    for(const {at} of events){
      if(at<540||at>=570)continue
      const near=events.filter(e=>Math.abs(e.at-at)<1.2)
      const overlap=new Set(near.map(e=>e.line)).size
      const activity=near.reduce((total,e)=>total+e.change,0)
      const score=overlap*(Math.log1p(activity)+near.length)/(1+(at-540)/50)
      if(!best||score>best.score)best={id,time:at+.38,score,activity,overlap}
    }
  })
  if(!best)throw Error('No shared station in the morning replay')
  return best
}

export function coverArt(map,grain,title,name,credit,tall,variant,stamp){
  const out=document.createElement('canvas')
  out.width=1080
  const h=out.height=tall?1920:1350
  const c=out.getContext('2d')
  const prompt=variant==='b'
  const ink=prompt?'#fff7e5':'#25291f',accent=prompt?'#a6efd1':'#196052'
  const top=tall?420:298,bottom=h-(tall?410:302)
  c.fillStyle=prompt?'#103c37':'#fff6e4'
  c.fillRect(0,0,1080,h)
  c.drawImage(map,0,(1920-bottom+top)/2,1080,bottom-top,0,top,1080,bottom-top)
  c.save()
  c.scale(2,2)
  c.globalAlpha=.34
  c.fillStyle=c.createPattern(grain,'repeat')
  c.fillRect(0,0,540,h/2)
  c.restore()
  function type(text,y,font,color=ink,width=950){
    c.fillStyle=color
    c.font=font
    c.fillText(text,64,y,width)
  }
  type(prompt?title.toUpperCase()+'    /    '+(stamp||'9 AM'):'M E T R O   I N   M O T I O N',top-182,'700 36px system-ui',accent)
  type(prompt?'Where to next?':title,top-52,prompt?'800 124px system-ui':'140px Georgia')
  const short={'Puratchi Thalaivar Dr. M. G. Ramachandran Central':'Chennai Central','Nadaprabhu Kempegowda, Majestic':'Majestic'}
  const station=short[name]||name
  type(prompt?'From '+station:station,bottom+97,prompt?'bold 78px system-ui':'82px Georgia')
  type((stamp||'Morning simulation')+'   /   '+credit,bottom+155,'500 30px system-ui',accent)
  type('X   @ambarish',bottom+224,'500 32px system-ui',prompt?'rgba(230,245,227,.7)':'rgba(42,74,68,.67)')
  return out
}

// Rank by modeled passenger exchanges, including both directions and all
// services sharing a station. Follow a busy adjacent segment on the same run.
export function busyStation(day,runs,minute,selected){
  const counts=new Float64Array(day.names.length)
  const visits=[]
  for(const run of runs){
    const ids=day.lines[run.line].ids
    const first=Math.max(0,Math.ceil((minute-.8-run.start)/run.step))
    for(let i=first;i<ids.length;i++){
      const at=run.start+i*run.step
      if(at>minute+3)break
      const index=run.dir===1?i:ids.length-1-i
      const id=ids[index]
      const adjacent=index+run.dir
      const other=ids[adjacent]===undefined?index-run.dir:adjacent
      if(ids[other]===undefined||ids[other]===id)continue
      const change=run.board[i]+run.off[i]
      counts[id]+=change
      visits.push({id,index,other,line:run.line,change,at})
    }
  }
  let best
  for(const v of visits){
    if(selected!==undefined&&v.id!==selected)continue
    if(!best||counts[v.id]>counts[best.id]||
      (counts[v.id]===counts[best.id]&&v.change>best.change))best=v
  }
  // A quieter stop can fall between trains. Keep the chosen clock and
  // follow its adjacent track instead of moving to a different station.
  if(!best&&visits.length&&selected!==undefined){
    for(const [line,{ids}] of day.lines.entries()){
      const index=ids.indexOf(selected)
      if(index<0)continue
      const other=index+1<ids.length?index+1:index-1
      if(other>=0&&ids[other]!==selected)return {id:selected,line,index,other,at:minute,change:0}
    }
  }
  return best
}

export function filmTime(minute){
  const hour=Math.floor(minute/60)%24
  return String(hour%12||12).padStart(2,'0')+':'+String(Math.floor(minute)%60).padStart(2,'0')+(hour<12?' AM':' PM')
}
