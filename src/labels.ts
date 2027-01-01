import type {Day} from './engine.ts'
type Pose={x:number,y:number,r:number}
type View={x:number,y:number,r:number,scale:number,opening:boolean}
type Box={x:number,y:number,w:number,h:number}
const overlaps=(a:Box,b:Box)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y

export function stationLabels(day:Day,stations:Pose[],select:(id:number)=>void){
  const layer=document.querySelector<HTMLElement>('#annotations')!
  layer.style.visibility='hidden'
  const map=document.querySelector('main')!
  const directory=document.querySelector<HTMLDialogElement>('#directory')!
  const search=directory.querySelector('input')!
  const list=directory.querySelector('#list')!
  const tooltip=document.createElement('span')
  tooltip.className='station-tip'
  tooltip.style.width='max-content'
  tooltip.hidden=true
  layer.append(tooltip)
  const national=day.lines[0].key.startsWith('ch')
  const services=stations.map(()=>[] as typeof day.lines)
  for(const line of day.lines)for(const id of line.ids)services[id].push(line)
  const labels=stations.map((p,id)=>{
    const lines=services[id]
    const hub=lines.length>1
    const terminal=lines.some(l=>l.ids[0]===id||l.ids.at(-1)===id)
    const name=day.names[id]
    const code=day.codes?.[id]??''
    const full=[code&&!name.startsWith(code+' · ')?code:'',day.english?.[id],name].filter(Boolean).join(' · ')
    const label=document.createElement('span')
    label.lang=/[一-龥]/.test(name)?'zh-Hant':'en'
    label.className=hub?'hub':''
    label.textContent=name
    label.dataset.station=String(id)
    layer.append(label)
    const item=document.createElement('button')
    item.textContent=full
    item.dataset.station=String(id)
    item.onclick=()=>{directory.close();select(id)}
    list.append(item)
    const rank=national?(day.entries?.[id]??0):hub?2:terminal?1:0
    return {id,p,hub,label,item,full,rank,order:0,x:0,y:0,width:0,anchor:-1,candidate:-1,since:0,retry:0}
  })
  const priority=labels.slice().sort((a,b)=>b.rank-a.rank)
  priority.forEach((s,i)=>s.order=i)
  function filter(){
    const q=search.value.trim().toLowerCase()
    let count=0
    for(const s of labels){
      s.item.hidden=!s.full.toLowerCase().includes(q)
      if(!s.item.hidden)count++
    }
    directory.querySelector('#found')!.textContent=count?count+' stations · Choose one to zoom in':'No matching station'
  }
  search.oninput=filter
  document.querySelector<HTMLElement>('#stations')!.onclick=()=>{
    search.value='';filter();directory.showModal();search.focus()
  }
  let last='',hover=-1,limits:Box[]=[],pending=false,previous:View|undefined,stamp=0
  function refresh(reset=true){
    last=''
    tipWidth=0
    if(reset){
      for(const s of labels){s.anchor=-1;s.candidate=-1;s.retry=0}
    }
    // Measure once, invisibly. Never reveal all labels to measure on resize.
    if(!labels[0].width){
      for(const s of labels)s.width=Math.ceil(s.label.getBoundingClientRect().width)
    }
    limits=['header','aside','#experiences','footer','article'].filter(sel=>!document.querySelector<HTMLElement>(sel)!.hidden).map(sel=>{
      const {x,y,width,height}=document.querySelector(sel)!.getBoundingClientRect()
      return {x:x-8,y:y-8,w:width+16,h:height+16}
    })
  }
  function nearest(e:PointerEvent|MouseEvent){
    const target=e.target as HTMLElement
    if(target.dataset.station)return +target.dataset.station
    let result=-1,best=18**2
    for(const s of labels){
      const d=(s.x-e.clientX)**2+(s.y-e.clientY)**2
      if(d<best){result=s.id;best=d}
    }
    return result
  }
  let selection=-1,tipWidth=0,tipHeight=0
  function positionHint(){
    const id=hover>=0?hover:selection
    tooltip.hidden=id<0
    if(id<0||!previous)return
    const s=labels[id]
    // Measure only on name/layout changes, including multi-line translations.
    if(tooltip.textContent!==s.full||!tipWidth){
      tooltip.textContent=s.full
      tipWidth=tooltip.offsetWidth
      tipHeight=tooltip.offsetHeight
    }
    const mid=Math.max(8,Math.min(innerWidth-tipWidth-8,s.x-tipWidth/2))
    const gap=18+70*previous.r
    const sideY=s.y-tipHeight/2,left=s.x-gap-tipWidth,right=s.x+gap
    const top=s.y-gap-tipHeight,bottom=s.y+gap
    const choices=[[mid,top],[mid,bottom],[left,sideY],[right,sideY],
      [left,top],[right,top],[left,bottom],[right,bottom]]
    const placement=choices.find(([x,y])=>{
      const box={x,y,w:tipWidth,h:tipHeight}
      return x>=8&&x+tipWidth<=innerWidth-8&&y>=8&&y+tipHeight<=innerHeight-8&&
        !limits.some(b=>overlaps(b,box))&&(id!==selection||!crosses(box,8+20*previous!.r))
    })
    tooltip.style.visibility=placement?'':'hidden'
    if(placement){
      tooltip.style.left=placement[0]+'px'
      tooltip.style.top=placement[1]+'px'
    }
  }
  function hint(id:number){
    if(id===hover)return
    hover=id
    // A paused replay has no paint loop to reposition the tooltip.
    positionHint()
  }
  map.onpointermove=e=>{if(e.pointerType==='mouse')hint(nearest(e))}
  map.onpointerleave=()=>hint(-1)
  // A continuous segment/rectangle test avoids changing the collision result
  // every time a zoom would add or remove a sample along a track.
  const segments=day.lines.flatMap(line=>line.ids.slice(1).map((id,i)=>({
    a:labels[line.ids[i]],b:labels[id]
  })))
  let visible=segments
  function crosses(box:Box,r:number){
    const cx=box.x+box.w/2,cy=box.y+box.h/2,hx=box.w/2+r,hy=box.h/2+r
    for(const {a,b} of visible){
      const dx=(b.x-a.x)/2,dy=(b.y-a.y)/2
      const x=cx-a.x-dx,y=cy-a.y-dy
      if(Math.abs(x)>hx+Math.abs(dx)||Math.abs(y)>hy+Math.abs(dy))continue
      if(Math.abs(x*dy-y*dx)<=hx*Math.abs(dy)+hy*Math.abs(dx))return true
    }
    return false
  }
  function layout(v:View,selected:number,show:boolean){
    const w=innerWidth,h=innerHeight,now=performance.now()
    const key=[v.opening,v.scale,v.x,v.y,w,h,selected,show].join(',')
    if(last===key&&!pending)return
    const immediate=!last
    const ahead=previous&&!immediate?Math.min(20,260/Math.max(1,now-stamp)):0
    const prev=previous
    previous=v;stamp=now
    last=key;pending=false
    const blocks=limits.slice()
    const placed:Box[]=[]
    const spacing=w<400?8:w<600?10:15
    // At national scale most local stops are only a few pixels apart.
    // Reserve label space for high-activity stops and reveal smaller stops
    // as the projected area grows. All stops remain available for picking.
    const limit=national?Math.min(labels.length,Math.max(32,Math.ceil(14e6*v.scale*v.scale))):labels.length
    for(const s of labels){
      s.x=v.x+v.scale*s.p.x;s.y=v.y+v.scale*s.p.y
      if(s.order>=limit)continue
      const radius=Math.max(4,v.r*(s.hub?65:32))
      if(s.x>=-radius&&s.x<=w+radius&&s.y>=-radius&&s.y<=h+radius)
        blocks.push({x:s.x-radius,y:s.y-radius,w:radius*2,h:radius*2})
    }
    if(national){
      const pad=10+v.r*35
      visible=segments.filter(({a,b})=>Math.max(a.x,b.x)>=-pad&&Math.min(a.x,b.x)<=w+pad&&
        Math.max(a.y,b.y)>=-pad&&Math.min(a.y,b.y)<=h+pad)
    }
    // Place incumbents first. Keep their side while it fits, even when an
    // earlier candidate becomes available. Newcomers need additional space.
    for(const keep of [true,false])for(const s of priority){
      if((s.anchor>=0)!==keep)continue
      const width=v.opening?Math.min(s.width,Math.floor(w*.5)):s.width
      const gap=Math.max(9,(s.hub?65:48)*v.r+6)
      let found=-1
      if(show&&s.order<limit&&s.id!==selected&&s.x>0&&s.x<w&&s.y>0&&s.y<h&&now>=s.retry){
        for(let k=keep?s.anchor:0;k<(keep?s.anchor+1:v.opening||limit<labels.length?24:8);k++){
          // At the opening junction try a wider ring before allowing
          // a haloed name across a track. Never cover a stop or control.
          const side=k%8
          const offset=gap+(k>=8&&k<16?14:0)
          const x=s.x+(side===0||side===4||side===7?offset:side===2||side===3?-width/2:-offset-width)
          const y=s.y+(side<2?-10:side===2||side===4||side===6?offset:-offset-20)
          const box={x,y,w:width,h:20}
          const margin=keep?2:7
          if(x<margin||y<margin||x+width>w-margin||y+20>h-margin)continue
          const space=keep?3:spacing
          const padded={x:x-space,y:y-space,w:width+2*space,h:20+2*space}
          if(placed.some(b=>overlaps(b,padded))||blocks.some(b=>overlaps(b,box))||
             k<16&&crosses(box,Math.max(2,v.r*35)+(keep?0:2)))continue
          // Avoid admitting a label that is already leaving the viewport
          // or about to pass underneath fixed controls during the zoom.
          if(!keep&&ahead&&prev){
            const fx=x+(s.x-(prev.x+prev.scale*s.p.x))*ahead
            const fy=y+(s.y-(prev.y+prev.scale*s.p.y))*ahead
            if(fx<4||fy<4||fx+width>w-4||fy+20>h-4||
               limits.some(b=>overlaps(b,{x:fx,y:fy,w:width,h:20})))continue
          }
          found=k
          if(!keep&&!immediate){
            if(s.candidate!==k){s.candidate=k;s.since=now}
            if(now-s.since<100){pending=true;break}
          }
          if(!keep||v.opening!==prev?.opening){
            s.label.dataset.anchor=String(k)
            s.label.style.maxWidth=width<s.width?width+'px':''
            s.label.style.textOverflow=width<s.width?'ellipsis':''
            s.label.style.overflow=width<s.width?'hidden':''
          }
          s.anchor=k
          placed.push(box)
          s.label.style.transform='translate('+x+'px,'+y+'px)'
          if(s.label.hidden)s.label.hidden=false
          break
        }
      }
      if(found<0){
        if(keep){s.retry=now+240;s.anchor=-1}
        if(s.retry>now)pending=true
        s.candidate=-1
        if(!s.label.hidden)s.label.hidden=true
      }
    }
    if(layer.style.visibility!=='visible')layer.style.visibility='visible'
    selection=selected
    positionHint()
  }
  return {layout,refresh,nearest,clear:()=>hint(-1)}
}
