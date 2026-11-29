<template>
  <svg class="sort-icon" :class="{ active }" aria-hidden="true" viewBox="0 0 12 12" width="10" height="10">
    <path v-if="!active || dir === 'asc'" fill="currentColor" d="M6 2 9.5 6h-7z" />
    <path v-if="!active || dir === 'desc'" fill="currentColor" d="M6 10 2.5 6h7z" />
  </svg>
</template>

<script setup lang="ts">
defineProps<{ active: boolean; dir: 'asc' | 'desc' }>()
</script>
