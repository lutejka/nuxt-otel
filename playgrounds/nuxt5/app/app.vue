<template>
  <div>
    <header>
      <h1>Todos, traced.</h1>
      <p>
        A small TODO app where every action crosses a Nitro API route backed by an in-memory unstorage mount. Open the
        DevTools OpenTelemetry panel to follow the spans, logs, and metrics.
      </p>
    </header>

    <main>
      <div class="stack">
        <TodoList />
        <TodoSpotlight />
      </div>
      <aside class="stack">
        <NuxtIsland name="UserCard" :props="{ id: 1 }" />
      </aside>
    </main>
  </div>
</template>

<script setup lang="ts">
useHead({ title: 'nuxt-otel TODO playground' })
</script>

<style>
:root {
  --bg: #f8f9fa;
  --surface: #fff;
  --border: #dee2e6;
  --text: #212529;
  --muted: #6c757d;
  --accent: #0d6efd;
  --accent-hover: #0b5ed7;
  --error: #dc3545;
  --radius: 0.5rem;
  --shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

* {
  box-sizing: border-box;
}

body {
  margin: 2rem auto;
  max-width: 60rem;
  padding: 0 1rem;
  font-family: system-ui, -apple-system, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.6;
}

header {
  margin-bottom: 2rem;
}

h1 {
  font-size: 1.75rem;
  margin: 0 0 0.5rem;
}

h2 {
  font-size: 1.25rem;
  margin: 0;
}

p {
  margin: 0.5rem 0;
  color: var(--muted);
}

main {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 1rem;
}

.stack {
  display: grid;
  align-content: start;
  gap: 1rem;
}

section,
article {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 1rem;
  box-shadow: var(--shadow);
}

section > header,
article > p:first-of-type {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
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

.composer {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.composer input {
  flex: 1;
  min-width: 0;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 0.875rem;
}

.composer input:focus {
  outline: none;
  border-color: var(--accent);
}

section ul {
  list-style: none;
  padding: 0;
  margin: 0.5rem 0 0;
}

section li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0;
  border-top: 1px solid var(--border);
}

.check {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
  cursor: pointer;
}

.check input[type='checkbox'] {
  width: 1rem;
  height: 1rem;
  cursor: pointer;
}

.done .text {
  text-decoration: line-through;
  color: var(--muted);
}

.error {
  color: var(--error);
}

dt {
  font-weight: 600;
  margin-right: 0.25rem;
}

dd {
  margin: 0;
}

dl {
  margin: 0.5rem 0;
}

code {
  background: var(--bg);
  padding: 0.125rem 0.25rem;
  border-radius: 0.25rem;
  font-size: 0.85em;
}

@media (max-width: 700px) {
  main {
    grid-template-columns: 1fr;
  }
}
</style>
