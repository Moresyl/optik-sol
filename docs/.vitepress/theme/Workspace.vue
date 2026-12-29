<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { useData, useRouter, withBase } from 'vitepress'
import { data as sections } from './search.data'
import Glyph from './Glyph.vue'

const { lang, isDark, frontmatter } = useData()
const router = useRouter()
const en = computed(() => lang.value.startsWith('en'))
const tr = (zh: string, english: string) => en.value ? english : zh
const doc = (path: string) => withBase((en.value ? '/en' : '') + path)
const github = 'https://github.com/Moresyl/optik-sol'
const version = computed(() => frontmatter.value.package.split('@')[1])
const tools = computed(() => [
  ['console', tr('控制台', 'Console')],
  ['network', tr('网络请求', 'Network')],
  ['element', tr('元素检查', 'Elements')],
  ['system', tr('环境与性能', 'System & performance')],
] as const)
const links = computed(() => [
  ['book', tr('快速开始', 'Getting started'), '/guide/getting-started'],
  ['code', tr('API 参考', 'API reference'), '/reference/api'],
  ['plugin', tr('配置指南', 'Configuration'), '/guide/configuration'],
  ['history', tr('故障排查', 'Troubleshooting'), '/guide/troubleshooting'],
] as const)
const collapsed = ref(false)
const drawer = ref(false)
const narrow = ref(false)
const sidebar = computed(() => narrow.value ? drawer.value : !collapsed.value)
const toggleNav = () => {
  if (narrow.value) drawer.value = !drawer.value
  else collapsed.value = !collapsed.value
  nextTick(() => document.querySelector<HTMLElement>(sidebar.value ? '.os-side .os-toggle' : '.os-header .os-toggle')?.focus())
}
const query = ref('')
const input = ref<HTMLInputElement>()
const cursor = ref(0)
const results = computed(() => {
  const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!terms.length) return []
  return sections.filter(s => s.url.startsWith('/en/') === en.value).map(s => {
    const title = s.title.toLowerCase()
    const heading = s.heading.toLowerCase()
    const body = s.text.toLowerCase()
    let score = 0
    for (const term of terms) {
      if (heading.includes(term)) score += 10
      else if (title.includes(term)) score += s.heading ? 4 : 9
      else if (body.includes(term)) score++
      else return null
    }
    const offset = Math.max(0, body.indexOf(terms[0]) - 24)
    return { ...s, score, excerpt: (offset ? '…' : '') + s.text.slice(offset, offset + 115) }
  }).filter(item => item !== null).sort((a,b) => b.score - a.score).slice(0, 8)
})
watch(query, () => { cursor.value = 0 })
function move(direction: number) {
  if (!results.value.length) return
  cursor.value = (cursor.value + direction + results.value.length) % results.value.length
  document.getElementById('hit-' + cursor.value)?.scrollIntoView({ block: 'nearest' })
}
function submit() {
  const result = results.value[cursor.value]
  if (result) router.go(withBase(result.url))
  else input.value?.focus()
}
function focusSearch(reset = false) {
  drawer.value = false
  if (reset) query.value = ''
  nextTick(() => { input.value?.focus(); input.value?.select() })
}
const modal = ref<HTMLDialogElement>()
const demo = ref('')
const copied = ref('')
const copyError = ref(false)
const install = computed(() => ['npm i ' + frontmatter.value.package,
  '<script src="https://unpkg.com/' + frontmatter.value.package + '"><' + '/script>'])
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = text
    copyError.value = false
  } catch {
    copyError.value = true
  }
}
function showDialog(tab = '') {
  drawer.value = false
  demo.value = tab
  copied.value = ''
  copyError.value = false
  nextTick(() => modal.value?.showModal())
}
const demoUrl = computed(() => withBase('/lab.html') + '?lang=' + (en.value ? 'en' : 'zh') +
  '&theme=' + (isDark.value ? 'dark' : 'light') + '#' + demo.value)
function shortcuts(event: KeyboardEvent) {
  if (event.isComposing || modal.value?.open) return
  if (event.key === 'Escape') {
    if (drawer.value) toggleNav()
    else if (query.value) focusSearch(true)
    else input.value?.blur()
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    focusSearch()
  }
}
function resize() {
  narrow.value = window.innerWidth < 800
  if (!narrow.value) drawer.value = false
}
onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', shortcuts)
})
onUnmounted(() => {
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', shortcuts)
})
</script>

<template>
  <div class="os-workspace" :class="{ 'os-collapsed': collapsed, 'os-drawer': drawer }">
    <button v-if="drawer" type="button" class="os-scrim" tabindex="-1" :aria-label="tr('关闭侧栏','Close sidebar')" @click="toggleNav"></button>
    <aside class="os-side" :inert="!sidebar">
      <div class="os-top">
        <a :href="doc('/')" class="os-icon" aria-label="Optik Sol"><Glyph name="logo" :size="28" /></a>
        <button type="button" class="os-icon os-toggle" :title="tr('收起侧栏','Close sidebar')" @click="toggleNav"><Glyph name="sidebar" /></button>
      </div>
      <nav :aria-label="tr('工作台','Workspace')">
        <button type="button" @click="showDialog('console')"><Glyph name="new" />{{ tr('新建调试','New session') }}</button>
        <button type="button" @click="focusSearch()"><Glyph name="search" />{{ tr('搜索文档','Search docs') }}<kbd>Ctrl K</kbd></button>
        <button type="button" @click="showDialog()"><Glyph name="bolt" />{{ tr('安装 Optik Sol','Install Optik Sol') }}</button>
        <h2>{{ tr('调试工具','Debugging tools') }}</h2>
        <button v-for="[tab, label] in tools" :key="tab" type="button" @click="showDialog(tab)">
          <Glyph :name="tab" />{{ label }}
        </button>
        <h2>{{ tr('文档','Documentation') }}</h2>
        <a v-for="[icon, label, path] in links" :key="path" :href="doc(path)"><Glyph :name="icon" />{{ label }}</a>
      </nav>
      <a class="os-project" :href="github" target="_blank" rel="noopener">
        <span class="os-avatar"><Glyph name="code" :size="18" /></span>
        <span>Optik Sol<small>GitHub · v{{ version }}</small></span>
        <Glyph name="external" :size="16" />
      </a>
    </aside>

    <div class="os-main" :inert="drawer">
      <header class="os-header">
        <button type="button" class="os-icon os-toggle" :title="tr('展开侧栏','Open sidebar')" @click="toggleNav"><Glyph name="sidebar" /></button>
        <button type="button" class="os-title" @click="showDialog()" :title="tr('查看安装方式','Installation options')">Optik Sol <Glyph name="down" :size="16" /></button>
        <a class="os-language" :href="withBase(en ? '/' : '/en/')" :hreflang="en ? 'zh-CN' : 'en'">
          <Glyph name="language" :size="19" />{{ tr('English','中文') }}
        </a>
        <button type="button" class="os-icon" :title="isDark ? tr('切换浅色','Light mode') : tr('切换深色','Dark mode')" @click="isDark = !isDark">
          <Glyph :name="isDark ? 'sun' : 'moon'" />
        </button>
      </header>
      <main id="VPContent" class="os-stage" :class="{ 'os-searching': query.trim() }">
        <section class="os-center">
          <h1>{{ tr('今天想调试什么？', 'What are you debugging?') }}</h1>
          <form class="os-box" role="search" @submit.prevent="submit">
            <input ref="input" v-model="query" autocomplete="off" spellcheck="false"
              role="combobox" aria-autocomplete="list" :aria-expanded="!!query.trim()"
              :aria-controls="query.trim() ? 'os-results' : undefined"
              :aria-activedescendant="results.length ? 'hit-' + cursor : undefined"
              :aria-label="tr('搜索文档','Search documentation')"
              :placeholder="tr('搜索文档、API 或调试方法', 'Search guides, APIs, or debugging tips')"
              @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" />
            <div class="os-actions">
              <button type="button" class="os-icon" :title="tr('添加到项目','Add to your project')" @click="showDialog()"><Glyph name="plus" :size="22" /></button>
              <button type="button" class="os-scope" @click="focusSearch()"><Glyph name="search" :size="17" />{{ tr('文档搜索','Search docs') }}</button>
              <button v-if="query" type="button" class="os-icon os-clear" :title="tr('清空搜索','Clear search')" @click="focusSearch(true)"><Glyph name="close" :size="18" /></button>
              <button type="submit" class="os-icon os-submit" :disabled="!results.length" :title="tr('打开结果','Open result')"><Glyph name="up" :size="22" /></button>
            </div>
          </form>
          <div v-if="!query.trim()" class="os-suggestions">
            <a :href="doc('/guide/getting-started')"><Glyph name="code" />{{ tr('快速接入','Quick start') }}</a>
            <button type="button" @click="showDialog('console')"><Glyph name="console" />{{ tr('试用控制台','Try console') }}</button>
            <button type="button" @click="showDialog('network')"><Glyph name="network" />{{ tr('分析请求','Inspect requests') }}</button>
            <a :href="doc('/concepts/performance')"><Glyph name="system" />{{ tr('性能诊断','Performance') }}</a>
          </div>
          <div v-else id="os-results" role="listbox" :aria-label="tr('文档结果','Documentation results')">
            <a v-for="(result, index) in results" :key="result.url" :id="'hit-' + index"
              :href="withBase(result.url)" role="option" tabindex="-1" :aria-selected="index === cursor"
              @mouseenter="cursor = index">
              <Glyph name="book" :size="18" />
              <span><strong>{{ result.title }}{{ result.heading ? ' / ' + result.heading : '' }}</strong><small>{{ result.excerpt }}</small></span>
              <Glyph name="right" :size="16" />
            </a>
            <p v-if="!results.length" role="status">{{ tr('没有找到匹配内容，试试「网络」或「HAR」。','No matches. Try “network” or “HAR”.') }}</p>
          </div>
        </section>
      </main>
      <footer>{{ tr('面向移动浏览器与 WebView 的调试工具。示例数据仅在当前页面处理。','Debug mobile browsers and WebViews. Sample data stays on this page.') }}</footer>
    </div>

    <dialog ref="modal" class="os-modal" :class="{ 'os-lab': demo }" aria-labelledby="os-dialog-title"
      @close="demo = ''" @click.self="modal?.close()">
      <header>
        <h2 id="os-dialog-title">{{ demo ? tr('调试沙盒','Debug sandbox') : tr('安装 Optik Sol','Install Optik Sol') }}</h2>
        <button type="button" class="os-icon" :aria-label="tr('关闭','Close')" @click="modal?.close()"><Glyph name="close" /></button>
      </header>
      <iframe v-if="demo" :src="demoUrl" sandbox="allow-scripts" :title="tr('调试示例','Debug example')"></iframe>
      <section v-else>
        <div v-for="(text, index) in install" :key="index" class="os-install">
          <strong>{{ index ? tr('脚本标签','Script tag') : 'npm' }}</strong>
          <div><code>{{ text }}</code>
            <button type="button" class="os-icon" :aria-label="tr('复制','Copy') + (index ? ' CDN' : ' npm')" @click="copy(text)">
              <Glyph :name="copied === text ? 'check' : 'copy'" :size="18" />
            </button>
          </div>
        </div>
        <p v-if="copyError" role="status">{{ tr('请选中代码手动复制。','Select the code to copy it manually.') }}</p>
        <p>{{ tr('仅在可信调试环境启用。面板可以读取请求内容与页面存储。','Enable only in trusted environments. The panel can read requests and page storage.') }}</p>
        <a :href="doc('/guide/getting-started')">{{ tr('阅读接入指南','Read the setup guide') }} <Glyph name="right" :size="16" /></a>
      </section>
    </dialog>
  </div>
</template>
