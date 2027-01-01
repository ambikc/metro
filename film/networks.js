// These runs belong to the reviewed replay, not an operating timetable.
export const films={
  switzerland:{title:'Switzerland',label:'Zürich S9',line:'ch016',station:'Zürich HB',start:525,clock:540.95,cover:6,source:'SWITZERLAND'},
  bay:{title:'Bay Area',label:'BART Blue Line',line:'bartBlue',station:'Powell St',start:500,clock:540,cover:6,source:'PUBLIC-BART'},
  bengaluru:{title:'Bengaluru',label:'Purple Line',line:'purple',station:'Majestic',start:515,clock:540,cover:8},
  chennai:{title:'Chennai',label:'Blue Line',line:'cmrlBlue',station:'High Court',start:522,clock:540.9,cover:8},
  delhi:{title:'Delhi',label:'Yellow Line',line:'dlYellow',station:'Kashmere Gate',start:522,clock:540.9,cover:8},
  hyderabad:{title:'Hyderabad',label:'Red Line',line:'hydRed',station:'Ameerpet',start:522,clock:540,cover:6},
  komuter:{title:'Klang Valley',label:'KTM Komuter',line:'ktmKlang',station:'KL Sentral',start:445,clock:540,cover:8,source:'MALAYSIA'},
  madrid:{title:'Madrid',label:'Línea 10',line:'mad10A',station:'Alonso Martínez',start:525,clock:540.9,cover:6,source:'MADRID'},
  mumbai:{title:'Mumbai',label:'Line 3',line:'mum3',station:'Siddhivinayak',start:516,clock:540,cover:6},
  utara:{title:'Northern Malaysia',label:'Komuter Utara',line:'ktmIpoh',station:'Simpang Ampat',start:460,clock:540,cover:9,rate:2,source:'MALAYSIA'},
  taipei:{title:'Taipei',label:'Green Line',line:'jade',station:'中山',start:515,clock:540,cover:7,source:'TAIPEI'}
}
export const datasets={
  switzerland:'switzerland/profiles.json',madrid:'madrid/profiles.json',
  bay:'bay/2026-11-30.json',komuter:'komuter/2026-11-30.json',
  utara:'utara/2026-11-30.json',taipei:'taipei/2026-11-30.bin'
}
export const notes=city=>'https://metro.ambarish.io/'+(films[city].source||'INDIA')+'.txt'
