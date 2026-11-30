<template>
  <article>
    <p>Nuxt island</p>

    <template v-if="user">
      <h2>{{ user.firstName }} {{ user.lastName }}</h2>
      <p>@{{ user.username }} · {{ user.role }}</p>

      <dl>
        <div>
          <dt>Email</dt>
          <dd>{{ user.email }}</dd>
        </div>
        <div>
          <dt>Phone</dt>
          <dd>{{ user.phone }}</dd>
        </div>
        <div>
          <dt>Company</dt>
          <dd>{{ user.company.name }}</dd>
        </div>
        <div>
          <dt>Title</dt>
          <dd>{{ user.company.title }}</dd>
        </div>
        <div>
          <dt>Location</dt>
          <dd>{{ user.address.city }}, {{ user.address.country }}</dd>
        </div>
      </dl>
    </template>

    <p v-else class="error">Could not load user #{{ userId }}.</p>

    <p>
      Rendered on the server by <code>UserCard.island.vue</code> from the in-memory user store, with no client-side
      JavaScript.
    </p>
  </article>
</template>

<script setup lang="ts">
import type { User } from '#shared/types/todo'

const props = withDefaults(defineProps<{ id?: number }>(), { id: 1 })
const userId = computed(() => Number(props.id) || 1)
const { data: user } = await useFetch<User>(() => `/api/users/${userId.value}`)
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

article {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 1rem;
  box-shadow: var(--shadow);
}

article > p:first-of-type {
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

dl {
  margin: 0.5rem 0;
}

dt {
  font-weight: 600;
  margin-right: 0.25rem;
}

dd {
  margin: 0;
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
