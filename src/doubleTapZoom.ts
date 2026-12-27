/** Keeps Safari from zooming in on a double tap where the touch-action in
 * style.css fails to: Safari does so whenever nothing takes the second tap
 * as a click. That is the case for a disabled button, such as Undo, and for
 * the one that opens the sidebar, which turns inert after the first tap. The
 * page then stayed enlarged, even after a reload.
 *
 * So the app as a whole takes them, and does nothing. Pinching still zooms.
 *
 * Don't stop the taps in a touchend listener instead: with one, Safari drops
 * both clicks of a quick double tap, on the stock for example. */
export function preventDoubleTapZoom(app: Element) {
  app.addEventListener('click', () => {})
}
