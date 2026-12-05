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
import type { Todo } from '#shared/types/todo'

const { data, status, error, refresh } = await useFetch<Todo>('/api/todos/random')
</script>

<style>
:root {
  --bg: #f8f9fa;
  --surface: #fff;
  --border: #dee2e6;
  --text: #212529;
  --muted: #6c757d;
  --error: #dc3545;
  --radius: 0.5rem;
  --shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

* {
  box-sizing: border-box;
}

section {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 1rem;
  box-shadow: var(--shadow);
}

section > header {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
}

h2 {
  font-size: 1.25rem;
  margin: 0;
}

p {
  margin: 0.5rem 0;
  color: var(--muted);
}

button {
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font-size: 0.875rem;
  cursor: pointer;
  transition: background 0.15s;
}

button:hover:not(:disabled) {
  background: var(--bg);
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

code {
  background: var(--bg);
  padding: 0.125rem 0.25rem;
  border-radius: 0.25rem;
  font-size: 0.85em;
}

.error {
  color: var(--error);
}
</style>
