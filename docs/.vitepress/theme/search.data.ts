import { createContentLoader } from 'vitepress'

export interface Section {
  title: string
  heading: string
  url: string
  text: string
}
declare const data: Section[]
export { data }

const plain = (html: string) => html
  .replace(/<a class="header-anchor"[^>]*>.*?<\/a>/g, '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&(lt|gt|quot|amp|#39);/g, (_, entity) =>
    ({ lt: '<', gt: '>', quot: '"', amp: '&', '#39': "'" })[entity] ?? '')
  .replace(/\s+/g, ' ').trim()

export default createContentLoader('**/*.md', {
  render: true,
  transform(pages) {
    return pages.flatMap(({ html, url, frontmatter }) => {
      if (!html || frontmatter.layout === false) return []
      const title = plain(html.match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1] ?? frontmatter.title ?? '')
      const sections: Section[] = []
      for (const block of html.split(/(?=<h[123]\b)/)) {
        const header = block.match(/^<h([123])\b[^>]*\bid="([^"]+)"[^>]*>(.*?)<\/h\1>/s)
        if (!header) continue
        const heading = header[1] === '1' ? '' : plain(header[3])
        sections.push({
          title, heading, url: url + (heading ? '#' + header[2] : ''),
          text: plain(block.slice(header[0].length)),
        })
      }
      return sections
    })
  },
})
