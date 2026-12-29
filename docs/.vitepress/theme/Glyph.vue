<script setup lang="ts">
import { icons as shared } from '../../../packages/ui/src/icons'
const icons = {
  ...shared,
  upload: 'M12 16V3m-5 5 5-5 5 5M4 14v4a2.5 2.5 0 0 0 2.5 2.5h11A2.5 2.5 0 0 0 20 18v-4',
  replay: 'M4 4v6h6M4.5 10a8 8 0 1 1 .5 6',
  trash: 'M3 6h18M9 6V3h6v3M5.5 6l1 13a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7',
  filter: 'M3 5h18M6 12h12M9 19h6',
  sort: 'M8 8l4-4 4 4m-8 8 4 4 4-4',
  api: 'M9 3C6 3 6 5 6 7v2a3 3 0 0 1-3 3 3 3 0 0 1 3 3v2c0 2 0 4 3 4M15 3c3 0 3 2 3 4v2a3 3 0 0 0 3 3 3 3 0 0 0-3 3v2c0 2 0 4-3 4',
  image: 'M6 3.5h12A2.5 2.5 0 0 1 20.5 6v12a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V6A2.5 2.5 0 0 1 6 3.5ZM3.5 17l6-6 5 5 2-2 4 4M16 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  font: 'M4 8V4h16v4M12 4v16M8 20h8',
  doc: 'M6 2.75h8l5.25 5.5V19a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM14 3v6h5m-11 4h7m-7 4h5',
  css: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm-3 6h18M9 9v12',
  github: 'M9 21.5v-3.2c-3.5 1-4-1.5-4-1.5-.6-1.2-1.5-1.5-1.5-1.5M15 21.5V18a3 3 0 0 0-.9-2.35c3.2-.35 6.55-1.55 6.55-7A5.5 5.5 0 0 0 19 4.8 5 5 0 0 0 18.9 1.9s-1-.35-3.9 1.45a13.6 13.6 0 0 0-6 0C6.1 1.55 5.1 1.9 5.1 1.9A5 5 0 0 0 5 4.8a5.5 5.5 0 0 0-1.65 3.85c0 5.45 3.35 6.65 6.55 7A3 3 0 0 0 9 18',
}
defineProps<{ name: keyof typeof icons; size?: number }>()
</script>

<template>
  <svg aria-hidden="true" :width="size || 20" :height="size || 20" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path :d="icons[name]" />
  </svg>
</template>
