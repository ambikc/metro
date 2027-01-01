import type {ShowFeature} from './map-explore.ts'
import {observations} from './analysis.ts'
import type {Day} from './engine.ts'
import {createAtlas, rankedStations, ranking} from './insights/atlas.ts'
import {clock, element, format, selectField, type Choice} from './insights/controls.ts'
import {renderPulse, sum} from './insights/pulse.ts'

function hourBasis(day: Day, city: string) {
  if (day.profile) return 'estimated start'
  if (city === 'shanghai') return 'inferred entry'
  if (city === 'utara' || city === 'komuter') return 'transaction'
  return 'exit'
}

export function insights(root: HTMLElement, day: Day, city: string, mode: string, selected: number, show?: ShowFeature) {
  const demand = day.date ? observations(day) : undefined
  const map = createAtlas(day)
  const compare = mode === 'compare'
  const stations = day.names.map((name, i): Choice => [i, name]).sort((a, b) => a[1].localeCompare(b[1]))
  const volumes = demand
    ? demand.daily.map(sum)
    : day.names.map((_, id) => day.lines.filter(line => line.ids.includes(id)).length)
  const start = selected >= 0 ? selected : volumes.indexOf(Math.max(...volumes))
  const hours = demand?.hours.map((h): Choice => [h, clock(h)]) ?? []
  const fields = element(root, 'div', '', 'fields')
  const body = element(root, 'div')
  const first = compare
    ? selectField(fields, 'Morning', hours, 8)
    : selectField(fields, 'From station', stations, start)

  function pick(id:number){
    first.value=String(id)
    first.dispatchEvent(new Event('change',{bubbles:true}))
  }
  function secondField() {
    if (mode === 'pulse') return null
    if (compare) return selectField(fields, 'Evening', hours, 17)
    const label = day.profile ? 'Start hour' : 'Source hour'
    return selectField(fields, label, [[-1, 'Whole day'], ...hours], -1)
  }
  const second = secondField()
  let station=-1
  let timer = 0
  function stop() {
    clearInterval(timer)
    timer = 0
  }

  function renderComparison(morning: number, evening: number) {
    if (!demand || !second) return
    const times = [morning, evening]
    const rows = times.map(hour => demand.at[demand.hours.indexOf(hour)])
    const max = Math.max(...rows[0], ...rows[1])
    show?.({counts:rows[0],second:rows[1],pick:id=>{station=id;draw()},
      caption:(station<0?'Tap a station':day.names[station])+' · Teal '+clock(morning)+(station<0?'':' — '+format(rows[0][station]))+
        ' · Orange '+clock(evening)+(station<0?'':' — '+format(rows[1][station]))})
    const pair = element(body, 'div', '', 'pair')
    rows.forEach((row, i) => {
      const column = element(pair, 'div')
      element(column, 'h3', clock(times[i]) + ' · ' + format(sum(row)))
      map(column, row, max)
      ranking(column, day.names, row)
    })

    const play = element(body, 'button', timer ? 'Pause comparison' : 'Play paired hours')
    play.onclick = () => {
      if (timer) {
        stop()
        draw()
        return
      }
      let tick = 0
      timer = window.setInterval(() => {
        tick++
        if (tick > 3 || !times.every(hour => demand.hours.includes(hour + tick))) {
          stop()
        } else {
          first.value = String(morning + tick)
          second.value = String(evening + tick)
        }
        draw()
      }, 1800)
      play.textContent = 'Pause comparison'
    }
    element(body, 'p', 'Destination totals on a shared scale. Play advances both sides together by up to three hours.')
  }

  function renderDestinations(origin: number, hour: number) {
    if (!demand) return
    const matrix = hour < 0 ? demand.daily : demand.byHour.get(hour)!
    const counts = matrix[origin]
    const targets = rankedStations(counts).filter(id => id !== origin).slice(0, 8)
    element(body, 'h3', format(sum(counts)) + ' journeys from ' + day.names[origin])
    const split = element(body, 'div', '', 'split')
    show?.({pick,origin,targets,counts,focus:[origin,...targets],caption:day.names[origin]+' · '+format(sum(counts))+' journeys'})
    map(split, counts, Math.max(...counts), {origin, targets})
    ranking(split, day.names, counts)
    element(body, 'p', 'Black marks the origin. Larger circles mean more journeys. Arcs link the top eight other destinations and do not trace train routes.')
  }

  function draw() {
    body.replaceChildren()
    const a = Number(first.value)
    const b = second ? Number(second.value) : -1
    if (!demand) return
    if (compare) renderComparison(a, b)
    else if (mode === 'pulse') {
      const nearby=day.lines.flatMap(l=>{const i=l.ids.indexOf(a);return i<0?[]:l.ids.slice(Math.max(0,i-2),i+3)})
      renderPulse(body, day.names, demand, a, text=>show?.({pick,origin:a,focus:nearby,caption:day.names[a]+' · '+text}))
    }
    else renderDestinations(a, b)
    const basis = hourBasis(day, city)
    const detail = day.profile ? 'Timings are estimates.' : 'Includes same-station records. +1 denotes the next calendar day.'
    element(body, 'p', 'Mapped station pairs only · grouped by ' + basis + ' hour. ' + detail, 'note')
  }

  fields.onchange = () => {
    stop()
    draw()
  }
  draw()
  return stop
}
