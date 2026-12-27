import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { preventDoubleTapZoom } from './doubleTapZoom'
import { IS_APP } from './platform'
import './style.css'

async function start() {
  if (IS_APP) await (await import('./deviceStorage')).useDeviceStorage()
  createApp(App).use(createPinia()).mount('#app')
}

preventDoubleTapZoom(document.querySelector('#app')!)
void start()
