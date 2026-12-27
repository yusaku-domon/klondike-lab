// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import Sidebar from './Sidebar.vue'

function mountSidebar(open = false) {
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(Sidebar, { props: { open }, global: { plugins: [pinia] } })
}

beforeEach(() => {
  localStorage.clear()
})

describe('Sidebar', () => {
  it('renders as a closed <aside> when the open prop is false', () => {
    const wrapper = mountSidebar(false)

    const aside = wrapper.get('aside#app-sidebar')
    expect(aside.classes()).not.toContain('sidebar--open')
    expect(wrapper.find('[aria-label="Settings"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Seed"]').exists()).toBe(false)
  })

  it('shows the menu items when open', async () => {
    const wrapper = mountSidebar(true)

    const aside = wrapper.get('aside#app-sidebar')
    expect(aside.classes()).toContain('sidebar--open')
    expect(wrapper.find('[aria-label="Restart"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="Settings"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="Seed"]').exists()).toBe(true)
  })

  it('emits close on Escape while open, but not while closed', async () => {
    const wrapper = mountSidebar(false)
    await document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toBeUndefined()

    await wrapper.setProps({ open: true })
    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    await document.dispatchEvent(escape)
    expect(wrapper.emitted('close')).toHaveLength(1)
    // So that the same press doesn't clear the selection on the board too.
    expect(escape.defaultPrevented).toBe(true)
  })

  it('emits select("restart") when the Restart menu item is clicked', async () => {
    const wrapper = mountSidebar(true)

    await wrapper.get('[aria-label="Restart"]').trigger('click')

    expect(wrapper.emitted('select')).toEqual([['restart']])
  })

  it('emits select("statistics") when the Statistics menu item is clicked', async () => {
    const wrapper = mountSidebar(true)

    await wrapper.get('[aria-label="Statistics"]').trigger('click')

    expect(wrapper.emitted('select')).toEqual([['statistics']])
  })

  it('emits select("settings") when the Settings menu item is clicked', async () => {
    const wrapper = mountSidebar(true)

    await wrapper.get('[aria-label="Settings"]').trigger('click')

    expect(wrapper.emitted('select')).toEqual([['settings']])
  })

  it('emits select("seed") when the Seed menu item is clicked', async () => {
    const wrapper = mountSidebar(true)

    await wrapper.get('[aria-label="Seed"]').trigger('click')

    expect(wrapper.emitted('select')).toEqual([['seed']])
  })

  it('emits select("how-to-play") when the How to Play menu item is clicked', async () => {
    const wrapper = mountSidebar(true)

    await wrapper.get('[aria-label="How to Play"]').trigger('click')

    expect(wrapper.emitted('select')).toEqual([['how-to-play']])
  })

  it('emits select("daily") when Daily Deal is clicked, and says whether it is still to be cleared', async () => {
    const wrapper = mountSidebar(true)
    await wrapper.get('[aria-label="Daily Deal"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['daily']])

    await wrapper.setProps({ dailyPending: true })
    expect(wrapper.get('[aria-label="Daily Deal, not cleared yet"]').find('.pending-mark').exists()).toBe(true)
  })

  it('emits select("about") when the About menu item is clicked', async () => {
    const wrapper = mountSidebar(true)

    await wrapper.get('[aria-label="About"]').trigger('click')

    expect(wrapper.emitted('select')).toEqual([['about']])
  })

  describe('in-panel close button', () => {
    function closeButton(wrapper: ReturnType<typeof mountSidebar>) {
      return wrapper.get('.sidebar-close')
    }

    it('renders inside the <aside> (not as a sibling) only while open, with the closing label/icon', () => {
      const wrapper = mountSidebar(true)
      const aside = wrapper.get('aside#app-sidebar')
      const button = closeButton(wrapper)

      expect(aside.findAll('.sidebar-close')).toHaveLength(1)
      expect(button.attributes('aria-label')).toBe('Close sidebar')
      expect(button.attributes('aria-expanded')).toBe('true')
      expect(button.attributes('aria-controls')).toBe('app-sidebar')
      expect(button.find('[data-icon="close"]').exists()).toBe(true)
    })

    it('is not rendered while closed', () => {
      const wrapper = mountSidebar(false)

      expect(wrapper.find('.sidebar-close').exists()).toBe(false)
    })

    it('emits close when clicked', async () => {
      const wrapper = mountSidebar(true)

      await closeButton(wrapper).trigger('click')

      expect(wrapper.emitted('close')).toHaveLength(1)
    })
  })
})
