<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;" role="group" aria-label="Preset">
      <CoarButton
        v-for="item in presets"
        :key="item.value"
        :variant="preset === item.value ? 'primary' : 'secondary'"
        size="s"
        :aria-pressed="preset === item.value"
        @click="apply(item.value)"
      >
        {{ item.label }}
      </CoarButton>
      <CoarButton variant="ghost" size="s" @click="editor.open('brand')">Open the editor</CoarButton>
      <CoarButton variant="ghost" size="s" :disabled="preset === null" @click="reset">Reset</CoarButton>
    </div>

    <CoarCard variant="outlined" elevated>
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
          <strong style="font-size: 18px;">New project</strong>
          <CoarTag variant="accent">Draft</CoarTag>
          <CoarTag variant="success">On track</CoarTag>
          <CoarBadge content="3" />
        </div>
        <CoarNotice variant="info" label="Tip">Every control below follows the preset you chose.</CoarNotice>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px;">
          <CoarFormField label="Name">
            <CoarTextInput v-model="name" placeholder="Cocoar Portal" clearable />
          </CoarFormField>
          <CoarFormField label="Team">
            <CoarSelect v-model="team" :options="teams" />
          </CoarFormField>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 16px; align-items: center;">
          <CoarCheckbox v-model="isPublic" label="Make public" />
          <CoarSwitch v-model="notify" label="Notifications" />
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 8px;">
          <CoarButton variant="primary">Create</CoarButton>
          <CoarButton variant="secondary">Cancel</CoarButton>
          <CoarButton variant="tertiary">Save as template</CoarButton>
          <CoarButton variant="danger">Delete</CoarButton>
        </div>
      </div>
    </CoarCard>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import {
  CoarBadge, CoarButton, CoarCard, CoarCheckbox, CoarFormField, CoarNotice,
  CoarSelect, CoarSwitch, CoarTag, CoarTextInput,
} from '@cocoar/vue-ui';
import { useThemeEditorController } from '@cocoar/vue-ui/theme-editor';

// The controller drives the Theme Editor mounted in the layout of the app.
const editor = useThemeEditorController();
const presets = editor.presets.map(({ id, label }) => ({ value: id, label }));
const preset = ref<string | null>(null);

const name = ref('');
const team = ref('frontend');
const teams = [
  { value: 'frontend', label: 'Frontend' },
  { value: 'backend', label: 'Backend' },
  { value: 'design', label: 'Design' },
];
const isPublic = ref(true);
const notify = ref(false);

function apply(id: string) {
  editor.applyPreset(id);
}

function reset() {
  editor.reset();
}

let stop: (() => void) | undefined;
onMounted(() => {
  preset.value = editor.getState().preset;
  // Also follows a preset somebody picks in the panel itself.
  stop = editor.onChange(({ state }) => { preset.value = state.preset; });
});
onUnmounted(() => stop?.());
</script>
