<script setup lang="ts">
import { computed, ref, shallowRef, watch, nextTick } from 'vue'
import Glyph from './Glyph.vue'
import RequestDetails from './RequestDetails.vue'
import { sample, parseHar, failed, size, ms, type RequestRow } from './traffic'
import './network.css'

const props = defineProps<{ en: boolean }>()
const emit = defineEmits<{ source: [name: string] }>()
const tr = (zh: string, en: string) => props.en ? en : zh
const file = ref<HTMLInputElement>()
const fault = ref('')
const rows = shallowRef(sample)
const query = ref('')
const group = ref('all')
const table = ref<HTMLElement>()
const page = ref(0)
const limit = 100
const preferred = sample.find(row => row.name === 'products')!
const selected = ref(preferred.id)
const opened = ref(false)
const dismissed = ref(false)
type SortKey = 'start' | 'name' | 'status' | 'duration' | 'bytes' | 'method'
const order = ref<SortKey>('start')
const descending = ref(false)
const categories = computed(() => [
  ['all', tr('全部', 'All')], ['api', 'Fetch/XHR'], ['js', 'JS'], ['css', 'CSS'],
  ['image', tr('图片', 'Img')], ['failed', tr('失败', 'Failed')],
])
const columns = computed(() => [
  ['name', tr('名称','Name')], ['method', tr('方法','Method')], ['status', tr('状态','Status')],
  ['bytes', tr('大小','Size')], ['duration', tr('耗时','Time')], ['start', tr('瀑布图','Waterfall')],
] as const)
const visible = computed(() => {
  const term = query.value.trim().toLowerCase()
  const key = order.value
  return rows.value.filter(row => {
    if (group.value === 'failed' ? !failed(row) : group.value !== 'all' && row.kind !== group.value) return false
    return !term || (row.method + ' ' + row.url + ' ' + row.status).toLowerCase().includes(term)
  }).sort((a, b) => {
    const v = a[key], w = b[key]
    return (v < w ? -1 : v > w ? 1 : 0) * (descending.value ? -1 : 1)
  })
})
const current = computed(() => visible.value.slice(page.value * limit, (page.value + 1) * limit))
const active = computed(() => current.value.find(row => row.id === selected.value) ?? current.value[0])
const totalSize = computed(() => visible.value.reduce((n, row) => n + Math.max(row.bytes, 0), 0))
const finish = computed(() => Math.max(0, ...visible.value.map(row => row.start + row.duration)))
const scale = computed(() => {
  const n = Math.max(1, finish.value)
  const step = Math.pow(10, Math.floor(Math.log10(n)) - 1)
  return Math.ceil(n / (step * 4)) * step * 4
})
const percent = (value: number) => 100 * value / scale.value + '%'
function sort(key: SortKey) {
  descending.value = key === order.value ? !descending.value : key === 'duration' || key === 'bytes'
  order.value = key
}
function inspect(row: RequestRow) {
  selected.value = row.id
  dismissed.value = false
  opened.value = true
}
function closeDetails() {
  opened.value = false
  dismissed.value = true
  nextTick(() => table.value?.querySelector<HTMLElement>('[data-current]')?.focus())
}
function step(event: KeyboardEvent, direction: number) {
  const target = (event.currentTarget as HTMLElement)[direction < 0 ? 'previousElementSibling' : 'nextElementSibling']
  if (target instanceof HTMLButtonElement) { target.focus(); target.click() }
}
watch([query, group, order, descending], () => { page.value = 0 })
watch([current, table], () => { if (table.value) table.value.scrollTop = 0 })
function clearFilters() { query.value = ''; group.value = 'all' }
function load(data: RequestRow[], name = '') {
  fault.value = ''
  clearFilters()
  order.value = 'start'
  descending.value = false
  page.value = 0
  opened.value = dismissed.value = false
  selected.value = data === sample ? preferred.id : -1
  rows.value = data
  if (table.value) table.value.scrollTop = 0
  emit('source', name)
}
async function readFile() {
  const input = file.value!
  const selectedFile = input.files?.[0]
  if (!selectedFile) return
  input.value = ''
  try {
    if (selectedFile.size > 20 * 1024 * 1024) throw new Error('limit')
    load(parseHar(await selectedFile.text()), selectedFile.name)
  } catch (err) {
    fault.value = err instanceof Error && err.message === 'limit'
      ? tr('请选择不超过 20 MB、5,000 条请求的 HAR 文件。', 'Choose a HAR file up to 20 MB and 5,000 entries.')
      : tr('无法读取文件，请选择包含请求记录的 HAR 文件。', 'Choose a valid HAR file containing requests.')
  }
}
defineExpose({ chooseFile: () => file.value?.click() })
</script>

<template>
  <section class="os-net" :class="{ 'os-opened': opened && active && !dismissed }">
    <input ref="file" type="file" accept=".har,.json,application/json" hidden @change="readFile" />
    <div v-if="fault" class="os-alert" role="alert">{{ fault }}
      <button type="button" class="os-icon" :title="tr('关闭','Dismiss')" @click="fault = ''"><Glyph name="close" :size="16" /></button>
    </div>
    <div class="os-split">
      <div class="os-list">
        <div class="os-toolbar">
          <label class="os-filter">
            <Glyph name="filter" :size="17" />
            <input v-model="query" type="search" :placeholder="tr('筛选请求','Filter requests')" :aria-label="tr('筛选请求','Filter requests')" @keydown.esc="query = ''" />
          </label>
          <div class="os-kinds">
            <button v-for="[id, label] in categories" :key="id" type="button"
              :aria-pressed="id === group" @click="group = id">{{ label }}</button>
          </div>
          <div class="os-list-actions">
            <button type="button" class="os-icon" :title="tr('重新加载示例','Reload example')" @click="load(sample)"><Glyph name="replay" :size="18" /></button>
            <button type="button" class="os-icon" :disabled="!rows.length" :title="tr('清空请求','Clear requests')" @click="load([])"><Glyph name="trash" :size="17" /></button>
          </div>
        </div>
        <div ref="table" class="os-rows">
          <div class="os-grid os-cols">
            <button v-for="[key,label] in columns" :key="key" type="button" :class="'os-' + key"
              @click="sort(key)" :title="tr('按','Sort by ') + label + tr('排序','')">
              {{ label }}
              <Glyph v-if="order === key && key !== 'start'" name="up" :class="{ flip: descending }" :size="13" />
              <Glyph v-else-if="key === 'duration'" name="sort" :size="15" />
              <span v-if="key === 'start'">{{ ms(scale) }}</span>
            </button>
          </div>
          <div v-if="current.length" :aria-label="tr('请求记录','Requests')" role="group">
            <button v-for="row in current" :key="row.id" type="button" class="os-grid os-row"
              :class="['os-type-' + row.kind, { 'os-fail': failed(row) }]"
              :aria-pressed="!dismissed && active?.id === row.id"
              :data-current="active?.id === row.id ? '' : undefined"
              @click="inspect(row)" @keydown.up.prevent="step($event,-1)" @keydown.down.prevent="step($event,1)">
              <span class="os-name" :title="row.url">
                <Glyph :name="row.kind === 'js' ? 'code' : row.kind === 'other' ? 'doc' : row.kind" :size="17" />
                <span>{{ row.name }}</span>
              </span>
              <span class="os-method">{{ row.method }}</span>
              <span class="os-status">{{ row.status || tr('失败','Error') }}</span>
              <span class="os-bytes">{{ size(row.bytes) }}</span>
              <span class="os-duration">{{ ms(row.duration) }}</span>
              <span class="os-start" :title="ms(row.start) + ' → ' + ms(row.start + row.duration)">
                <i :style="{ left: percent(row.start), width: percent(row.duration), '--lead': row.duration ? (1 - (row.wait + row.receive) / row.duration) * 100 + '%' : '0%' }"></i>
              </span>
            </button>
          </div>
          <div v-else class="os-empty">
            <Glyph :name="rows.length ? 'filter' : 'network'" :size="26" />
            <p>{{ rows.length ? tr('没有匹配的请求','No matching requests') : tr('请求列表已清空','Request list cleared') }}</p>
            <button v-if="rows.length" class="os-btn" type="button" @click="clearFilters">{{ tr('重置筛选','Reset filters') }}</button>
            <button v-else class="os-btn" type="button" @click="load(sample)">{{ tr('加载示例','Load example') }}</button>
          </div>
        </div>
        <footer class="os-totals">
          <span role="status">{{ visible.length }}{{ tr(' 个请求', visible.length === 1 ? ' request' : ' requests') }}</span>
          <span>{{ tr('大小','Size') }} <b>{{ size(totalSize) }}</b></span>
          <span>{{ tr('完成','Finish') }} <b>{{ ms(finish) }}</b></span>
          <div v-if="visible.length > limit" class="os-pager">
            <button type="button" class="os-icon" :title="tr('上一页','Previous page')" :disabled="page === 0" @click="page--"><Glyph name="left" :size="16" /></button>
            {{ page + 1 }}/{{ Math.ceil(visible.length / limit) }}
            <button type="button" class="os-icon" :title="tr('下一页','Next page')" :disabled="(page + 1) * limit >= visible.length" @click="page++"><Glyph name="right" :size="16" /></button>
          </div>
        </footer>
      </div>
      <RequestDetails v-if="active && !dismissed" :row="active" :en="en" @close="closeDetails" />
    </div>
  </section>
</template>
