import { LINKS } from './help-links';
import type { HelpSection } from './words';

export const helpEn: readonly HelpSection[] = [
  {
    title: 'What this does',
    before: [
      'An Arabic letter has up to four shapes: alone, start, middle and end. Some programs do not know this. They draw every letter alone, and from left to right. This tool picks the right shape for each letter, puts the line in the order your eye needs, and gives you text that such a program can draw as it is.',
    ],
  },
  {
    title: 'First, see if your program can do Arabic by itself',
    before: ['If it can, use that and paste your normal text. It stays easy to edit, search and correct.'],
    list: [
      `Photoshop 23.0 (October 2021) or newer: [Arabic is built in](${LINKS.photoshop}). Choose right-to-left in the Paragraph panel. In older versions, look for World-Ready Layout in Preferences, Type.`,
      `Illustrator: in Preferences, Type, turn on Show Indic Options. Then choose a [Middle Eastern & South Asian composer](${LINKS.illustrator}) in the Paragraph panel menu.`,
      `InDesign: choose the [World-Ready Paragraph Composer](${LINKS.indesign}) in the Paragraph panel menu.`,
      `After Effects: recent versions have [text direction buttons](${LINKS.afterEffects}) in the Paragraph panel. In older versions, [users suggest](${LINKS.afterEffectsForum}) the South Asian and Middle Eastern text engine in Preferences, Type.`,
      `Premiere Pro: we found no Adobe page about it, only [users' advice](${LINKS.premiereForum}). Try normal text first.`,
    ],
    after: ['These notes come from Adobe pages and forums, December 2026. Menu names can differ in your version.'],
  },
  {
    title: 'Where to paste the converted text',
    list: [
      'In a text box that shows Arabic letters apart: an older version, or a program where Arabic cannot be turned on.',
      'Leave its Arabic and right-to-left options off. A program that handles Arabic would turn the converted text around a second time.',
      'Use a font that contains the ready-made Arabic shapes. If you see empty boxes, try another font.',
      'Keep each line short enough to fit. If the program wraps a line by itself, the words change order. “Break lines at” cuts them for you.',
    ],
    after: ['We have not tried this inside an Adobe program. “Without the tool” is our own drawing of the problem.'],
  },
  {
    title: 'Good to know',
    list: [
      'Converted text cannot be searched or spell-checked. Keep your original. To get it back, paste the converted text here.',
      'A few letters, such as some Kurdish ones, have no ready-made shapes in Unicode, so they stay apart.',
      'Your text stays in this page. Nothing is sent anywhere.',
    ],
  },
  {
    title: 'Credits',
    before: [
      'Shapes and order follow the Unicode Standard and its data. Fonts: Noto Kufi Arabic and Vazirmatn, both under the SIL Open Font License. The idea of the first version came from The Arabic Writer by Omar Muhammad. None of that code is used here.',
    ],
  },
];
