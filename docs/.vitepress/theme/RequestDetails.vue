<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Glyph from './Glyph.vue'
import { failed, preview, size, ms, type RequestRow } from './traffic'

const props = defineProps<{ row: RequestRow, en: boolean }>()
defineEmits<{ close: [] }>()
const tr = (zh: string, en: string) => props.en ? en : zh
const tab = ref('overview')
const scroll = ref<HTMLElement>()
const tabs = computed(() => [
  ['overview', tr('概览','Overview')], ['headers', tr('标头','Headers')],
  ['payload', tr('载荷','Payload')], ['response', tr('响应','Response')],
])
const timings = computed(() => {
  const { duration, wait, receive } = props.row
  return [
    { label: tr('其他耗时','Other'), value: Math.max(0, duration - wait - receive) },
    { label: tr('等待响应','Waiting'), value: wait },
    { label: tr('接收数据','Download'), value: receive },
  ]
})
const sections = computed(() => [
  { title: tr('响应标头','Response headers'), list: props.row.responseHeaders },
  { title: tr('请求标头','Request headers'), list: props.row.requestHeaders },
])
const copied = ref('')
const error = ref(false)
const content = computed(() => tab.value === 'payload' ? props.row.post : props.row.body)
const code = computed(() => content.value && preview(content.value))
watch([() => props.row, tab], () => {
  copied.value = ''
  error.value = false
  if (scroll.value) scroll.value.scrollTop = 0
})
async function copy(text: string, field: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = field
    error.value = false
  } catch { error.value = true }
}
</script>

<template>
  <aside class="os-detail" :class="{ 'os-fail': failed(row) }" :aria-label="tr('请求详情','Request details')" @keydown.esc="$emit('close')">
    <div class="os-detail-title">
      <h2 :title="row.name">{{ row.name }}</h2>
      <button type="button" class="os-icon" :title="tr('关闭详情','Close details')" @click="$emit('close')"><Glyph name="close" :size="18" /></button>
    </div>
    <div class="os-tabs">
      <button v-for="[id,label] in tabs" :key="id" type="button" :aria-pressed="tab === id" @click="tab = id">{{ label }}</button>
    </div>
    <div ref="scroll" class="os-detail-body">
      <div class="os-url">
        <code>{{ row.url }}</code>
        <button type="button" class="os-icon" :title="tr('复制网址','Copy URL')" @click="copy(row.url, 'url')">
          <Glyph :name="copied === 'url' ? 'check' : 'copy'" :size="16" />
        </button>
      </div>
      <p v-if="error" role="status">{{ tr('请选中文本手动复制。','Select the text to copy manually.') }}</p>
      <template v-if="tab === 'overview'">
        <dl class="os-meta">
          <dt>{{ tr('请求方法','Method') }}</dt><dd>{{ row.method }}</dd>
          <dt>{{ tr('状态码','Status') }}</dt><dd class="os-status">{{ row.status || tr('失败','Error') }} {{ row.reason }}</dd>
          <dt>{{ tr('响应大小','Response size') }}</dt><dd>{{ size(row.bytes) }}</dd>
        </dl>
        <section class="os-timing">
          <h3>{{ tr('请求耗时','Timing') }} <span>{{ ms(row.duration) }}</span></h3>
          <div v-if="row.duration" class="os-timing-bar">
            <i v-for="item in timings" :key="item.label" :style="{ flexGrow: item.value }"></i>
          </div>
          <div class="os-stages">
            <div v-for="item in timings" :key="item.label">
              <span>{{ item.label }}</span><b>{{ ms(item.value) }}</b>
            </div>
          </div>
        </section>
      </template>
      <template v-if="tab === 'headers'">
        <section v-for="block in sections" :key="block.title" class="os-headers">
          <h3>{{ block.title }}</h3>
          <dl v-for="(header,i) in block.list" :key="i">
            <dt>{{ header.name }}</dt><dd>{{ header.value }}</dd>
          </dl>
          <p v-if="!block.list.length">{{ tr('未记录标头','No headers recorded') }}</p>
        </section>
      </template>
      <section v-else class="os-response">
        <h3>
          {{ tab === 'payload' ? tr('请求载荷','Request payload') : tab === 'overview' ? tr('响应预览','Response preview') : tr('响应正文','Response body') }}
          <button v-if="content" type="button" class="os-icon" :title="tab === 'payload' ? tr('复制载荷','Copy payload') : tr('复制响应','Copy response')" @click="copy(content, 'body')">
            <Glyph :name="copied === 'body' ? 'check' : 'copy'" :size="16" />
          </button>
        </h3>
        <div v-if="code" class="os-code">
          <div v-for="(line, i) in code" :key="i"><span aria-hidden="true">{{ i + 1 }}</span><code><span v-for="(token, j) in line" :key="j" :class="token.color">{{ token.value }}</span></code></div>
        </div>
        <p v-else>{{ tab === 'payload' ? tr('该请求没有记录载荷。','No request payload recorded.') : tr('本条记录不包含响应正文。','No response body recorded.') }}</p>
      </section>
    </div>
  </aside>
</template>
