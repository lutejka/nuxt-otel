import type { Todo, TodosResponse, User } from '#shared/types/todo'
import { useKV } from 'nitro/kv'

const TODO_PREFIX = 'todo:'
const USER_PREFIX = 'user:'
const NEXT_TODO_ID_KEY = 'meta:nextTodoId'
const SEEDED_KEY = 'meta:seeded'

const SEED_TODOS: Todo[] = [
  { id: 1, todo: 'Read the OpenTelemetry tracing docs', completed: true, userId: 1 },
  { id: 2, todo: 'Add a span around the TODO API', completed: true, userId: 1 },
  { id: 3, todo: 'Try the useFetch spotlight', completed: false, userId: 1 },
  { id: 4, todo: 'Inspect a waterfall in the traces tab', completed: false, userId: 1 },
  { id: 5, todo: 'Emit a structured log from the server', completed: true, userId: 1 },
  { id: 6, todo: 'Count operations in the metrics panel', completed: false, userId: 1 },
  { id: 7, todo: 'Add a Nuxt island for the profile card', completed: true, userId: 1 },
  { id: 8, todo: 'Toggle a todo to emit a PUT span', completed: false, userId: 1 },
  { id: 9, todo: 'Delete a todo to emit a DELETE span', completed: false, userId: 1 },
  { id: 10, todo: 'Refresh the page to prove storage survives', completed: false, userId: 1 },
  { id: 11, todo: 'Keep all state in memory with unstorage', completed: true, userId: 1 },
  { id: 12, todo: 'Ship it', completed: false, userId: 1 },
]

const SEED_USERS: User[] = [
  {
    id: 1,
    firstName: 'Emily',
    lastName: 'Johnson',
    age: 29,
    email: 'emily.johnson@example.com',
    phone: '+1 555-0142',
    username: 'emilys',
    role: 'admin',
    company: {
      name: 'Northwind Studio',
      department: 'Engineering',
      title: 'Staff Engineer',
    },
    address: {
      city: 'Phoenix',
      state: 'Arizona',
      country: 'United States',
    },
  },
]

let seedPromise: Promise<void> | undefined

function playgroundStorage() {
  return useKV('playground')
}

function todoKey(id: number) {
  return `${TODO_PREFIX}${id}`
}

function userKey(id: number) {
  return `${USER_PREFIX}${id}`
}

async function seed() {
  const storage = playgroundStorage()

  if (await storage.getItem<boolean>(SEEDED_KEY)) {
    return
  }

  const a = await Promise.all([
    storage.setItems(SEED_TODOS.map((todo) => ({ key: todoKey(todo.id), value: todo }))),
    storage.setItems(SEED_USERS.map((user) => ({ key: userKey(user.id), value: user }))),
    storage.setItem(SEEDED_KEY, true),
    storage.setItem(NEXT_TODO_ID_KEY, SEED_TODOS.length + 1),
  ])
}

export function ensurePlaygroundSeeded() {
  seedPromise ??= seed()
  return seedPromise
}

async function readAllTodos() {
  const storage = playgroundStorage()
  const keys = (await storage.getKeys()).filter(key => key.startsWith(TODO_PREFIX))
  const items = await storage.getItems<Todo>(keys)

  return items
    .filter((item): item is { key: string; value: Todo } => item.value !== null)
    .map(item => item.value)
    .sort((a, b) => a.id - b.id)
}

export async function listTodos(limit: number, skip: number): Promise<TodosResponse> {
  await ensurePlaygroundSeeded()
  const todos = await readAllTodos()

  return {
    todos: todos.slice(skip, skip + limit),
    total: todos.length,
    skip,
    limit,
  }
}

export async function getTodoById(id: number) {
  await ensurePlaygroundSeeded()
  return await playgroundStorage().getItem<Todo>(todoKey(id))
}

export async function getRandomTodo() {
  await ensurePlaygroundSeeded()
  const todos = await readAllTodos()
  if (!todos.length) {
    return null
  }

  return todos[Math.floor(Math.random() * todos.length)]!
}

export async function addTodo(input: { todo: string; userId: number }) {
  await ensurePlaygroundSeeded()
  const storage = playgroundStorage()
  const nextId = (await storage.getItem<number>(NEXT_TODO_ID_KEY)) ?? 1
  const todo: Todo = {
    id: nextId,
    todo: input.todo,
    completed: false,
    userId: input.userId,
  }

  await storage.setItem(todoKey(todo.id), todo)
  await storage.setItem(NEXT_TODO_ID_KEY, nextId + 1)

  return todo
}

export async function updateTodoById(id: number, patch: Partial<Pick<Todo, 'todo' | 'completed'>>) {
  const current = await getTodoById(id)
  if (!current) {
    return null
  }

  const updated: Todo = { ...current, ...patch }
  await playgroundStorage().setItem(todoKey(id), updated)
  return updated
}

export async function deleteTodoById(id: number) {
  const current = await getTodoById(id)
  if (!current) {
    return null
  }

  await playgroundStorage().removeItem(todoKey(id))
  return current
}

export async function getUserById(id: number) {
  await ensurePlaygroundSeeded()
  return await playgroundStorage().getItem<User>(userKey(id))
}
