export function element<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement, tag: K, text = '', className = ''
) {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  parent.append(node)
  return node
}

export type Choice = [value: number, label: string]

export function selectField(parent: HTMLElement, label: string, choices: Choice[], value: number) {
  const field = element(parent, 'label', label)
  const select = element(field, 'select')
  for (const [key, name] of choices) select.add(new Option(name, String(key)))
  select.value = String(value)
  return select
}

export const format = (count: number) => count.toLocaleString('en-US')

// A service day can continue past midnight. Keep the source hour as the key.
export const clock = (hour: number) =>
  String(hour % 24).padStart(2, '0') + ':00' + (hour >= 24 ? ' +1' : '')
