<template>
  <section>
    <header>
      <div>
        <h2>Your todos</h2>
        <p>{{ completedCount }} of {{ todos.length }} done · {{ total }} in storage</p>
      </div>
      <button type="button" :disabled="status === 'pending'" @click="refresh()">
        {{ status === 'pending' ? 'Refreshing…' : 'Refresh' }}
      </button>
    </header>

    <form class="composer" @submit.prevent="createTodo">
      <input
        v-model="newTodo"
        type="text"
        maxlength="120"
        placeholder="What needs doing?"
        aria-label="New todo"
      />
      <button type="submit" :disabled="!newTodo.trim() || creating">
        {{ creating ? 'Adding…' : 'Add' }}
      </button>
    </form>

    <p aria-live="polite">{{ message }}</p>

    <p v-if="status === 'pending' && !todos.length">Loading todos…</p>
    <p v-else-if="error" class="error">Could not load todos: {{ error.message }}</p>
    <ul v-else>
      <li v-for="todo in todos" :key="todo.rowKey" :class="{ done: todo.completed }">
        <label class="check">
          <input
            type="checkbox"
            :checked="todo.completed"
            :disabled="busy.has(todo.rowKey)"
            @change="toggleTodo(todo)"
          />
          <span class="text">{{ todo.todo }}</span>
        </label>
        <span>#{{ todo.id }} · user {{ todo.userId }}</span>
        <button
          type="button"
          :disabled="busy.has(todo.rowKey)"
          :aria-label="`Delete ${todo.todo}`"
          @click="deleteTodo(todo)"
        >
          ×
        </button>
      </li>
    </ul>

    <p>
      Todos live in Nitro's in-memory unstorage mount. Changes survive a page reload and reset when the dev server
      restarts.
    </p>
  </section>
</template>

<script setup lang="ts">
import type { Todo, TodosResponse } from '#shared/types/todo'

interface TodoRow extends Todo {
  rowKey: string
  remoteId: number
}

const { data, status, error, refresh } = await useAsyncData(
  'todos',
  () => $fetch<TodosResponse>('/api/todos', { query: { limit: 10 } }),
)

const todos = ref<TodoRow[]>([])
const total = ref(0)
const newTodo = ref('')
const creating = ref(false)
const busy = reactive(new Set<string>())
const message = ref('')

let localSequence = 0
let messageTimer: ReturnType<typeof setTimeout> | undefined

watch(data, (value) => {
  todos.value = (value?.todos ?? []).map(todo => ({
    ...todo,
    remoteId: todo.id,
    rowKey: `server-${todo.id}`,
  }))
  total.value = value?.total ?? 0
}, { immediate: true })

const completedCount = computed(() => todos.value.filter(todo => todo.completed).length)

async function createTodo() {
  const text = newTodo.value.trim()
  if (!text || creating.value) {
    return
  }

  creating.value = true
  try {
    const created = await $fetch<Todo>('/api/todos', {
      method: 'POST',
      body: { todo: text, userId: 1 },
    })

    todos.value = [
      {
        ...created,
        remoteId: created.id,
        rowKey: `local-${++localSequence}`,
      },
      ...todos.value,
    ]
    total.value += 1
    newTodo.value = ''
    flash(`Added “${created.todo}”`)
  } catch {
    flash('Could not add the todo')
  } finally {
    creating.value = false
  }
}

async function toggleTodo(todo: TodoRow) {
  if (busy.has(todo.rowKey)) {
    return
  }

  const next = !todo.completed
  todo.completed = next
  busy.add(todo.rowKey)

  try {
    const updated = await $fetch<Todo>(`/api/todos/${todo.remoteId}`, {
      method: 'PUT',
      body: { completed: next },
    })
    todo.completed = updated.completed
  } catch {
    todo.completed = !next
    flash(`Could not update todo #${todo.id}`)
  } finally {
    busy.delete(todo.rowKey)
  }
}

async function deleteTodo(todo: TodoRow) {
  if (busy.has(todo.rowKey)) {
    return
  }

  busy.add(todo.rowKey)
  try {
    await $fetch(`/api/todos/${todo.remoteId}`, { method: 'DELETE' })
    todos.value = todos.value.filter(item => item.rowKey !== todo.rowKey)
    total.value = Math.max(total.value - 1, 0)
    flash(`Deleted “${todo.todo}”`)
  } catch {
    flash(`Could not delete todo #${todo.id}`)
  } finally {
    busy.delete(todo.rowKey)
  }
}

function flash(text: string) {
  message.value = text
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => {
    if (message.value === text) {
      message.value = ''
    }
  }, 3200)
}
</script>

<style>
:root {
  --bg: #f8f9fa;
  --surface: #fff;
  --border: #dee2e6;
  --text: #212529;
  --muted: #6c757d;
  --error: #dc3545;
  --accent: #0d6efd;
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
</style>
