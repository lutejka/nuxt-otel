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
import type { Todo, TodosResponse } from '~/types/todo'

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
