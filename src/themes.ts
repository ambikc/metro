// Only map colors are needed in the render loop. CSS handles the interface.
const themes={
  calm:{map:'#fff6e4',sheet:'#fffaf0',ink:'#272420',guide:'#e7e1d5',link:'#cfc9bb',accent:'#a3400d'},
  simple:{map:'#f8fafc',sheet:'#ffffff',ink:'#172535',guide:'#e7ebf0',link:'#bac9d9',accent:'#184cc1'},
  retro:{map:'#f9e3ba',sheet:'#ffedc9',ink:'#392918',guide:'#edd4a6',link:'#ad8862',accent:'#9b3413'},
  futuristic:{map:'#0b1324',sheet:'#0b1324',ink:'#e0faff',guide:'#192c43',link:'#55718f',accent:'#ffc169'}
}
type Theme=keyof typeof themes
export let theme=themes.calm
export const night=()=>theme===themes.futuristic
export const passengerColors=['#201a18','#ef9a16','#006caa','#08752f','#59d6ff','#79f58b']
export const gateColor=(exit:boolean)=>(night()?4:2)+Number(exit)
const storageKey='metro.motion.theme'
const valid=(key?:string|null):key is Theme=>!!key&&Object.hasOwn(themes,key)

function setup(){
  const picker=document.querySelector<HTMLDialogElement>('#themes')!
  const button=document.querySelector<HTMLButtonElement>('#theme')!
  const options=picker.querySelectorAll<HTMLButtonElement>('[data-skin]')
  function apply(key:Theme){
    theme=themes[key]
    document.documentElement.dataset.theme=key
    options.forEach(el=>{
      const chosen=el.dataset.skin===key
      el.setAttribute('aria-pressed',String(chosen))
      if(chosen)button.ariaLabel='Theme · '+el.textContent!.trim()
    })
  }
  let key:string|null=null
  try{key=localStorage.getItem(storageKey)}catch{/* Storage can be unavailable in private windows. */}
  apply(valid(key)?key:'calm')
  button.onclick=()=>{
    picker.showModal()
    picker.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
  }
  options.forEach(el=>el.onclick=()=>{
    const key=el.dataset.skin
    picker.close()
    if(!valid(key)||theme===themes[key])return
    try{localStorage.setItem(storageKey,key)}catch{/* Keep this page's preference. */}
    const update=()=>{
      apply(key)
      // Remeasure controls and redraw paused canvases using the existing resize path.
      window.dispatchEvent(new Event('resize'))
    }
    if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      document.startViewTransition(update)
    else update()
  })
}
if(typeof document!=='undefined'&&document.getElementById('themes'))setup()
