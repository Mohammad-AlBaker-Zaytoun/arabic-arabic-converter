import { convert, isConverted, restore, type Conversion } from '../core';
import { BlockInput } from './block-input';
import { BlockList, detailsOf, letterOf } from './block-list';
import { copy, selectAll } from './clipboard';
import { part } from './dom';
import { Editor } from './editor';
import { helpNodes, WHERE_TO_PASTE } from './help';
import { firstLanguage, rememberLanguage, translatePage, wordsFor } from './i18n/language';
import { SAMPLES } from './i18n/samples';
import type { Language } from './i18n/words';
import { LetterTable } from './letter-table';
import { Report, type Action } from './report';
import type { Block } from './stage/block';
import type { View } from './stage/layout';
import { LightTable } from './stage/light-table';

/** Above this, wait for a pause in typing before converting again. */
const CONVERT_AT_ONCE = 20_000;
const PAUSE = 150;
/** A line longer than this is likely to wrap in a design program, and wrapping breaks its order. */
const LONG_LINE = 60;
const TOP_GAP = 20;
const BOTTOM_GAP = 16;
const SHOW_BROKEN_FOR = 1500;

const lettersIn = (c: { base: string; ligature: boolean }): number => (!c.base.trim() ? 0 : c.ligature ? 2 : 1);

export class App {
  private readonly field = part('#text', HTMLTextAreaElement);
  private readonly form = part('#desk', HTMLFormElement);
  private readonly sample = part('#sample', HTMLSelectElement);
  private readonly stage = part('#stage', HTMLElement);
  private readonly canvas = part('#table', HTMLCanvasElement);
  private readonly raw = part('#raw', HTMLDetailsElement);
  private readonly output = part('#output', HTMLTextAreaElement);
  private readonly dialog = part('#info', HTMLDialogElement);
  private readonly helpBody = part('#info-body', HTMLElement);
  private readonly languageButton = part('#lang', HTMLButtonElement);
  private readonly partly = part('#partly', HTMLElement);
  private readonly foot = part('.foot', HTMLElement);

  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly touch = matchMedia('(hover: none) and (pointer: coarse)');
  private readonly table = new LightTable(this.canvas, this.calm, () => this.showFit());
  private readonly list = new BlockList(this.canvas, part('#blocks', HTMLElement));
  private readonly editor = new Editor(this.field, this.form, this.sample, () => this.update());
  private readonly report = new Report(
    part('#report', HTMLElement),
    part('#acts', HTMLElement),
    part('#spoken', HTMLElement),
  );
  private readonly letters = new LetterTable(part('#letters', HTMLElement), part('#keys', HTMLElement), {
    type: (text) => this.editor.type(text),
    erase: () => this.editor.erase(),
  });
  private readonly blocks = new BlockInput(this.canvas, this.table, {
    editable: () => this.editable,
    rightToLeft: () => this.editor.options.direction !== 'ltr',
    chose: (block, index) => this.choose(block, index),
    edited: (blocks) => this.rewrite(blocks),
    leftPrint: () => this.backToBlocks(),
  });

  private language: Language = 'en';
  private words = wordsFor('en');
  private result: Conversion = convert('');
  private alreadyConverted = false;
  private allLetters = 0;
  /** The browser did not let the page copy, and the text has not changed since. */
  private refused = false;
  private cleared: string | null = null;
  private waiting = 0;
  private opening = 0;

  start(): void {
    this.listen();
    // A browser may have kept what was typed before a reload.
    if (!this.editor.text) {
      this.editor.text = SAMPLES[0];
      this.sample.value = '';
    }
    this.speak(firstLanguage());
    this.sample.value = String(SAMPLES.findIndex((s) => s === this.editor.text));
    if (!this.sample.value) this.sample.value = '';
    this.open();
    void this.loadFonts();
  }

  /** The greeting starts broken, the way such a program shows it, and is then set right. */
  private open(): void {
    const show = this.sample.value === '0' && !this.calm.matches;
    if (show) this.setView('broken');
    this.convertNow();
    if (!show) return;
    this.opening = window.setTimeout(() => this.setView('set'), SHOW_BROKEN_FOR);
  }

  /** Slow fonts never hold the page back: it starts without them and measures again when they arrive. */
  private async loadFonts(): Promise<void> {
    const wanted = [
      ['800 40px Kufi', 'ا'],
      ['800 40px Kufi', 'a'],
      ['800 40px Vazirmatn', 'ا'],
    ];
    await Promise.allSettled(wanted.map(([font, text]) => document.fonts.load(font, text)));
    this.table.fontsChanged();
    this.editor.fit();
  }

  // ---------- language ----------

  private speak(language: Language): void {
    this.language = language;
    this.words = wordsFor(language);
    translatePage(language);
    const { words } = this;
    this.stage.setAttribute('aria-label', words.blocks);
    this.canvas.setAttribute('aria-label', words.blocks);
    this.languageButton.textContent = language === 'ar' ? 'English' : 'عربي';
    this.languageButton.lang = language === 'ar' ? 'en' : 'ar';
    const chosen = this.sample.value;
    this.sample.replaceChildren(
      new Option(words.ownText, ''),
      ...words.samples.map((s, i) => new Option(s, String(i))),
    );
    this.sample.value = chosen;
    this.helpBody.replaceChildren(...helpNodes(words.help));
    this.letters.translate(words);
    this.list.update(this.table.visible, words);
    this.tell();
  }

  // ---------- text in, blocks out ----------

  /** The text or a setting changed. */
  private update(): void {
    this.refused = false;
    this.table.hot = null;
    this.editor.fit();
    this.field.dir = this.editor.options.direction ?? 'rtl';
    if (this.editor.text.length <= CONVERT_AT_ONCE) {
      this.convertNow();
      return;
    }
    clearTimeout(this.waiting);
    this.waiting = window.setTimeout(() => this.convertNow(), PAUSE);
  }

  private convertNow(): void {
    clearTimeout(this.waiting);
    this.waiting = 0;
    const { text, options } = this.editor;
    this.alreadyConverted = isConverted(text);
    // Converting twice would turn the line around again, so converted text is read back first.
    this.result = convert(this.alreadyConverted ? restore(text, options) : text, options);
    this.allLetters = 0;
    for (const { clusters } of this.result.lines) for (const c of clusters) this.allLetters += lettersIn(c);
    this.table.show(this.result.lines);
    this.letters.count(this.result.lines, this.table.view);
    if (this.raw.open) this.output.value = this.result.output;
    this.refresh();
  }

  private refresh(): void {
    this.blocks.reset();
    this.list.update(this.table.visible, this.words);
    this.letters.light(this.table.hot);
    this.tell();
  }

  /** Another number of blocks may be in view now. */
  private showFit(): void {
    this.list.update(this.table.visible, this.words);
    this.tell();
  }

  private setView(view: View): void {
    clearTimeout(this.opening);
    part(`[name=view][value=${view}]`, HTMLInputElement).checked = true;
    if (this.table.view === view && !this.table.printed) return;
    this.table.setView(view);
    this.table.hot = null;
    this.letters.count(this.result.lines, view);
    this.refresh();
  }

  // ---------- blocks ----------

  private get editable(): boolean {
    const { table } = this;
    return (
      table.view === 'set' &&
      !table.printed &&
      table.whole &&
      !this.waiting &&
      !this.alreadyConverted &&
      !this.editor.options.breakAt
    );
  }

  private choose(block: Block | null, index: number): void {
    this.table.hot = block;
    this.list.choose(index);
    this.letters.light(block);
    this.tell();
  }

  /** The blocks were edited: write their letters back into the text. */
  private rewrite(blocks: readonly Block[]): void {
    // Without line breaks of our own, every output line is one line of the text.
    const lines = this.result.lines.map(() => '');
    for (const b of blocks) lines[b.line] += b.cluster.src;
    this.editor.text = lines.join('\n');
    this.update();
  }

  // ---------- copying ----------

  /** Copy first, then the show. */
  private async stamp(): Promise<void> {
    if (this.waiting) this.convertNow();
    if (!this.editor.text.trim()) {
      this.editor.focus(); // first: leaving the blocks writes its own line
      this.report.say(this.words.nothing);
      this.report.announce(this.words.nothing);
      return;
    }
    const copying = copy(this.result.output, () => this.revealOutput());
    this.setView('set');
    this.table.hot = null;
    this.table.stamp();
    this.letters.light(null);
    this.refused = !(await copying);
    if (this.refused) {
      this.table.unprint();
      this.output.scrollIntoView({ block: 'center' });
    }
    this.tell();
    this.report.announce(this.refused ? this.refusedMessage : this.words.copied(this.result.lines.length));
  }

  private revealOutput(): HTMLTextAreaElement {
    this.raw.open = true;
    this.output.value = this.result.output;
    return this.output;
  }

  private get refusedMessage(): string {
    if (this.touch.matches) return this.words.refusedTouch;
    return this.words.refusedKeys(navigator.userAgent.includes('Mac') ? '⌘ C' : 'Ctrl + C');
  }

  private backToBlocks(): void {
    this.table.unprint();
    this.tell();
    this.canvas.focus({ preventScroll: true });
  }

  // ---------- the line that says what is going on ----------

  private tell(): void {
    const { words, table } = this;
    const drawn = table.blocks.reduce((sum, b) => (b.seen ? sum + lettersIn(b.cluster) : sum), 0);
    this.partly.textContent = !table.whole ? words.partly(drawn, this.allLetters) : '';
    if (table.hot) {
      this.report.describe(letterOf(table.hot), detailsOf(table.hot, words));
      return;
    }
    const [message, ...actions] = this.message();
    this.report.say(message, ...actions);
    const { offsetTop, offsetHeight } = this.partly;
    table.keepClear(this.partly.textContent ? offsetTop + offsetHeight + TOP_GAP : 0, this.foot.offsetHeight + BOTTOM_GAP);
  }

  private message(): [string, ...Action[]] {
    const { words, table, editor, result } = this;
    if (this.refused) {
      return [this.refusedMessage, { label: words.selectAgain, run: () => selectAll(this.revealOutput()) }];
    }
    if (table.printed) {
      return [
        words.copied(result.lines.length),
        { label: words.again, run: () => this.backToBlocks() },
        { label: words.whereToPaste, run: () => this.showWhereToPaste() },
      ];
    }
    if (!editor.text.trim()) {
      return this.cleared === null
        ? [words.empty]
        : [words.cleared, { label: words.undo, run: () => this.unclear() }];
    }
    if (this.alreadyConverted) return [words.converted, { label: words.convertedAct, run: () => this.turnBack() }];
    if (table.view === 'broken') return [words.broken];
    if (result.missing.length) return [words.missing(result.missing.join(' '))];
    if (result.lines.some((l) => l.clusters.length > LONG_LINE)) {
      return [words.wraps, { label: words.wrapsAct, run: () => this.breakLines() }];
    }
    const ready = words.ready(result.stats.letters, result.stats.joins);
    const vowelOnLamAlef = table.blocks.some((b) => b.cluster.ligature && b.cluster.marks);
    return [vowelOnLamAlef ? `${ready} ${words.lamAlefVowel}` : ready];
  }

  private showWhereToPaste(): void {
    this.dialog.showModal();
    this.helpBody.querySelector(`#${WHERE_TO_PASTE}`)?.scrollIntoView();
  }

  private turnBack(): void {
    this.editor.text = restore(this.editor.text, this.editor.options);
    this.update();
    this.editor.focus();
  }

  private breakLines(): void {
    this.editor.breakAt(30);
    this.update();
  }

  private clear(): void {
    if (this.editor.text) this.cleared = this.editor.text;
    this.editor.text = '';
    this.update();
    this.report.announce(this.words.cleared);
    this.editor.focus();
  }

  private unclear(): void {
    if (this.cleared !== null) this.editor.text = this.cleared;
    this.cleared = null;
    this.update();
    this.editor.focus();
  }

  // ---------- events ----------

  private listen(): void {
    this.field.addEventListener('input', () => {
      this.cleared = null;
      this.sample.value = '';
      if (this.table.view === 'broken') this.setView('set');
      this.update();
    });
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.stamp();
    });
    this.form.addEventListener('change', (e) => {
      if (e.target === this.field) return;
      if (e.target === this.sample) this.takeSample();
      else this.update();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || this.dialog.open || e.repeat) return;
      e.preventDefault();
      void this.stamp();
    });
    for (const radio of document.querySelectorAll<HTMLInputElement>('[name=view]')) {
      radio.addEventListener('change', () => this.setView(radio.value === 'broken' ? 'broken' : 'set'));
    }
    part('#clear', HTMLButtonElement).addEventListener('click', () => this.clear());
    const more = part('#more', HTMLButtonElement);
    more.addEventListener('click', () => {
      more.setAttribute('aria-expanded', String(this.form.classList.toggle('open')));
    });
    this.languageButton.addEventListener('click', () => {
      this.speak(this.language === 'en' ? 'ar' : 'en');
      rememberLanguage(this.language);
    });
    part('#about', HTMLButtonElement).addEventListener('click', () => this.dialog.showModal());
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.dialog.close(); // a press on the dark area around it
    });
    this.raw.addEventListener('toggle', () => {
      if (this.raw.open) this.output.value = this.result.output;
    });
    addEventListener('resize', () => this.editor.fit());
  }

  private takeSample(): void {
    const chosen = this.sample.value;
    if (!chosen) return;
    this.editor.text = SAMPLES[Number(chosen)];
    this.sample.value = chosen;
    this.update();
  }
}
