<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { GameState } from '../domain/deal'
import { applyMove, getMovingCards, type MoveCommand } from '../domain/moves'
import type { CardDesign } from '../persistence/settingsStorage'
import { computeCardPositions, stackOffsets, type CardPosition, type SlotLayout, type SlotPosition } from './boardLayout'
import CardRing, { type Box } from './CardRing.vue'
import MoveDemo, { type Route } from './MoveDemo.vue'

// The next move, over the cards of GameBoard.vue: rings around what to take
// and where to put it, and once, the move itself.
const props = defineProps<{
  state: GameState
  /** null for a click on the deck. */
  command: MoveCommand | null
  /** Where every card lies now. */
  positions: ReadonlyMap<string, CardPosition>
  slots: SlotLayout
  card: { width: number; height: number }
  /** See stackOffsets(). */
  columnRoom: number
  cardDesign: CardDesign
}>()

const boxAt = ({ x, y }: SlotPosition, height = props.card.height): Box => ({
  left: x,
  top: y,
  width: props.card.width,
  height,
})

const cards = computed(() => (props.command && getMovingCards(props.state, props.command.from)) ?? [])
const places = computed(() => cards.value.flatMap(({ id }) => props.positions.get(id) ?? []))

const source = computed(() => {
  const [first] = places.value
  if (!first) return boxAt(props.slots.stock)
  return boxAt(first, places.value.at(-1)!.y - first.y + props.card.height)
})

const target = computed(() => {
  const to = props.command?.to
  if (!to) return null
  if (to.type === 'foundation') return boxAt(props.slots.foundations[to.suit])
  const top = props.state.tableau[to.column]!.at(-1)
  return boxAt((top && props.positions.get(top.id)) ?? props.slots.tableau[to.column]!)
})

/** Exactly to where the board would put the cards. */
const route = computed<Route | null>(() => {
  const [first] = places.value
  if (!props.command || !first) return null
  const next = applyMove(props.state, props.command)
  const offsets = next.tableau.map((column) => stackOffsets(column, props.columnRoom))
  const landing = computeCardPositions(next, props.slots, props.card, offsets, []).get(cards.value[0]!.id)
  if (!landing) return null
  return {
    left: first.x,
    top: first.y,
    x: landing.x - first.x,
    y: landing.y - first.y,
    tops: places.value.map(({ y }) => y - first.y),
  }
})

const isDemoOver = ref(false)

// A board with long columns on a small screen has to be scrolled. The card to
// take matters most.
const targetRing = ref<InstanceType<typeof CardRing> | null>(null)
const sourceRing = ref<InstanceType<typeof CardRing> | null>(null)
onMounted(() => {
  for (const ring of [targetRing.value, sourceRing.value]) ring?.$el.scrollIntoView?.({ block: 'nearest' })
})
</script>

<template>
  <MoveDemo
    v-if="route && !isDemoOver"
    :cards="cards"
    :route="route"
    :times="1"
    :card-design="cardDesign"
    @animationend="isDemoOver = true"
  />
  <CardRing v-if="target" ref="targetRing" class="hint-target" :box="target" slim />
  <CardRing ref="sourceRing" class="hint-source" :box="source" slim />
</template>
