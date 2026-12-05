<template>
  <section>
    <header>
      <div>
        <h2>Spotlight todo</h2>
        <p>Fetched with <code>useFetch</code> from <code>/api/todos/random</code></p>
      </div>
      <button type="button" :disabled="status === 'pending'" @click="refresh()">
        {{ status === 'pending' ? 'Rolling…' : 'Another' }}
      </button>
    </header>

    <p v-if="status === 'pending' && !data">Picking a todo…</p>
    <p v-else-if="error" class="error">Could not load a random todo.</p>
    <div v-else-if="data">
      <p>{{ data.todo }}</p>
      <p>{{ data.completed ? 'done' : 'open' }} · #{{ data.id }} · user {{ data.userId }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { Todo } from '~/types/todo'

const { data, status, error, refresh } = await useFetch<Todo>('/api/todos/random')
</script>
