<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { useData, useRouter, withBase } from 'vitepress'
import { data as sections } from './search.data'
import NetworkView from './NetworkView.vue'
import Glyph from './Glyph.vue'

const { lang, isDark, frontmatter } = useData()
const router = useRouter()
const en = computed(() => lang.value.startsWith('en'))
const tr = (zh: string, english: string) => en.value ? english : zh
const doc = (path: string) => withBase((en.value ? '/en' : '') + path)
const github = 'https://github.com/Moresyl/optik-sol'
const version = computed(() => frontmatter.value.package.split('@')[1])
const tools = computed(() => [
  ['network', tr('网络请求', 'Network')],
  ['console', tr('控制台', 'Console')],
  ['element', tr('元素检查', 'Elements')],
  ['system', tr('环境与性能', 'System info')],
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
function focusSearch() {
  if (narrow.value) drawer.value = true
  else collapsed.value = false
  nextTick(() => { input.value?.focus(); input.value?.select() })
}

type View = 'network' | 'console' | 'element' | 'system' | 'install'
const active = ref<View>('network')
const previous = ref<View>('network')
const network = ref<InstanceType<typeof NetworkView>>()
const fileName = ref('')
const frame = ref<HTMLIFrameElement>()
const started = ref(false)
const inLab = computed(() => active.value !== 'network' && active.value !== 'install')
const title = computed(() => tools.value.find(([tab]) => tab === active.value)?.[1] ?? tr('接入项目', 'Set up Optik Sol'))
const demoUrl = computed(() => withBase('/lab.html') + '?lang=' + (en.value ? 'en' : 'zh') +
  '&theme=' + (isDark.value ? 'dark' : 'light'))
function lab(action = 'show') {
  if (inLab.value) frame.value?.contentWindow?.postMessage({ tab: active.value, action }, '*')
}
function show(tab: View) {
  if (tab === 'install') previous.value = active.value
  drawer.value = false
  query.value = ''
  active.value = tab
  if (inLab.value) {
    started.value = true
    nextTick(() => lab())
  }
}

const copied = ref('')
const copyError = ref(false)
const install = computed(() => [
  ['npm', 'npm install ' + frontmatter.value.package],
  [tr('在开发环境挂载', 'Mount in development'), "import { mount } from 'optik-sol'\n\nif (import.meta.env.DEV) {\n  mount().show('network')\n}"],
  [tr('或直接引入 CDN 脚本', 'Or use the CDN script'), '<script src="https://unpkg.com/' + frontmatter.value.package + '"><' + '/script>'],
])
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = text
    copyError.value = false
  } catch {
    copyError.value = true
  }
}

function shortcuts(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === 'Escape') {
    if (query.value) { query.value = ''; input.value?.focus() }
    else if (drawer.value) toggleNav()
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
        <a :href="doc('/')" class="os-logo"><Glyph name="logo" :size="29" />Optik Sol</a>
        <button type="button" class="os-icon os-toggle" :title="tr('收起侧栏','Close sidebar')" @click="toggleNav"><Glyph name="sidebar" /></button>
      </div>
      <form class="os-search" role="search" @submit.prevent="submit">
        <Glyph name="search" :size="18" />
        <input ref="input" v-model="query" autocomplete="off" spellcheck="false"
          role="combobox" aria-autocomplete="list" :aria-expanded="!!query.trim()"
          :aria-controls="query.trim() ? 'os-results' : undefined"
          :aria-activedescendant="results.length ? 'hit-' + cursor : undefined"
          :aria-label="tr('搜索文档','Search documentation')" :placeholder="tr('搜索文档','Search docs')"
          @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" />
        <button v-if="query" type="button" class="os-icon" :aria-label="tr('清空搜索','Clear search')" @click="query = ''; focusSearch()"><Glyph name="close" :size="16" /></button>
        <kbd v-else>Ctrl K</kbd>
      </form>
      <div v-if="query.trim()" id="os-results" role="listbox" :aria-label="tr('文档结果','Documentation results')">
        <a v-for="(result, index) in results" :key="result.url" :id="'hit-' + index"
          :href="withBase(result.url)" role="option" tabindex="-1" :aria-selected="index === cursor"
          @mouseenter="cursor = index">
          <strong>{{ result.heading || result.title }}</strong><small>{{ result.excerpt }}</small>
        </a>
        <p v-if="!results.length" role="status">{{ tr('没有匹配的文档，试试「网络」或「HAR」。','No matches. Try “network” or “HAR”.') }}</p>
      </div>
      <nav v-else :aria-label="tr('工作台','Workspace')">
        <h2>{{ tr('调试工具','Debugging tools') }}</h2>
        <button v-for="[tab, label] in tools" :key="tab" type="button" @click="show(tab)"
          :aria-current="active === tab ? 'page' : undefined"><Glyph :name="tab" />{{ label }}</button>
        <h2>{{ tr('文档','Documentation') }}</h2>
        <a v-for="[icon, label, path] in links" :key="path" :href="doc(path)"><Glyph :name="icon" />{{ label }}</a>
      </nav>
      <div class="os-utility">
        <a class="os-repo" :href="github" target="_blank" rel="noopener">
          <Glyph name="github" :size="19" />GitHub <small>v{{ version }}</small><Glyph name="external" :size="15" />
        </a>
        <div>
          <a :href="withBase(en ? '/' : '/en/')" :hreflang="en ? 'zh-CN' : 'en'">
            <Glyph name="language" :size="19" />{{ tr('English','中文') }}
          </a>
          <button type="button" class="os-icon" :title="isDark ? tr('切换浅色','Light mode') : tr('切换深色','Dark mode')" @click="isDark = !isDark">
            <Glyph :name="isDark ? 'sun' : 'moon'" :size="19" />
          </button>
        </div>
      </div>
    </aside>

    <main id="VPContent" class="os-main" :inert="drawer">
      <header class="os-header">
        <button type="button" class="os-icon os-toggle" :title="tr('展开侧栏','Open sidebar')" @click="toggleNav"><Glyph name="sidebar" /></button>
        <h1>{{ title }}</h1>
        <template v-if="active !== 'install'">
          <span class="os-session" :title="active === 'network' && fileName ? fileName : tr('示例数据仅在本页运行','Local sample data')">
            <span>{{ active === 'network' && fileName ? fileName : tr('示例会话','Demo session') }}</span>
          </span>
          <div class="os-head-actions">
            <button v-if="active === 'network'" type="button" class="os-btn os-upload" :aria-label="tr('导入 HAR','Import HAR')"
              :title="tr('在本地打开 HAR 文件','Open a local HAR file')" @click="network?.chooseFile()">
              <Glyph name="upload" :size="17" /><span>{{ tr('导入 HAR','Import HAR') }}</span>
            </button>
            <button type="button" class="os-btn os-primary" @click="show('install')">
              <Glyph name="code" :size="17" />{{ tr('接入项目','Install') }}
            </button>
          </div>
        </template>
        <button v-else type="button" class="os-btn os-head-actions" @click="show(previous)"><Glyph name="left" :size="16" />{{ tr('返回工作区','Back to workspace') }}</button>
      </header>
      <NetworkView v-show="active === 'network'" ref="network" :en="en" @source="fileName = $event" />
      <section v-if="started" v-show="inLab" class="os-lab">
        <div v-if="active === 'console'" class="os-lab-actions">
          <button v-for="[id, label] in [['object', tr('记录对象','Log object')], ['error', tr('模拟错误','Log error')], ['bulk', tr('写入 5,000 条','5,000 logs')]]"
            :key="id" type="button" class="os-btn" @click="lab(id)">{{ label }}</button>
        </div>
        <iframe ref="frame" :src="demoUrl" sandbox="allow-scripts" :title="tr('调试示例','Debug example')" @load="lab()"></iframe>
      </section>
      <section v-if="active === 'install'" class="os-setup">
        <div>
          <h2>{{ tr('在页面中启用 Optik Sol','Enable Optik Sol on your page') }}</h2>
          <p>{{ tr('仅在可信调试环境启用。面板可以读取请求内容与页面存储。','Enable only in trusted environments. The panel can read requests and page storage.') }}</p>
          <div v-for="[label, text] in install" :key="label">
            <h3>{{ label }}</h3>
            <div class="os-snippet"><pre><code>{{ text }}</code></pre>
              <button type="button" class="os-icon" :aria-label="tr('复制','Copy ') + label" @click="copy(text)">
                <Glyph :name="copied === text ? 'check' : 'copy'" :size="17" />
              </button>
            </div>
          </div>
          <p v-if="copyError" role="status">{{ tr('请选中代码手动复制。','Select the code to copy it manually.') }}</p>
          <a :href="doc('/guide/getting-started')">{{ tr('阅读完整接入指南','Read the setup guide') }} <Glyph name="right" :size="16" /></a>
        </div>
      </section>
    </main>
  </div>
</template>
