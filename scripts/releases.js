// Public data are opt-in, separate from private local builds and caches.
const november=['2026-11-17','2026-11-18','2026-11-19']
export const releases={
  bay:{dates:['2026-03-02','2026-03-03','2026-03-04','2026-03-05','2026-03-06'],note:'PUBLIC-BART'},
  komuter:{dates:november,note:'MALAYSIA'},
  utara:{dates:november,note:'MALAYSIA'},
  shanghai:{dates:['2017-05-01','2017-05-02','2017-05-03'],note:'SHANGHAI'},
  taipei:{dates:['2022-03-01','2022-03-02','2022-03-03'],note:'TAIPEI'}
}

// Historical 2022 files remain at their original URLs. New files are
// namespaced because dates can also exist in the Bay Area release.
const held=new Set(['2025-12-31','2026-01-01','2026-06-29','2026-06-30'])
export const taipeiDates=Array.from({length:365},(_,i)=>
  new Date(Date.UTC(2025,10,1+i)).toISOString().slice(0,10)).filter(d=>!held.has(d))
