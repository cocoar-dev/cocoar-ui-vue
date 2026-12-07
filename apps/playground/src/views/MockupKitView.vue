<script setup lang="ts">
import { defineComponent, h } from 'vue';
import { CoarButton, CoarCard } from '@cocoar/vue-ui';
import { CoarMockupShell } from '@cocoar/vue-mockup-kit';

// The shell of @cocoar/vue-mockup-kit with two small screens. The playground has the Theme
// Editor and the overlay host already, so the shell brings none of its own.
const screen = (name: string) => defineComponent({
  name,
  render: () => h('div', { 'data-screen': name, style: 'padding: 24px; display: flex; gap: 16px; align-items: center;' }, [
    h(CoarCard, { variant: 'outlined' }, () => name),
    h(CoarButton, { variant: 'primary' }, () => 'Primary'),
  ]),
});

const screens = { Orders: screen('Orders'), Settings: screen('Settings') };
</script>

<template>
  <CoarMockupShell title="Playground mockup" :screens="screens" :standalone="false" />
</template>
