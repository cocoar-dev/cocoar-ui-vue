<script setup lang="ts">
import { ref } from 'vue';
import {
  CoarBadge, CoarButton, CoarCard, CoarFormField, CoarNotice, CoarSelect, CoarSwitch, CoarTag, CoarTextInput,
} from '@cocoar/vue-ui';

// A starting point: replace it with the screens of your app.
const search = ref('');
const status = ref('all');
const statuses = [
  { value: 'all', label: 'All projects' },
  { value: 'active', label: 'Active' },
  { value: 'review', label: 'In review' },
];
const onlyMine = ref(false);
const projects = [
  { name: 'Website relaunch', owner: 'Anna K.', state: 'Active', variant: 'success' as const, tasks: 12 },
  { name: 'Mobile app', owner: 'Ben L.', state: 'In review', variant: 'warning' as const, tasks: 5 },
  { name: 'Data import', owner: 'Cara M.', state: 'Blocked', variant: 'error' as const, tasks: 2 },
];
</script>

<template>
  <div class="screen">
    <header class="head">
      <h1>Projects</h1>
      <CoarButton variant="primary">New project</CoarButton>
    </header>

    <CoarNotice variant="info" label="Mockup">Built with the real Cocoar components. Open the Theme Editor (bottom right) to shape its look.</CoarNotice>

    <div class="filters">
      <CoarFormField label="Search">
        <CoarTextInput v-model="search" placeholder="Name or owner" clearable />
      </CoarFormField>
      <CoarFormField label="Status">
        <CoarSelect v-model="status" :options="statuses" />
      </CoarFormField>
      <CoarSwitch v-model="onlyMine" label="Only mine" />
    </div>

    <div class="cards">
      <CoarCard v-for="project in projects" :key="project.name" variant="outlined" elevated>
        <div class="card">
          <div class="card-head">
            <strong>{{ project.name }}</strong>
            <CoarTag :variant="project.variant">{{ project.state }}</CoarTag>
          </div>
          <span class="muted">{{ project.owner }}</span>
          <div class="card-foot">
            <span class="muted">Open tasks <CoarBadge :content="String(project.tasks)" variant="secondary" /></span>
            <CoarButton variant="tertiary" size="s">Open</CoarButton>
          </div>
        </div>
      </CoarCard>
    </div>
  </div>
</template>

<style scoped>
.screen { display: flex; flex-direction: column; gap: var(--coar-spacing-l); padding: var(--coar-spacing-l); }
.head { display: flex; align-items: center; justify-content: space-between; gap: var(--coar-spacing-m); }
.head h1 { margin: 0; font: var(--coar-headings-heading-weight) var(--coar-headings-heading-size) / var(--coar-line-height-snug) var(--coar-headings-heading-family); }
.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--coar-spacing-m); align-items: end; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--coar-spacing-m); }
.card { display: flex; flex-direction: column; gap: var(--coar-spacing-s); }
.card-head, .card-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--coar-spacing-s); }
.muted { color: var(--coar-text-neutral-tertiary); font-size: var(--coar-body-small-base-size); display: inline-flex; align-items: center; gap: var(--coar-spacing-xs); }
</style>
