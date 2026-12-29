<script setup lang="ts">
import { icons, type IconName } from '../../../packages/ui/src/icons'
defineProps<{ name: IconName; size?: number }>()
</script>

<template>
  <svg aria-hidden="true" :width="size || 20" :height="size || 20" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path :d="icons[name]" />
  </svg>
</template>
