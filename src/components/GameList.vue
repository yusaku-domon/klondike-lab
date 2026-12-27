<script setup lang="ts">
import type { PlayedGame } from '../domain/gameHistory'
import type { RecordName } from '../domain/statistics'
import { formatElapsed } from '../formatElapsed'
import CopySeedButton from './CopySeedButton.vue'

const props = defineProps<{
  /** `game` is null where only the headline is known. */
  rows: { headline: string; game: PlayedGame | null }[]
  /** What the headlines rank the games by; null for a list by date. */
  rankedBy: RecordName | null
}>()

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })

/** Without what the headline already says. */
function details({ score, seconds, moves }: PlayedGame) {
  const all: { name: RecordName; text: string }[] = [
    { name: 'score', text: `Score ${score}` },
    { name: 'time', text: `Time ${formatElapsed(seconds)}` },
    { name: 'moves', text: `Moves ${moves}` },
  ]
  return all.filter(({ name }) => name !== props.rankedBy)
}
</script>

<template>
  <ol class="games">
    <li v-for="({ headline, game }, index) in rows" :key="index" class="game">
      <span v-if="rankedBy" class="rank">{{ index + 1 }}</span>
      <div class="facts">
        <p class="first-line">
          <strong class="headline" :class="rankedBy ? undefined : game?.result">{{ headline }}</strong>
          <time v-if="game" :datetime="new Date(game.endedAt).toISOString()">
            {{ dateFormat.format(game.endedAt) }}
          </time>
          <span v-else>Earlier record</span>
        </p>
        <template v-if="game">
          <p class="details">
            <span v-for="{ name, text } in details(game)" :key="name">{{ text }}</span>
          </p>
          <p class="seed selectable">Seed {{ game.seed }}</p>
        </template>
      </div>
      <CopySeedButton v-if="game" :seed="game.seed" :label="`Copy seed ${game.seed}`" />
    </li>
  </ol>
</template>

<style scoped>
.games {
  margin: 0;
  padding: 0;
  list-style: none;
}

.game {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 0;
}

.game + .game {
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.rank {
  flex: none;
  align-self: flex-start;
  min-width: 1.25rem;
  font-size: 0.875rem;
  line-height: 1.625rem;
  text-align: right;
  color: var(--color-text-on-dark-soft);
}

.facts {
  flex: 1;
  min-width: 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--color-text-on-dark-soft);
  font-variant-numeric: tabular-nums;
}

.facts p {
  margin: 0;
}

.first-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.625rem;
}

.details {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.75rem;
}

.headline {
  font-size: 1.0625rem;
  color: var(--color-text-on-dark);
}

/* The same colors as in SeedModal.vue. */
.headline.win {
  color: var(--color-selected);
}

.headline.lose {
  color: #ffa79c;
}
</style>
