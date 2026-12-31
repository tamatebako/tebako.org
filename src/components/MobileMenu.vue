<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'

interface NavChild {
  label: string
  href: string
  description?: string
}

interface NavItem {
  label: string
  href: string
  children?: NavChild[]
}

const props = defineProps<{ nav: NavItem[]; class?: string }>()

const open = ref(false)
const isClient = ref(false)

watch(open, (v) => {
  document.body.style.overflow = v ? 'hidden' : ''
})

function toggle() {
  open.value = !open.value
}

function close() {
  open.value = false
}

onMounted(() => {
  isClient.value = true
  document.addEventListener('astro:after-swap', close)
})

onBeforeUnmount(() => {
  document.body.style.overflow = ''
  document.removeEventListener('astro:after-swap', close)
})
</script>

<template>
  <button
    type="button"
    :class="props.class"
    @click="toggle"
    :aria-expanded="open"
    aria-label="Toggle navigation menu"
    class="relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--tb-c-divider)] text-[var(--tb-c-text-1)] transition-colors hover:border-[var(--tb-c-accent)] hover:text-[var(--tb-c-accent)]"
  >
    <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </svg>
  </button>

  <!-- Teleported to body only after mount: Astro SSRs islands in isolation, so a
       Teleport cannot place its hydration anchors in body — hydrating it in place
       makes Vue adopt (and remove) the real <header>. Teleporting is also what
       escapes the header's backdrop-filter, which is the containing block for
       fixed descendants — in place, inset-0 pins this overlay to the 64px header
       strip instead of the viewport. -->
  <Teleport v-if="isClient" to="body">
    <Transition name="tb-mobile-menu">
      <div
        v-if="open"
        class="fixed inset-0 z-[60] overflow-y-auto md:hidden"
        style="background: var(--tb-c-bg);"
      >
      <div class="flex h-16 items-center justify-between px-6">
        <span class="font-[var(--font-display)] text-lg font-medium">tebako</span>
        <button
          type="button"
          @click="close"
          aria-label="Close navigation menu"
          class="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--tb-c-divider)]"
        >
          <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="6" y1="18" x2="18" y2="6" />
          </svg>
        </button>
      </div>
      <nav class="flex flex-col gap-2 px-6 py-8">
        <template v-for="item in nav" :key="item.label">
          <a
            :href="item.href"
            @click="close"
            class="border-b border-[var(--tb-c-divider)] py-4 font-[var(--font-display)] text-2xl font-medium text-[var(--tb-c-text-1)]"
          >
            {{ item.label }}
          </a>
          <div v-if="item.children" class="-mt-2 mb-2 flex flex-col gap-1 border-b border-[var(--tb-c-divider)] pb-4 pl-4">
            <a
              v-for="child in item.children"
              :key="child.href"
              :href="child.href"
              @click="close"
              class="py-2 font-[var(--font-mono)] text-sm text-[var(--tb-c-text-2)]"
            >
              {{ child.label }}
            </a>
          </div>
        </template>
      </nav>
    </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.tb-mobile-menu-enter-active,
.tb-mobile-menu-leave-active {
  transition: opacity 0.3s var(--ease-out-quint, ease), transform 0.3s var(--ease-out-quint, ease);
}
.tb-mobile-menu-enter-from {
  opacity: 0;
  transform: translateY(-100%);
}
.tb-mobile-menu-leave-to {
  opacity: 0;
  transform: translateY(-100%);
}
</style>
