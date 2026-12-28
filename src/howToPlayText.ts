import type { GuideLanguage } from './persistence/settingsStorage'

/** Everything How to Play says, in the order it is shown. A change to one
 * language belongs in the other as well. */
interface GuideText {
  title: string
  goal: { heading: string; text: string }
  columns: { heading: string; items: string[] }
  deck: { heading: string; items: string[] }
  controls: { heading: string; items: string[] }
  keyboard: {
    heading: string
    undo: string
    redo: string
    draw: string
    pause: string
    hint: string
    auto: string
    deselect: string
    note: string
  }
  score: {
    heading: string
    toSuitPile: string
    fromDeckToColumn: string
    turnedUp: string
    backToColumn: string
    deckTurnedOver: string
    deckTurnedOverDrawThree: string
    note: string
  }
  tips: { heading: string; items: string[] }
}

export const GUIDE_TEXT: Record<GuideLanguage, GuideText> = {
  en: {
    title: 'How to Play',
    goal: {
      heading: 'Goal',
      text: 'Move all 52 cards to the four suit piles at the top. Each pile takes one suit, from Ace up to King.',
    },
    columns: {
      heading: 'Columns',
      items: [
        'Build down in alternating colors: a red 6 goes on a black 7.',
        'Face-up cards move together with every card on top of them.',
        'Only a King can start an empty column, alone or with the cards on top of it.',
        'A face-down card turns up when nothing covers it anymore.',
      ],
    },
    deck: {
      heading: 'Deck',
      items: [
        'Tap the deck to turn over one card. You can play the last card you turned over.',
        'When the deck is empty, tap its place to turn it back over, as often as you like.',
        'For a harder game, turn on Draw 3 Cards in Settings. Three cards then turn over at a time, and only the last of them can be played, then the one under it. Your results are kept apart, and Daily Deals always turn over one card.',
      ],
    },
    controls: {
      heading: 'Controls',
      items: [
        'Tap a card, then tap where it should go, or drag it there.',
        'Turn on One-Tap Move in Settings, and a card that has only one place to go moves there at the first tap.',
        'The places a selected card can go light up. You can turn this off in Settings.',
        'Hint shows a next move that leads to a win. If none is found, it tells you how many moves to undo. It costs no points, and you can turn it off in Settings.',
        'Once every card in the columns is face up, Auto can finish the game for you. With Draw 3 Cards, it can do so once it finds a way to win.',
      ],
    },
    keyboard: {
      heading: 'Keyboard',
      undo: 'Undo',
      redo: 'Redo',
      draw: 'Turn over a card, or turn the deck back over',
      pause: 'Pause or resume',
      hint: 'Hint',
      auto: 'Auto',
      deselect: 'Clear the selection',
      note: 'The usual Ctrl or ⌘ keys for Undo and Redo work too. You can turn all of these off in Settings.',
    },
    score: {
      heading: 'Score',
      toSuitPile: 'Card to a suit pile',
      fromDeckToColumn: 'Card from the deck to a column',
      turnedUp: 'Face-down card turned up',
      backToColumn: 'Card from a suit pile back to a column',
      deckTurnedOver: 'Deck turned back over',
      deckTurnedOverDrawThree: 'Deck turned back over with Draw 3 Cards',
      note: 'The score never drops below 0, and time does not change it.',
    },
    tips: {
      heading: 'Tips',
      items: [
        'Turn up face-down cards early. They open new moves.',
        'Empty a column when you have a King to put there.',
        'New Game only deals what can be won, unless you turn off Winnable Deals in Settings. Restart plays the same deal again and is not a loss.',
        'Daily Deal has a new deal every day, the same for everyone. You can still play the days you missed from its calendar. They do not count for the streak, but a month with every day cleared gets a trophy.',
      ],
    },
  },
  // The names of buttons and settings stay as they are on the screen.
  ja: {
    title: '遊び方',
    goal: {
      heading: '目標',
      text: '52枚のカードをすべて、上にある4つの組札に移せばクリアです。組札はマークごとに分かれていて、AからKまで順に重ねます。',
    },
    columns: {
      heading: '場札',
      items: [
        '赤と黒を交互に、数字が1つずつ小さくなるように重ねます。黒の7には赤の6を置けます。',
        '表向きのカードは、その上に重なっているカードと一緒に動きます。',
        '空いた列に置けるのはKだけです。Kに重なっているカードも一緒に動かせます。',
        '裏向きのカードは、上のカードがなくなると表になります。',
      ],
    },
    deck: {
      heading: '山札',
      items: [
        '山札をタップすると、カードが1枚めくれます。使えるのは、最後にめくったカードです。',
        '山札がなくなったら、その場所をタップすると、めくったカードが山札に戻ります。何度でも戻せます。',
        '難しくしたいときは、SettingsでDraw 3 Cardsをオンにします。1回に3枚ずつめくれ、使えるのは最後の1枚だけです。それを使うと、下のカードが使えるようになります。成績は別に記録されます。Daily Dealは、いつも1枚ずつです。',
      ],
    },
    controls: {
      heading: '操作',
      items: [
        'カードをタップしてから、置きたい場所をタップします。ドラッグでも動かせます。',
        'SettingsでOne-Tap Moveをオンにすると、置ける場所が1つだけのカードは、1回のタップで動きます。',
        'カードを選ぶと、置ける場所が光ります。この表示はSettingsでオフにできます。',
        'Hintを押すと、クリアにつながる次の手を示します。見つからないときは、何手戻ればよいかを示します。得点は減りません。Settingsでオフにできます。',
        '場札がすべて表向きになると、Autoで最後まで自動で進められます。Draw 3 Cardsでは、クリアまでの手順が見つかったときに使えます。',
      ],
    },
    keyboard: {
      heading: 'キーボード',
      undo: 'Undo（1手戻す）',
      redo: 'Redo（やり直す）',
      draw: '山札をめくる、山札に戻す',
      pause: '一時停止、再開',
      hint: 'Hint（次の手を示す）',
      auto: 'Auto（自動で進める）',
      deselect: '選択をやめる',
      note: 'UndoとRedoは、CtrlキーやCommandキーを使ういつもの操作でもできます。すべてSettingsでオフにできます。',
    },
    score: {
      heading: '得点',
      toSuitPile: 'カードを組札に置く',
      fromDeckToColumn: '山札のカードを場札に置く',
      turnedUp: '裏向きのカードが表になる',
      backToColumn: '組札のカードを場札に戻す',
      deckTurnedOver: 'めくったカードを山札に戻す',
      deckTurnedOverDrawThree: 'めくったカードを山札に戻す（Draw 3 Cards）',
      note: '得点が0より下がることはありません。かかった時間は得点に影響しません。',
    },
    tips: {
      heading: 'コツ',
      items: [
        '裏向きのカードは早めに表にしましょう。動かせるカードが増えます。',
        '列を空けるのは、そこに置けるKがあるときにしましょう。',
        'New Gameは、クリアできる配札だけを配ります（SettingsのWinnable Dealsをオフにすると、クリアできない配札も混ざります）。Restartで同じ配札をやり直せます。やり直しても負けにはなりません。',
        'Daily Dealには、毎日新しい配札があり、だれが遊んでも同じです。逃した日の配札も、カレンダーから遊べます。あとからクリアした日は連続日数には入りませんが、1か月のすべての日をクリアすると、その月にトロフィーが付きます。',
      ],
    },
  },
}
