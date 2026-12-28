import type { GuideLanguage } from './persistence/settingsStorage'

interface PracticePromptText {
  title: string
  text: string
  accept: string
  decline: string
}

/** Everything the practice says, one entry of `steps` for each of
 * PRACTICE_STEPS. A change to one language belongs in the other as well. */
interface PracticeText {
  title: string
  /** The button in How to Play. */
  start: string
  invitation: PracticePromptText
  skip: string
  next: string
  finish: string
  /** On the board, next to what they are about. */
  tapHere: string
  thisCard: string
  theseCards: string
  toHere: string
  steps: { title: string; task: string; result: string }[]
  wrongCard: string
  /** Only the top card of the two that move together was chosen. */
  onlyTopCard: string
  end: PracticePromptText
  /** Instead of end.accept, for someone with a game waiting. */
  backToGame: string
}

export const PRACTICE_TEXT: Record<GuideLanguage, PracticeText> = {
  en: {
    title: 'Practice',
    start: 'Start Practice',
    invitation: {
      title: 'New to Klondike?',
      text: 'Learn the five moves by making them yourself.',
      accept: 'Practice',
      decline: 'Not Now',
    },
    skip: 'Skip',
    next: 'Next',
    finish: 'Finish',
    tapHere: 'Tap here',
    thisCard: 'This card',
    theseCards: 'These two',
    toHere: 'To here',
    steps: [
      {
        title: 'Turn over a card',
        task: 'Tap the deck to turn over one card.',
        result: 'A red 5. You can play the last card you turned over.',
      },
      {
        title: 'Play it on a column',
        task: 'Tap the red 5, then the black 6. You can also drag it there.',
        result: 'Build columns down in alternating colors: a red 5 goes on a black 6.',
      },
      {
        title: 'Move cards together',
        task: 'Move the black 6 to the red 7. The 5 on top of it comes along.',
        result: 'The face-down card below turned up. That gives you more cards to play.',
      },
      {
        title: 'Start a suit pile',
        task: 'Move the Ace of Spades to the spades place at the top.',
        result: 'Each pile takes one suit, from Ace up to King. Move all 52 cards there to win.',
      },
      {
        title: 'Fill an empty column',
        task: 'Only a King can start an empty column. Move the King of Hearts there.',
        result: 'Another face-down card turned up. Those are all the basic moves.',
      },
    ],
    wrongCard: 'For now, try moving the card that lights up.',
    onlyTopCard: 'That is only the 5. Tap the black 6 to move both together.',
    end: {
      title: 'You’re ready',
      text: 'Now turn up the face-down cards and build all four suit piles from Ace to King.',
      accept: 'Start Playing',
      decline: 'Again',
    },
    backToGame: 'Back to Game',
  },
  ja: {
    title: '練習',
    start: '練習を始める',
    invitation: {
      title: 'はじめてですか？',
      text: '5つの操作を、実際にカードを動かしながら覚えられます。',
      accept: '練習する',
      decline: 'あとで',
    },
    skip: 'スキップ',
    next: '次へ',
    finish: '終わる',
    tapHere: 'ここをタップ',
    thisCard: 'このカードを',
    theseCards: 'この2枚を',
    toHere: 'ここへ',
    steps: [
      {
        title: '山札をめくる',
        task: '山札をタップすると、カードが1枚めくれます。',
        result: '赤の5が出ました。使えるのは、最後にめくったカードです。',
      },
      {
        title: '場札に置く',
        task: '赤の5をタップしてから、黒の6をタップします。ドラッグでも動かせます。',
        result: '場札には、赤と黒を交互に、数字が1つずつ小さくなるように重ねます。',
      },
      {
        title: 'まとめて動かす',
        task: '黒の6を、赤の7へ動かします。重なっている5も一緒に動きます。',
        result: '裏向きだったカードが表になりました。こうして使えるカードを増やします。',
      },
      {
        title: '組札に置く',
        task: '出てきたスペードのAを、上のスペードの場所へ動かします。',
        result: '組札には、同じマークをAからKまで順に重ねます。52枚すべて置けばクリアです。',
      },
      {
        title: '空いた列にKを置く',
        task: '列が1つ空きました。ここに置けるのはKだけです。ハートのKを動かします。',
        result: 'また1枚、裏向きのカードが表になりました。基本の操作はこれで全部です。',
      },
    ],
    wrongCard: '今は、光っているカードを動かしてみましょう。',
    onlyTopCard: '選んだのは5だけです。黒の6のほうをタップすると、2枚一緒に動きます。',
    end: {
      title: '準備ができました',
      text: 'あとは裏向きのカードを開きながら、4つの組札をAからKまでそろえます。',
      accept: 'ゲームを始める',
      decline: 'もう一度',
    },
    backToGame: 'ゲームに戻る',
  },
}
