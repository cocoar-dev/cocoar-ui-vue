import { h, type FunctionalComponent } from 'vue'

/** A translated sentence whose `backticked` parts show as code. */
export const InlineCode: FunctionalComponent<{ text: string }> = ({ text }) =>
  text.split('`').map((part, index) => index % 2 === 1 ? h('code', part) : part)
InlineCode.props = ['text']
