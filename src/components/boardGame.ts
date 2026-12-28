import type { useGameStore } from '../stores/game'

/** What GameBoard.vue needs of the game it shows: the player's own (the
 * store), or the one in PracticeView.vue. */
export type BoardGame = Pick<
  ReturnType<typeof useGameStore>,
  | 'state'
  | 'gameEpoch'
  | 'isAnimating'
  | 'isAutoCompleting'
  | 'isPlayable'
  | 'isWon'
  | 'isFinishable'
  | 'newRecords'
  | 'wonDailyStreak'
  | 'canUndo'
  | 'canRedo'
  | 'clickStock'
  | 'move'
  | 'undo'
  | 'redo'
  | 'pause'
  | 'resume'
  | 'newGame'
  | 'autoComplete'
>
