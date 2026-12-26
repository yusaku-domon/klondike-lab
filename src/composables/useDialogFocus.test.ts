// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { useDialogFocus } from './useDialogFocus'

const Dialog = defineComponent({
  props: { name: { type: String, required: true } },
  emits: ['escape'],
  setup(_, { emit }) {
    const el = ref<HTMLElement | null>(null)
    useDialogFocus(el, () => emit('escape'))
    return { el }
  },
  template: `<div ref="el" tabindex="-1" :data-testid="name">
    <button :data-testid="name + '-first'">1</button>
    <button disabled>x</button>
    <button :data-testid="name + '-last'">2</button>
  </div>`,
})

let unmount = () => {}
afterEach(() => unmount())

async function mountHost() {
  const onEscape = vi.fn()
  const Host = defineComponent({
    components: { Dialog },
    setup: () => ({ outer: ref(false), inner: ref(false), onEscape }),
    template: `<button data-testid="opener">open</button>
      <Dialog v-if="outer" name="outer" @escape="onEscape('outer')" />
      <Dialog v-if="inner" name="inner" @escape="onEscape('inner')" />`,
  })
  const wrapper = mount(Host, { attachTo: document.body })
  unmount = () => wrapper.unmount()
  const el = (id: string) => wrapper.get<HTMLElement>(`[data-testid="${id}"]`).element
  const show = async (state: { outer?: boolean; inner?: boolean }) => {
    Object.assign(wrapper.vm, state)
    await nextTick()
    await nextTick()
  }
  return { el, show, onEscape }
}

function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  ;(document.activeElement ?? document.body).dispatchEvent(event)
  return event
}

describe('useDialogFocus', () => {
  it('focuses the dialog itself on open — not a button Enter could trigger — and returns focus on close', async () => {
    const { el, show } = await mountHost()
    el('opener').focus()

    await show({ outer: true })
    expect(document.activeElement).toBe(el('outer'))

    await show({ outer: false })
    expect(document.activeElement).toBe(el('opener'))
  })

  it('starts on the element it is given, and includes it when Tab wraps around', async () => {
    const Reader = defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null)
        const text = ref<HTMLElement | null>(null)
        useDialogFocus(el, () => {}, text)
        return { el, text }
      },
      template: `<div ref="el" tabindex="-1">
        <button data-testid="close">x</button>
        <div ref="text" tabindex="0" data-testid="text">long</div>
      </div>`,
    })
    const wrapper = mount(Reader, { attachTo: document.body })
    unmount = () => wrapper.unmount()
    const text = wrapper.get('[data-testid="text"]').element
    const close = wrapper.get('[data-testid="close"]').element
    await nextTick()
    expect(document.activeElement).toBe(text)

    press('Tab')
    expect(document.activeElement).toBe(close)
    press('Tab', { shiftKey: true })
    expect(document.activeElement).toBe(text)
  })

  it('knows that Tab stops only once in a group of radio buttons, on the chosen one', async () => {
    const Choice = defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null)
        useDialogFocus(el, () => {})
        return { el }
      },
      template: `<div ref="el" tabindex="-1">
        <button data-testid="close">x</button>
        <input type="radio" name="back" data-testid="chosen" checked />
        <input type="radio" name="back" />
      </div>`,
    })
    const wrapper = mount(Choice, { attachTo: document.body })
    unmount = () => wrapper.unmount()
    const close = wrapper.get<HTMLElement>('[data-testid="close"]').element
    const chosen = wrapper.get<HTMLElement>('[data-testid="chosen"]').element

    await nextTick()

    // The browser would skip the last radio button and leave the dialog.
    chosen.focus()
    expect(press('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(close)

    press('Tab', { shiftKey: true })
    expect(document.activeElement).toBe(chosen)
  })

  it('wraps Tab at both ends, skipping disabled controls', async () => {
    const { el, show } = await mountHost()
    await show({ outer: true })

    el('outer-last').focus()
    expect(press('Tab').defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(el('outer-first'))

    press('Tab', { shiftKey: true })
    expect(document.activeElement).toBe(el('outer-last'))
  })

  it('leaves Tab to the browser between controls inside the dialog', async () => {
    const { el, show } = await mountHost()
    await show({ outer: true })
    el('outer-first').focus()

    expect(press('Tab').defaultPrevented).toBe(false)
  })

  it('pulls focus back in when Tab is pressed after focus was lost to the page', async () => {
    const { el, show } = await mountHost()
    await show({ outer: true })
    el('outer').blur()

    press('Tab')
    expect(document.activeElement).toBe(el('outer-first'))
  })

  it('sends Escape to the topmost dialog only, and keeps it from anything behind', async () => {
    const { show, onEscape } = await mountHost()
    const behind = vi.fn()
    document.addEventListener('keydown', behind)

    await show({ outer: true })
    await show({ inner: true })
    press('Escape')
    expect(onEscape.mock.calls).toEqual([['inner']])

    await show({ inner: false })
    press('Escape')
    expect(onEscape.mock.calls).toEqual([['inner'], ['outer']])
    expect(behind).not.toHaveBeenCalled()

    await show({ outer: false })
    press('Escape')
    expect(onEscape).toHaveBeenCalledTimes(2)
    expect(behind).toHaveBeenCalledTimes(1)
    document.removeEventListener('keydown', behind)
  })
})
