<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CoarButton, CoarCard, CoarSwitch, CoarThemeScope } from '@cocoar/vue-ui';
import '../../../../packages/ui/src/compact-fonts';
import type { SurfaceMeasure } from '../design-review/surface-measure';
import SurfaceScene from '../design-review/SurfaceScene.vue';
import SurfaceFlow from '../design-review/SurfaceFlow.vue';
import SurfaceRuler from '../design-review/SurfaceRuler.vue';
import { initialFlow } from '../design-review/surface-flow-data';
import {
  contexts,
  initialData,
  probeMetrics,
  scenes,
  type Probe,
  type Scene,
  type OrderContext,
} from '../design-review/surface-data';

const route = useRoute();
const router = useRouter();
const data = ref(initialData());
const flow = ref(initialFlow());
// Second colour world of the workflow: neutral graphite surfaces and another accent.
const palettes = {
  teal: { label: 'Teal · Standardneutral', accent: '#0e8275' },
  graphite: { label: 'Graphit · Kupfer', accent: '#b0501c' },
} as const;
type Palette = keyof typeof palettes;
const sizes = ref<Partial<Record<'current' | 'classic', SurfaceMeasure>>>({});
const variants = [
  { title: 'Classic · A', separated: '0', inset: '0' },
  { title: 'Separated · J', separated: '1', inset: '0' },
  { title: 'Inset · K', separated: '0', inset: '1' },
  { title: 'Combined', separated: '1', inset: '1' },
];

const query = computed(() => {
  const q = route.query;
  const scene = (Object.keys(scenes) as Scene[]).find((key) => key === q.scene) ?? 'metrics';
  const supportsProbe = q.scene === 'settings' || q.scene === 'metrics';
  const item = probeMetrics.find((reading) => reading.id === (q.item ?? 'roasted'));
  let probe: Probe | undefined;
  const production = q.scene === 'metrics' && q.probe === 'card' && q.subset === 'production';
  const inFlow = scene === 'flow';
  if (inFlow) {
    if (q.probe === 'ruler' && q.item === undefined && q.subset === undefined) probe = 'ruler';
  } else if (q.scene === 'metrics' && q.probe === 'single' && item && q.subset === undefined) {
    probe = 'single';
  } else if (
    supportsProbe &&
    q.item === undefined &&
    (q.subset === undefined || production) &&
    (q.probe === 'free' || q.probe === 'card')
  ) {
    probe = q.probe;
  }
  return {
    scene,
    separated: q.separated === '1' ? '1' : '0',
    inset: q.inset === '1' ? '1' : '0',
    mode: q.mode === 'dark' ? ('dark' as const) : ('light' as const),
    mobile: String(q.mobile === 'true'),
    gap: q.gap === 'xs' ? 'xs' : 'xxs',
    pad: q.pad === 's' ? 's' : 'xs',
    split: String(q.split === 'true'),
    context: contexts.find((item) => item.value === q.context)?.value ?? 'isolated',
    layout: q.layout === 'grid' ? ('grid' as const) : ('list' as const),
    probe,
    item: probe === 'single' ? item?.id : undefined,
    subset: probe === 'card' && production ? 'production' : undefined,
    view: inFlow ? (q.view === 'list' ? ('list' as const) : ('table' as const)) : undefined,
    palette: inFlow ? ((q.palette === 'graphite' ? 'graphite' : 'teal') as Palette) : undefined,
  };
});
const isFlow = computed(() => query.value.scene === 'flow');
const palette = computed(() => palettes[query.value.palette ?? 'teal']);
// Reset only the model of the open task; the other keeps its values.
function reset() {
  if (isFlow.value) flow.value = initialFlow();
  else data.value = initialData();
}
const single = computed(() => query.value.probe === 'single');
const sides = computed(() =>
  single.value ? (['current'] as const) : (['current', 'classic'] as const),
);
const scene = computed(() => scenes[query.value.scene]);
const separated = computed(() => query.value.separated === '1');
const inset = computed(() => query.value.inset === '1');

const active = computed(
  () =>
    variants.find((v) => v.separated === query.value.separated && v.inset === query.value.inset)!,
);
const delta = computed(
  () => (sizes.value.current?.height ?? 0) - (sizes.value.classic?.height ?? 0),
);

function change(patch: Partial<typeof query.value>) {
  return router.replace({ query: { ...query.value, ...patch } });
}
function changeProbe(event: Event) {
  const probe = (event.target as HTMLSelectElement).value as Probe | '';
  change({ probe: probe || undefined, item: undefined, subset: undefined });
}
watch(
  query,
  (q) => {
    if (
      route.path === '/design-review/surfaces' &&
      Object.entries(q).some(([key, value]) => route.query[key] !== value)
    )
      change({});
  },
  { immediate: true },
);
</script>

<template>
  <CoarThemeScope :mode="query.mode">
    <article lang="de" class="review coar-compact">
      <header
        class="tools"
        :class="{ embedded: query.scene === 'table' && query.context !== 'isolated' }"
      >
        <div class="row">
          <h1>Calm Workspace <span>Flächenvergleich</span></h1>
          <CoarSwitch
            label="Dunkel"
            :model-value="query.mode === 'dark'"
            @update:model-value="change({ mode: $event ? 'dark' : 'light' })"
          />
          <CoarSwitch
            label="Mobil"
            :model-value="query.mobile === 'true'"
            @update:model-value="change({ mobile: String($event) })"
          />
          <CoarButton v-if="!single" variant="secondary" @click="reset"
            >Daten zurücksetzen</CoarButton
          >
        </div>
        <nav class="row" aria-label="Aufgabe">
          <RouterLink
            v-for="(item, key) in scenes"
            :key="key"
            v-slot="{ href, navigate }"
            :to="{ query: { ...query, scene: key } }"
            custom
          >
            <a
              :href="href"
              :aria-current="key === query.scene ? 'page' : undefined"
              @click="navigate"
              >{{ item.title }}</a
            >
          </RouterLink>
        </nav>
        <div v-if="query.scene === 'metrics' || query.scene === 'settings'" class="row probe-tools">
          <label
            >Bausteinprobe
            <select :value="query.probe ?? ''" @change="changeProbe">
              <option value="">Aus · Flächenvergleich</option>
              <option v-if="query.scene === 'metrics'" value="single">Einzelkennzahl</option>
              <option value="free">Freie Fläche</option>
              <option value="card">In einer Karte</option>
            </select>
          </label>
          <label v-if="single"
            >Kennzahl
            <select
              :value="query.item"
              @change="change({ item: ($event.target as HTMLSelectElement).value })"
            >
              <option v-for="reading in probeMetrics" :key="reading.id" :value="reading.id">
                {{ reading.label }}
              </option>
            </select>
          </label>
          <CoarSwitch
            v-if="query.probe === 'card' && query.scene === 'metrics'"
            label="Schmale Produktionsbilanz"
            :model-value="query.subset === 'production'"
            @update:model-value="change({ subset: $event ? 'production' : undefined })"
          />
        </div>
        <div v-if="isFlow" class="row flow-tools">
          <CoarButton
            v-for="view in ['table', 'list'] as const"
            :key="view"
            :aria-pressed="query.view === view"
            :variant="query.view === view ? 'primary' : 'secondary'"
            @click="change({ view })"
            >{{ view === 'table' ? 'Tabelle' : 'Mehrzeilige Liste' }}</CoarButton
          >
          <label
            >Farbwelt
            <select
              :value="query.palette"
              @change="change({ palette: ($event.target as HTMLSelectElement).value as Palette })"
            >
              <option v-for="(item, key) in palettes" :key="key" :value="key">
                {{ item.label }}
              </option>
            </select>
          </label>
          <CoarSwitch
            label="Kontrollprobe 348 px"
            :model-value="query.probe === 'ruler'"
            @update:model-value="change({ probe: $event ? 'ruler' : undefined })"
          />
        </div>
        <div v-if="!single && !isFlow" class="row variants">
          <CoarButton
            v-for="v in variants"
            :key="v.title"
            :aria-pressed="v === active"
            :variant="v === active ? 'primary' : 'secondary'"
            @click="change({ separated: v.separated, inset: v.inset })"
            >{{ v.title }}</CoarButton
          >
          <CoarSwitch
            label="Einträge trennen"
            :model-value="separated"
            @update:model-value="change({ separated: $event ? '1' : '0' })"
          />
          <CoarSwitch
            label="Gruppe einfassen"
            :model-value="inset"
            @update:model-value="change({ inset: $event ? '1' : '0' })"
          />
        </div>
        <div v-if="!single && !isFlow" class="row">
          <label
            >Fuge
            <select
              :value="query.gap"
              @change="change({ gap: ($event.target as HTMLSelectElement).value })"
            >
              <option>xxs</option>
              <option>xs</option>
            </select>
          </label>
          <label
            >Einzug
            <select
              :value="query.pad"
              @change="change({ pad: ($event.target as HTMLSelectElement).value })"
            >
              <option>xs</option>
              <option>s</option>
            </select>
          </label>
          <CoarSwitch
            class="wide"
            label="Classic daneben"
            :model-value="query.split === 'true'"
            @update:model-value="change({ split: String($event) })"
          />
          <label v-if="query.scene === 'table'"
            >Einbettung
            <select
              :value="query.context"
              @change="
                change({ context: ($event.target as HTMLSelectElement).value as OrderContext })
              "
            >
              <option v-for="context in contexts" :key="context.value" :value="context.value">
                {{ context.label }}
              </option>
            </select>
          </label>
          <template v-if="query.scene === 'cards'">
            <CoarButton
              v-for="layout in ['list', 'grid'] as const"
              :key="layout"
              :aria-pressed="query.layout === layout"
              :variant="query.layout === layout ? 'primary' : 'secondary'"
              @click="change({ layout })"
              >{{ layout === 'list' ? 'Liste' : 'Raster' }}</CoarButton
            >
          </template>
        </div>
      </header>

      <p class="question">
        {{ single ? 'Was sagt der Messwert im Vergleich zu gestern?' : scene.question }}
      </p>
      <div :class="{ 'coar-mobile': query.mobile === 'true' }">
        <CoarThemeScope :mode="query.mode" :theme="{ accent: palette.accent }">
          <div
            v-if="isFlow"
            class="flow-stage"
            :class="'palette-' + query.palette"
            :data-palette="query.palette"
          >
            <SurfaceFlow v-model="flow" :view="query.view!" />
            <SurfaceRuler v-if="query.probe === 'ruler'" />
          </div>
          <div
            v-else
            class="comparison"
            :class="{ split: !single && query.split === 'true' }"
            :data-probe="query.probe"
          >
            <div v-for="side in sides" :key="side" :data-side="side" class="pane">
              <strong v-if="!single" class="heading">{{
                side === 'classic' ? 'Classic · A' : active.title
              }}</strong>
              <component
                :is="query.probe === 'card' ? CoarCard : 'div'"
                :class="{
                  'probe-card': query.probe === 'card',
                  narrow: query.subset === 'production' || single,
                }"
              >
                <SurfaceScene
                  v-model="data"
                  :probe="query.probe"
                  :reading-id="query.item"
                  :subset="query.subset"
                  :scene="query.scene"
                  :context="query.context"
                  :layout="query.layout"
                  :separated="!single && side === 'current' && separated"
                  :inset="!single && side === 'current' && inset"
                  :reference-anchor="side === 'classic' ? sizes.current?.anchor : undefined"
                  :gap="query.gap"
                  :pad="query.pad"
                  @measured="sizes[side] = $event"
                />
              </component>
            </div>
          </div>
        </CoarThemeScope>
      </div>
      <section v-if="!isFlow && sizes.current && (single || sizes.classic)" class="measurements">
        <h2 v-if="!single">
          Vergleich mit Classic · {{ delta > 0 ? '+' : '' }}{{ delta }} px Höhe
        </h2>
        <template v-for="side in sides" :key="side">
          <div v-if="sizes[side]" class="row" :data-measure="side">
            <b>{{
              single ? 'Einzelkennzahl' : side === 'classic' ? 'Classic · A' : active.title
            }}</b>
            <span>{{ sizes[side].width }} × {{ sizes[side].height }} px</span>
            <span>Schrift / Zeile: {{ sizes[side].type }}</span>
            <span>{{ sizes[side].visible }} sichtbar · {{ sizes[side].wraps }} Titelumbrüche</span>
          </div>
        </template>
        <p v-if="!single">
          {{
            query.scene === 'cards'
              ? 'Ganze Einträge im Listenfenster'
              : 'Ganze Einträge in den ersten 480 px'
          }}. {{ separated ? 'Fuge: ' + query.gap + '.' : '' }}
          {{ inset ? 'Einzug je Gruppe: ' + query.pad + '.' : '' }}
          Außenhöhe einschließlich Kopf, Abständen und Umbrüchen.
          <template v-if="query.probe === 'card'">Die umgebende Karte zählt nicht mit.</template>
          <template v-if="query.scene === 'table' && query.context !== 'isolated'">
            Gemessen wird nur das Auftragsbuch, ohne Navigation, Filter und Nebenflächen.
          </template>
        </p>
      </section>
      <aside v-if="query.probe && !isFlow">
        <h2>Prüffragen · {{ scene.title }}</h2>
        <p v-if="single">
          Ist der Messwert für sich verständlich? Vergleiche „Ausschuss“ (0 kg) mit „Restfeuchte“
          (nicht erfasst).
        </p>
        <p v-else-if="query.subset">
          Bleibt der Bezug zu gestern auch in einer schmalen Tagesbilanz klar?
        </p>
        <p v-else-if="query.scene === 'metrics'">
          Sind Nullwert und fehlender Messwert eindeutig? Der Vergleich entfällt ohne passenden
          Vorwert: „Verpackt“ wurde gestern in Beuteln statt in Kilogramm erfasst.
        </p>
        <p v-else>
          Bleiben Erklärung, Eingabe und Fehlermeldung auch bei schmaler Ansicht als ein Eintrag
          erkennbar?
        </p>
        <p v-if="!single">
          {{
            query.probe === 'card'
              ? 'Vergleiche J mit Combined. Was leistet die zweite Einfassung innerhalb der Karte?'
              : 'Vergleiche J mit Combined. Braucht die Gruppe auf der freien Fläche eine Einfassung?'
          }}
        </p>
      </aside>
      <aside v-else>
        <h2>Prüffragen · {{ scene.title }}</h2>
        <p><b>Basis</b> {{ scene.basis }}</p>
        <p><b>Rezept</b> {{ scene.recipe }}</p>
        <p><b>Grenze</b> {{ scene.limit }}</p>
      </aside>
    </article>
  </CoarThemeScope>
</template>

<style scoped>
.review {
  background: var(--coar-background-neutral-primary);
  color: var(--coar-text-neutral-primary);
  padding: var(--coar-spacing-m);
  font: var(--coar-ui-font-size)/1.5 var(--coar-font-family-body);
  overflow-wrap: anywhere;
}
.comparison {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  position: relative;
}
.pane,
.probe-tools label {
  min-width: 0;
}
.probe-tools select {
  max-width: 100%;
}
.probe-card {
  background: var(--coar-background-neutral-primary);
}
.narrow {
  max-width: 22rem;
  box-sizing: border-box;
}
[data-probe='single'] .narrow {
  padding-block: var(--coar-spacing-m);
}
.heading,
.wide {
  display: none;
}
.pane[data-side='classic'] {
  position: absolute;
  inset: 0;
  overflow: hidden;
  visibility: hidden;
}
@media (min-width: 1100px) {
  .wide,
  .split .heading {
    display: block;
  }
  .split {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--coar-spacing-m);
  }
  .split .pane[data-side='classic'] {
    position: static;
    visibility: visible;
    overflow: visible;
  }
}
/* Local probe values for the second colour world. CoarTheme has no neutral
   input; Phase 2 moves such values into the Theme Editor. */
.palette-graphite {
  --coar-background-neutral-primary: light-dark(#ffffff, #1b1b1d);
  --coar-background-neutral-secondary: light-dark(#f4f4f5, #141416);
  --coar-background-neutral-tertiary: light-dark(#e8e8ea, #29292d);
  --coar-background-neutral-quaternary: light-dark(#dcdcdf, #35353a);
  --coar-text-neutral-primary: light-dark(#1f1f22, #ededef);
  --coar-text-neutral-secondary: light-dark(#4a4a50, #c4c4c9);
  --coar-text-neutral-tertiary: light-dark(#5e5e65, #a9a9b0);
  --coar-border-neutral-tertiary: light-dark(#dedee1, #3b3b40);
  --coar-focus-color: light-dark(#3f3f46, #c8c8cf);
}
/* The default ring (accent 300) is too dark on the dark surfaces of this world. */
.palette-teal {
  --coar-focus-color: light-dark(#0b5d52, #7dd3c4);
}
.flow-stage {
  background: var(--coar-background-neutral-primary);
  color: var(--coar-text-neutral-primary);
  padding: var(--coar-spacing-s);
  border-radius: var(--coar-radius-xl);
}
.measurements {
  margin-top: var(--coar-spacing-m);
  padding: var(--coar-spacing-s);
  background: var(--coar-background-neutral-secondary);
  border-radius: var(--coar-radius-xl);
  font-variant-numeric: tabular-nums;
}
.measurements b {
  min-width: 8rem;
}
.measurements p {
  color: var(--coar-text-neutral-secondary);
}
.tools,
aside {
  display: grid;
  gap: var(--coar-spacing-s);
}
/* Keep the four choices reachable while inspecting the lower orders. */
@media (min-width: 1000px) and (min-height: 640px) {
  .tools.embedded {
    display: contents;
  }
  .embedded .variants {
    position: sticky;
    /* Cover the Playground scroll container's top padding as well. */
    top: calc(-1 * var(--coar-spacing-l));
    z-index: 1;
    border-bottom: 1px solid var(--coar-border-neutral-tertiary);
    background: var(--coar-background-neutral-primary);
    padding-block: var(--coar-spacing-s);
  }
  .embedded nav {
    margin-top: var(--coar-spacing-s);
  }
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--coar-spacing-s) var(--coar-spacing-m);
  align-items: center;
}
h1,
h2,
p {
  margin: 0;
}
h1 {
  margin-right: auto;
  font-size: 1.35rem;
}
h1 span,
aside {
  color: var(--coar-text-neutral-secondary);
}
h1 span {
  font-weight: 400;
}
nav {
  border-bottom: 1px solid var(--coar-border-neutral-tertiary);
}
nav a {
  padding-block: var(--coar-spacing-s);
  text-decoration: none;
  color: inherit;
  border-bottom: 2px solid transparent;
}
nav a[aria-current] {
  color: var(--coar-text-accent-primary);
  border-color: currentColor;
  font-weight: 600;
}
select {
  font: inherit;
  color: inherit;
  background: var(--coar-background-neutral-secondary);
  border: 1px solid var(--coar-border-neutral-tertiary);
  border-radius: var(--coar-radius-m);
  padding: var(--coar-spacing-xs);
}
.question {
  margin-block: var(--coar-spacing-m);
  font-weight: 600;
}
aside {
  margin-top: var(--coar-spacing-l);
  border-top: 1px solid var(--coar-border-neutral-tertiary);
  padding-top: var(--coar-spacing-m);
}
h2 {
  font-size: 1rem;
}
@media (max-width: 600px) {
  .review {
    margin: -16px;
    padding: var(--coar-spacing-s);
  }
  .row {
    gap: var(--coar-spacing-s);
  }
}
</style>
