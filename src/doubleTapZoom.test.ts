// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { preventDoubleTapZoom } from './doubleTapZoom'

// What Safari makes of it can only be seen on a device.
it('takes clicks on the whole app, and leaves them alone', () => {
  document.body.innerHTML = '<div id="app"><button>Undo</button></div>'
  const app = document.querySelector('#app')!
  const listen = vi.spyOn(app, 'addEventListener')
  preventDoubleTapZoom(app)
  expect(listen).toHaveBeenCalledWith('click', expect.any(Function))

  const reached = vi.fn()
  document.body.addEventListener('click', reached)
  const event = new MouseEvent('click', { bubbles: true, cancelable: true })
  document.querySelector('button')!.dispatchEvent(event)
  expect(reached).toHaveBeenCalledOnce()
  expect(event.defaultPrevented).toBe(false)
})
