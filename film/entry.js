// The public app reloads on network changes. Match its current network,
// including links opened with a date instead of a city.
if(document.body.hasAttribute('data-online')){
  const query=new URLSearchParams(location.search)
  const cities=JSON.parse(document.body.dataset.cities)
  const selected=Object.keys(cities).find(id=>cities[id].includes(query.get('date')))
  const city=query.get('city')||selected||Object.keys(cities)[0]
  const link=document.createElement('a')
  link.href='./film.html?city='+encodeURIComponent(city)
  link.target='_blank'
  link.rel='noopener'
  link.textContent='Make a 24-second Calm loop ↗'
  link.id='morningFilm'
  link.style.cssText='align-items:center;justify-content:center;min-height:40px;margin:0 0 12px;padding:4px 12px;border:1px solid var(--border);border-radius:12px;color:inherit;font-size:14px;font-weight:600'
  const tools=document.querySelector('#tools')
  const display=()=>{link.style.display=['postcard','film'].includes(tools.dataset.mode)?'flex':'none'}
  display()
  document.querySelector('#toolName').after(link)
  new MutationObserver(display).observe(tools,{attributes:true,attributeFilter:['data-mode']})
}
