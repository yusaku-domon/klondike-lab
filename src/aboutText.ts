import type { GuideLanguage } from './persistence/settingsStorage'

/** privacy.html, by its full address: the app doesn't contain the page. */
export const PRIVACY_POLICY_URL = 'https://yusaku-domon.github.io/klondike-lab/privacy.html'

/** A sentence around a link. */
interface Linked {
  before: string
  link: string
  after: string
}

/**
 * What About says, apart from the licenses themselves (licenses.ts). A
 * change to one language belongs in the other as well. The privacy part is
 * a promise to the players: update it, and privacy.html, before the game
 * stores or sends anything else.
 */
interface AboutText {
  title: string
  privacy: {
    heading: string
    collects: string
    /** On the website, and in the app. */
    keeps: string
    keepsInApp: string
    /** Only for the website. */
    hosting: Linked
    policy: Linked
    contact: Linked
  }
  licenses: { heading: string; intro: string }
  /** Before the number from package.json. */
  version: string
}

export const ABOUT_TEXT: Record<GuideLanguage, AboutText> = {
  en: {
    title: 'About',
    privacy: {
      heading: 'Privacy',
      collects: 'The game does not collect personal data. It has no accounts, ads, analytics or cookies.',
      keeps:
        "Your games, statistics and settings are saved only in this browser, on your device. To delete them, clear the data of this site in the browser's settings.",
      keepsInApp:
        'Your games, statistics and settings are saved only on your device, and in the backups you make of it. Deleting the app deletes them from the device.',
      hosting: {
        before:
          'The game is hosted on GitHub Pages. GitHub logs the IP address of every visitor for security purposes, as described in the ',
        link: 'GitHub Privacy Statement',
        after: '.',
      },
      policy: { before: 'All of this in more detail: ', link: 'Privacy Policy', after: '.' },
      contact: {
        before: 'Questions are welcome ',
        link: 'on GitHub',
        after: '. What you write there is public.',
      },
    },
    licenses: { heading: 'Licenses', intro: 'The game includes work by others, under these licenses.' },
    version: 'Version',
  },
  ja: {
    title: 'アプリについて',
    privacy: {
      heading: 'プライバシー',
      collects: 'このゲームは個人情報を集めません。アカウント、広告、アクセス解析、Cookieはありません。',
      keeps:
        'ゲームの記録、成績、設定は、お使いの端末のこのブラウザの中だけに保存します。消すときは、ブラウザの設定でこのサイトのデータを削除してください。',
      keepsInApp:
        'ゲームの記録、成績、設定は、お使いの端末と、その端末のバックアップの中だけに保存します。アプリを削除すると、端末からも消えます。',
      hosting: {
        before:
          'このゲームはGitHub Pagesで公開しています。GitHubは、安全のために訪問者のIPアドレスを記録します。詳しくは',
        link: 'GitHubのプライバシーに関する声明（英語）',
        after: 'をご覧ください。',
      },
      policy: { before: '詳しい説明は', link: 'プライバシーポリシー', after: 'をご覧ください。' },
      contact: {
        before: 'ご質問は',
        link: 'GitHub',
        after: 'へどうぞ。書き込んだ内容は、誰でも見られます。',
      },
    },
    licenses: {
      heading: 'ライセンス',
      intro: 'このゲームでは、次の作品を各ライセンスのもとで使っています。ライセンスの全文は英語の原文です。',
    },
    version: 'バージョン',
  },
}
