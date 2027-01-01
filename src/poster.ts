import type {Day,Run} from './engine.ts'
import {watchActivity} from './watch.ts'
import {networkTracks} from './tracks.ts'
import {palette} from './lanes.ts'
import {theme} from './themes.ts'
import {sources} from './profiles.ts'
import {credits} from './clip.ts'
import {element} from './insights/controls.ts'

// Each spoke is one 15-minute bin. Keep credits in the raster itself so
// attribution travels with the original drawing when the file is shared.
export function poster(panel:HTMLElement,day:Day,runs:Run[],city:string,title:string){
  if(document.body.dataset.online===undefined)return ()=>{}
  const tracks=networkTracks(day.lines),points=tracks.flatMap(t=>t.p)
  const {total}=watchActivity(day,runs)
  const peak=Math.max(1,...total)
  const paper=element(panel,'canvas','','artprint')
  paper.width=1600;paper.height=2000
  paper.ariaLabel=title+' network encircled by modeled station activity'
  const c=paper.getContext('2d')!
  const save=element(panel,'a','Save poster · PNG')
  save.download='metro-dna-'+city+'-'+day.date+'.png'
  const swap=element(panel,'button','Invert paper')
  swap.style.marginLeft='14px'
  element(panel,'p','Read clockwise from the top. Each spoke shows 15 minutes of estimated boardings and exits. Longer spokes mean a busier network.','note')
  let dark=theme.map==='#0b1324',url='',rev=0
  function release(){if(url)URL.revokeObjectURL(url);url=''}
  function draw(){
    const ink=dark?'#fff5df':'#182f33',paperColor=dark?'#0c1d2b':'#fff7e6'
    const accent=dark?'#8bead9':'#16766e'
    c.fillStyle=paperColor;c.fillRect(0,0,1600,2000)
    c.textAlign='center'
    function text(label:string,y:number,font:string,color=ink){
      c.fillStyle=color;c.font=font;c.fillText(label,800,y,1440)
    }
    text('M E T R O   I N   M O T I O N     /     D N A',90,'bold 26px system-ui',accent)
    text(title,238,'138px Georgia,serif')
    text(day.names.length+' stations     ·     '+(day.profile||(day.period?day.period+' · Estimate':day.date))+'     ·     08:00 – 21:00',307,'35px system-ui')
    c.save();c.translate(800,1050);c.lineCap='round';c.lineJoin='round'
    for(let j=0;j<total.length;j++){
      c.strokeStyle=j===total.indexOf(peak)?'#ff923a':accent
      c.lineWidth=16;c.globalAlpha=.32+.68*total[j]/peak
      c.beginPath();c.moveTo(0,-557);c.lineTo(0,-562-125*total[j]/peak);c.stroke()
      c.rotate(2*Math.PI/total.length)
    }
    c.globalAlpha=1
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
    const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2
    const scale=516/Math.max(...points.map(([a,b])=>Math.hypot(a-x,b-y)))
    tracks.forEach(({p,indices},i)=>{
      c.strokeStyle=palette[day.lines[i].key]
      c.lineWidth=8;c.beginPath()
      for(const [a,b] of p)c.lineTo((a-x)*scale,(b-y)*scale)
      c.stroke()
      c.lineWidth=3;c.fillStyle=paperColor
      for(const j of indices){
        c.beginPath();c.arc((p[j][0]-x)*scale,(p[j][1]-y)*scale,5,0,2*Math.PI)
        c.fill();c.stroke()
      }
    })
    c.restore()
    text('Modeled boardings + exits   /   15 min clockwise from 08:00   /   Orange marks peak',1810,'600 27px system-ui')
    const lines=sources[city]?[sources[city].credit]:credits[city][2]
    lines.forEach((s,i)=>text(s,1852+i*30,'24px system-ui'))
    text('Adapted visualization · metro.ambarish.io/?city='+city+' · Data & method',1968,'24px system-ui',accent)
    const id=++rev
    release();save.removeAttribute('href')
    paper.toBlob(blob=>{
      if(id!==rev||!blob)return
      url=URL.createObjectURL(blob);save.href=url
    })
  }
  swap.onclick=()=>{dark=!dark;draw()}
  draw()
  return ()=>{rev++;release()}
}
