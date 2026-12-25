import { tones, uiBlockLibrary } from './catalog';


export const UI_BLOCK_EXAMPLES = [
  [
    'root = Stack([chart])',
    'chart = LineChart(["Jan","Feb"], [Series("Sales",[3,5])])',
  ].join('\n'),
  [
    'root = Stack([a])',
    'a = Card("Color", [Button("Blue","primary","Color"), Button("Red","secondary","Color")])',
  ].join('\n'),
];

const TONE_UNION = tones.map((tone) => `"${tone}"`).join(' | ');
const CHILD_LIST = /\((?:[A-Z]\w* \| )+[A-Z]\w*\)\[\]/g;

const componentLines = (): string => Object.values(uiBlockLibrary.toSpec().components)
  .map((component) => {
    const signature = component.signature.replaceAll(TONE_UNION, 'Tone').replace(CHILD_LIST, 'Item[]');
    return signature.replaceAll(': string | number,', ',').replace(/: (?:string|number|boolean)(?=[,})])/g, '')
      .replaceAll(': Item[]', '[]').replaceAll(' | ', '|');
  })
  .join('\n');

export const UI_BLOCKS_ASKING_GUIDANCE = [
  'Several independent decisions: ALWAYS an openui-lang fenced block in your reply, never a tool. One uniquely titled Card per item, Button per option (value=item, primary=your pick). Answers and notes arrive together, possibly partial.',
  'Quick clarification: question tool. A single decision on scope, approach or trade-offs: ALWAYS ask via openchamber_render({parameters:{ui,awaitAnswer:true}}); ui is an openui-lang string without fences. Use Choice; the form adds a note field (data.note).',
  UI_BLOCK_EXAMPLES[1],
].join('\n');

export function buildUiBlocksGuidance(): string {
  return [
    'Follow the user\'s requested format. Otherwise prefer ```openui-lang fenced blocks for comparisons, tables, data charts, metrics, progress and interactive controls. Use Steps for simple linear processes. Explain outside the block. Not for a few numbers, short lists, code or plain text requests.',
    'Use Mermaid when removing connections would lose information about system architecture, dependencies, branches, loops or parallel paths. Also use it for sequence, class, ER and state diagrams, mind maps and Gantt charts.',
    'Use Mermaid 13 syntax in a ```mermaid fence. Use short ASCII IDs, avoid reserved words and write labels in the user\'s language. Let colors follow the host theme. Avoid fixed colors, including sequence diagram rect and box backgrounds.',
    '',
    UI_BLOCKS_ASKING_GUIDANCE,
    '',
    'Every openui-lang block MUST start with root = Stack([...]) even for one chart. Then one name = Component(args) per line, all reachable. Positional only, omit trailing ? args. "strings", arrays, {key:value}.',
    `Tone=${TONE_UNION}. Children exclude Tab,Series. No Card/Tabs in Card, Row/Tabs/Details in Row, Tabs in Tab, Card/Tabs/Details in Details.`,
    'No named arguments: Steps([{title:"Start"},{title:"End"}], "row"), never direction: "row". Omit status entirely for architecture, pipelines or any process you explain. Only mark live execution progress with status.',
    'Series: one measured value per label (null=missing). BarChart whole=true for shares. Table cell arrays and Stat history draw sparklines. Fields return by name; value prefills.',
    UI_BLOCK_EXAMPLES[0],
    componentLines(),
  ].join('\n');
}
