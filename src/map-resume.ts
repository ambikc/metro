// Hold the tour clock during input. Ease away the remaining manual offset
// incrementally so a second gesture can take over from the current frame.
export function mapResume(){
  let deadline=0,remaining=1
  const held=new Set<number>()
  function defer(){
    deadline=performance.now()+3000
    remaining=1
  }
  window.addEventListener('pointerdown',e=>{held.add(e.pointerId);defer()},true)
  for(const name of ['pointerup','pointercancel'] as const)
    window.addEventListener(name,e=>{held.delete(e.pointerId);defer()},true)
  window.addEventListener('blur',()=>{held.clear();defer()})
  window.addEventListener('wheel',defer,{capture:true,passive:true})
  window.addEventListener('keydown',defer,true)
  return (now:number,scene:{easePan:(ratio:number)=>void},finish:()=>void)=>{
    if(held.size||now<deadline||document.hidden||
       document.querySelector('#cityList:popover-open'))return
    const t=Math.min(1,(now-deadline)/850)
    if(t===1){finish();remaining=1;return}
    const next=1-t*t*(3-2*t)
    scene.easePan(next/remaining)
    remaining=next
  }
}

export function compactControls(){
  const aside=document.querySelector('aside')!
  const more=document.createElement('button')
  more.id='mapMore'
  const toggle=(open:boolean)=>{
    if(open)document.body.classList.remove('clear-map','quiet')
    more.textContent=open?'Done':'More'
    more.setAttribute('aria-expanded',String(open))
    document.body.classList.toggle('map-expanded',open)
  }
  toggle(false)
  more.onclick=()=>toggle(more.getAttribute('aria-expanded')!=='true')
  aside.prepend(more)
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!document.querySelector('dialog[open],:popover-open'))toggle(false)
  })
  matchMedia('(max-width:539px), (max-width:760px) and (min-height:621px)').addEventListener('change',()=>toggle(false))
  document.querySelector('main')!.addEventListener('pointerdown',()=>toggle(false))
}
