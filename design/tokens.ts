// The design system's values, all of them: nothing else in the project writes a colour, a type
// size, a radius or a distance by hand. `npm run design` turns this file into:
//   design/tokens.json     the same values as design tokens (DTCG 2025.10), which FigCraft imports
//   ui/styles/tokens.css   what the window uses
//   ui/colours.json        the account colours, which Rust reads too

type Two = [string, string]

/** Colours of the window, as [light, dark]. They follow Claude's own window. */
export const theme = {
  page: ['#ffffff', '#191919'],
  surface: ['#fafafa', '#1f1f1f'],
  'surface-hover': ['#f2f2f2', '#2a2a2a'],
  popover: ['#ffffff', '#303030'],
  text: ['#000000e6', '#ffffffed'],
  quiet: ['#00000099', '#ffffff91'],
  line: ['#00000014', '#ffffff14'],
  hover: ['#0000000d', '#ffffff13'],
  selected: ['#0000001a', '#ffffff26'],
  track: ['#0000000d', '#ffffff0d'],
  thumb: ['#ffffff', '#ffffff26'],
  button: ['#0000000d', '#ffffff26'],
  'button-hover': ['#00000013', '#ffffff37'],
  primary: ['#191919', '#efefef'],
  'primary-hover': ['#3c3c3c', '#d7d7d7'],
  'on-primary': ['#ffffff', '#0b0b0b'],
  good: ['#006c10', '#53c556'],
  danger: ['#a42528', '#f49090'],
  'danger-fill': ['#c83839', '#dc3c3d'],
  'danger-fill-hover': ['#a42528', '#c83839'],
  'on-danger': ['#ffffff', '#ffffff'],
  accent: ['#257de0', '#257de0'],
  'on-accent': ['#ffffff', '#ffffff'],
  backdrop: ['#0000007a', '#0000007a'],
} satisfies Record<string, Two>

/** What is written on an account's colour, as [on a light one, on a dark one]. */
export const onColour = {
  ink: ['#1d1715', '#ffffff'],
  'on-ink': ['#ffffff', '#1d1715'],
  'on-ink-good': ['#7ddb80', '#1f7a33'],
  faded: ['#a8a19a', '#6f6a66'],
} satisfies Record<string, Two>

/** The colours on offer for an account. The avatars come in the first eight. */
export const accountColours = {
  Terracotta: '#e08d6f',
  Sky: '#7fadd9',
  Sage: '#93ab74',
  Mauve: '#c792b2',
  Sand: '#ddb26a',
  Teal: '#6fb5ae',
  Lilac: '#a59ddb',
  Coral: '#db8279',
  Yellow: '#efc94f',
  Forest: '#3f7a54',
  Cobalt: '#4468b8',
  Graphite: '#555a68',
}

/** What the avatars are drawn with, next to the account colours. */
export const artwork = { ink: '#2b2320', cream: '#fcf4e8' }

/** What the program's icon is drawn with. The window uses them for what is about the program itself. */
export const icon = { coral: '#f95761', ink: '#0b0b0c', ivory: '#efe9dc' }

/** Pixels, in steps of four, with two half steps for what sits inside a control. */
export const space = { '0-5': 2, 1: 4, '1-5': 6, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 }
export const radius = { xs: 6, sm: 8, md: 12, lg: 16, xl: 24, full: 999 }
export const font = { xs: 12, sm: 13, md: 14, lg: 16, xl: 18, '2xl': 28 }
export const weight = { regular: 400, medium: 500, semibold: 600 }
/** Heights of what can be clicked, sides of icons, and the window's fixed parts. */
export const size = { 'control-sm': 28, control: 32, 'control-lg': 36, 'icon-sm': 16, icon: 18, bar: 48, sidebar: 252 }

/** Only in CSS: FigCraft has no variables for these. As [light, dark] or one value. */
export const shadow = {
  raised: ['0 1px 2px #0000001a', '0 1px 2px #0000001a'],
  floating: ['0 8px 24px #0000001f, 0 2px 6px #00000014', '0 8px 24px #00000052, 0 2px 6px #00000033'],
} satisfies Record<string, Two>
export const other = {
  'font-family': "'Segoe UI Variable Text', 'Segoe UI', system-ui, -apple-system, 'Ubuntu', sans-serif",
  'leading-tight': '1.25',
  leading: '1.45',
  quick: '120ms',
  smooth: '160ms',
  'layer-raised': '1',
  'layer-popover': '5',
  'layer-toast': '6',
}
