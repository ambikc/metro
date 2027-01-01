import {track} from '../tracks.ts'
import {palette} from '../lanes.ts'
import type {Day, Point} from '../engine.ts'
import {element, format} from './controls.ts'

const ink = '#232820'
const mint = '#007a69'
const red = '#c7442d'
const svgNS = 'http://www.w3.org/2000/svg'
type Counts = ArrayLike<number>
type Overlay = {origin: number, targets: number[]}

function shape(tag: 'svg' | 'polyline' | 'path' | 'circle', attrs: Record<string, string | number>) {
  const node = document.createElementNS(svgNS, tag)
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value))
  return node
}

function arc([x, y]: Point, [u, v]: Point) {
  const cx = (x + u) / 2 + (v - y) * .2
  const cy = (y + v) / 2 - (u - x) * .2
  return shape('path', {
    d: ['M', x, y, 'Q', cx, cy, u, v].join(' '),
    stroke: ink, 'stroke-dasharray': '5 4', fill: 'none', 'stroke-width': 2
  })
}

// Build the projection once per open panel. A comparison reuses both the
// geometry and a common maximum, so marker areas are comparable across hours.
export function createAtlas(day: Day) {
  const points: Point[] = []
  const lines = day.lines.map(line => {
    const route = track(line)
    line.ids.forEach((id, i) => {
      const {x, y} = route.pose(route.stops[i])
      points[id] = [x, y]
    })
    return {points: route.p, color: palette[line.key]}
  })
  const xs = points.map(p => p[0])
  const ys = points.map(p => p[1])
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  const width = Math.max(...xs) - left
  const height = Math.max(...ys) - top
  const scale = Math.min(490 / width, 300 / height)
  const project = ([x, y]: Point): Point => [
    270 + (x - left - width / 2) * scale,
    175 + (y - top - height / 2) * scale
  ]
  const stations = points.map(project)
  const rails = lines.map(line => shape('polyline', {
    fill: 'none', stroke: line.color, 'stroke-width': 3, opacity: .45,
    points: line.points.map(p => project(p).map(Math.round).join(',')).join(' ')
  }))

  return (parent: HTMLElement, counts: Counts, maximum: number, overlay?: Overlay) => {
    const svg = shape('svg', {
      viewBox: '0 0 540 350', role: 'img', 'aria-label': 'Station activity by relative magnitude'
    })
    element(parent, 'div', '', 'atlas').append(svg)
    for (const rail of rails) svg.append(rail.cloneNode())
    if (overlay) {
      for (const id of overlay.targets) svg.append(arc(stations[overlay.origin], stations[id]))
    }
    const marks = stations.map(([x, y], id) => {
      const count = counts[id]
      const origin = id === overlay?.origin
      const radius = 2 + 15 * Math.sqrt(Math.abs(count) / Math.max(1, maximum))
      const fill = count < 0 ? red : count > 0 ? mint : '#fffaea'
      const dot = shape('circle', {
        cx: x, cy: y, r: origin ? 9 : radius, fill: origin ? ink : fill,
        'fill-opacity': .82, stroke: count ? 'white' : ink, 'data-point': id
      })
      const title = document.createElementNS(svgNS, 'title')
      title.textContent = day.names[id] + ' · ' + format(count)
      dot.append(title)
      svg.append(dot)
      return dot
    })
    if (overlay) svg.append(marks[overlay.origin])
  }
}

export function rankedStations(counts: Counts) {
  return Array.from({length: counts.length}, (_, i) => i)
    .filter(i => counts[i] !== 0)
    .sort((a, b) => Math.abs(counts[b]) - Math.abs(counts[a]))
}

export function ranking(parent: HTMLElement, names: string[], counts: Counts, signed = false) {
  const order = rankedStations(counts)
  const list = element(parent, 'div', '', 'ranks')
  if (!order.length) {
    element(list, 'p', 'No activity in this selection.')
    return
  }

  const dots = parent.querySelectorAll<SVGCircleElement>('[data-point]')
  const byStation = new Map(Array.from(dots, dot => [Number(dot.dataset.point), dot]))
  for (const id of order) {
    const count = counts[id]
    const row = element(list, 'div')
    row.style.setProperty('--amount', Math.abs(count / counts[order[0]]) * 100 + '%')
    row.style.setProperty('--tint', count < 0 ? '#e269432b' : '#19856922')
    element(row, 'span', names[id])
    element(row, 'b', (signed && count > 0 ? '+' : '') + format(count))
    const dot = byStation.get(id)
    if (!dot) continue

    row.tabIndex = 0
    row.onfocus = row.onmouseenter = row.onclick = () => {
      for (const item of parent.querySelectorAll('.focusPoint')) item.classList.remove('focusPoint')
      dot.classList.add('focusPoint')
      dot.parentNode!.appendChild(dot)
      row.classList.add('focusPoint')
    }
  }
}
