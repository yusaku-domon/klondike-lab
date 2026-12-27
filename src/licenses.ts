// The texts come from the files that arrive with each work, so that an
// update brings its own. A library's package doesn't export its license,
// hence the paths.
import capacitorLicense from '../node_modules/@capacitor/core/LICENSE?raw'
import preferencesLicense from '../node_modules/@capacitor/preferences/LICENSE?raw'
import piniaLicense from '../node_modules/pinia/LICENSE?raw'
import vueLicense from '../node_modules/vue/LICENSE?raw'
import workboxLicense from '../node_modules/workbox-core/LICENSE?raw'
import figtreeLicense from './assets/fonts/figtree/OFL.txt?raw'
import zenKakuGothicNewLicense from './assets/fonts/zen-kaku-gothic-new/OFL.txt?raw'
import type { GuideLanguage } from './persistence/settingsStorage'
import { IS_APP } from './platform'

type Text = Record<GuideLanguage, string>

export interface License {
  name: string
  /** What the game uses it for. */
  use: Text
  license: string | Text
  /** Who made it, or what was changed. */
  note?: Text
  /** The license in full, in its original English. */
  text?: string
}

/** The files break their lines at a fixed width, which a phone would break
 * once more: join them again, but leave headings and blank lines alone. */
function reflow(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/^-+\n/gm, '')
    .replace(/^(.{50,})\n(?=\S)/gm, '$1 ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Everything by others that is part of the published game, be it the website
 * or the app. The MIT License
 * and the Open Font License ask for their text to come along with it.
 * THIRD_PARTY_NOTICES.md and the SOURCE.md files say where the fonts, sounds
 * and cards were found and what was changed.
 */
export const LICENSES: License[] = [
  {
    name: 'Figtree',
    use: { en: 'Font', ja: 'フォント' },
    license: 'SIL Open Font License 1.1',
    text: reflow(figtreeLicense),
  },
  {
    name: 'Zen Kaku Gothic New',
    use: { en: 'Font of the Simple cards', ja: 'Simpleのカードのフォント' },
    license: 'SIL Open Font License 1.1',
    note: {
      en: 'Reduced to the 18 characters on the cards.',
      ja: 'カードで使う18文字だけを抜き出しています。',
    },
    text: reflow(zenKakuGothicNewLicense),
  },
  {
    name: 'SVGCards',
    use: { en: 'Saul Spatz cards', ja: 'Saul Spatzのカード' },
    license: { en: 'Public domain', ja: 'パブリックドメイン' },
    note: {
      en: 'By Saul Spatz, with face cards by Byron Knoll and a card back from openclipart.org. All of it was placed in the public domain.',
      ja: '作者はSaul Spatzです。絵札はByron Knollの作品、裏面はopenclipart.orgの素材です。いずれも、権利を主張しないパブリックドメインとして公開されています。',
    },
  },
  {
    name: 'Casino Audio and Short music jingles',
    use: { en: 'Sound effects', ja: '効果音' },
    license: 'CC0 1.0',
    note: {
      en: 'By Kenney (kenney.nl), who gave up all rights to the sounds under Creative Commons Zero. They were cut and adjusted for this game.',
      ja: '作者はKenney（kenney.nl）です。Creative Commons Zeroにより、すべての権利が放棄されています。このゲームに合わせて切り出し、調整しています。',
    },
  },
  {
    name: 'Vue',
    use: { en: 'User interface', ja: '画面の表示' },
    license: 'MIT License',
    text: reflow(vueLicense),
  },
  {
    name: 'Pinia',
    use: { en: 'Game state', ja: 'ゲームの状態の管理' },
    license: 'MIT License',
    text: reflow(piniaLicense),
  },
  IS_APP
    ? {
        name: 'Capacitor',
        use: { en: 'Phone app', ja: 'スマートフォンのアプリ化' },
        license: 'MIT License',
        text: `${reflow(capacitorLicense)}\n\n${reflow(preferencesLicense)}`,
      }
    : {
        name: 'Workbox',
        use: { en: 'Offline play', ja: 'オフラインでの動作' },
        license: 'MIT License',
        text: reflow(workboxLicense),
      },
]
