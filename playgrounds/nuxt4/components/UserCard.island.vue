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
import type { User } from '~/types/todo'

const props = withDefaults(defineProps<{ id?: number }>(), { id: 1 })
const userId = computed(() => Number(props.id) || 1)
const { data: user } = await useFetch<User>(() => `/api/users/${userId.value}`)
</script>
