// Use the browser's top layer for dismissal and stacking, with our own
// placement so the list never flips above the city heading.
export function cityPicker(current:string, labels:Record<string,string>, choose:(id:string)=>void){
  const trigger=document.querySelector<HTMLButtonElement>('#cityPicker')!
  const menu=document.querySelector<HTMLElement>('#cityList')!
  trigger.value=current
  trigger.setAttribute('aria-label','Choose metro city, '+labels[current])
  const options=Object.entries(labels).map(([id,label])=>{
    const item=document.createElement('div')
    item.id='metro-'+id
    item.dataset.city=id
    item.role='option'
    item.ariaSelected=String(id===current)
    const [name,...detail]=label.split(' · ')
    const title=document.createElement('strong')
    title.textContent=name
    item.append(title,detail.length?' · '+detail.join(' · '):'')
    item.onclick=()=>{
      menu.hidePopover()
      trigger.focus({preventScroll:true})
      if(id!==current)choose(id)
    }
    menu.append(item)
    return item
  })
  let active=options.findIndex(item=>item.dataset.city===current)
  function highlight(index:number){
    options[active]?.classList.remove('active')
    active=Math.max(0,Math.min(index,options.length-1))
    const item=options[active]
    item.classList.add('active')
    menu.setAttribute('aria-activedescendant',item.id)
    item.scrollIntoView({block:'nearest'})
  }
  function position(){
    if(!menu.matches(':popover-open'))return
    const box=trigger.getBoundingClientRect()
    const top=box.bottom+5
    const viewport=window.visualViewport
    const bottom=viewport?viewport.height+viewport.offsetTop:innerHeight
    menu.style.top=top+'px'
    menu.style.left=Math.max(8,Math.min(box.left,innerWidth-menu.offsetWidth-8))+'px'
    menu.style.maxHeight=Math.max(0,bottom-top-12)+'px'
    highlight(active)
  }
  window.addEventListener('resize',position)
  window.visualViewport?.addEventListener('resize',position)
  new ResizeObserver(position).observe(trigger)
  let search='',last=0
  trigger.popoverTargetElement=menu
  menu.addEventListener('beforetoggle',e=>{
    trigger.ariaExpanded=String((e as ToggleEvent).newState==='open')
  })
  trigger.onclick=e=>{
    e.preventDefault()
    if(menu.matches(':popover-open')){menu.hidePopover();return}
    menu.showPopover()
    search=''
    highlight(options.findIndex(item=>item.dataset.city===current))
    position()
    menu.focus({preventScroll:true})
  }
  trigger.onkeydown=e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();trigger.click()}
  }
  menu.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Tab'){menu.hidePopover();trigger.focus();return}
    if(e.ctrlKey||e.altKey||e.metaKey)return
    e.preventDefault()
    switch(e.key){
      case 'Escape':menu.hidePopover();trigger.focus();break
      case 'Enter':case ' ':options[active].click();break
      case 'ArrowDown':highlight(active+1);break
      case 'ArrowUp':highlight(active-1);break
      case 'Home':highlight(0);break
      case 'End':highlight(options.length-1);break
      default:
        if(e.key.length!==1)return
        search=(performance.now()-last<650?search:'')+e.key.toLowerCase()
        last=performance.now()
        const index=options.findIndex(item=>item.textContent?.toLowerCase().startsWith(search))
        if(index>=0)highlight(index)
    }
  }
  return trigger
}
