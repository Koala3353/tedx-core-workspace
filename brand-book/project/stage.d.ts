/* Types for stage.js, core.js and forms.js. The script defines window.TEDxStage.
   In a TypeScript project, add this file to "include" or reference it from one of your own files. */
export {};

type Target<T extends Element = HTMLElement> = T | string;
type DateLike = Date | string | null;

/** Anything that keeps running can be undone. */
interface Handle { destroy(): void }

/** Options shared by every control that holds an answer. */
interface ControlOptions<V> {
  /** Submits the answer with the form under this name. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  /** Shown when a required answer is missing. */
  emptyMessage?: string;
  /** Returns a sentence when the answer is wrong, or an empty string. */
  validate?(value: V): string | null | undefined;
}
interface Control<V> extends Handle {
  readonly el: HTMLElement;
  readonly value: V;
  validate(): boolean;
  setError(message?: string): void;
  disable(off?: boolean): void;
  reset(): void;
}
interface Popup { open(): void; close(): void }
interface ToastOptions {
  type?: 'success' | 'info' | 'warn' | 'error' | 'loading';
  word?: string; action?: string; onAction?(): void; close?: boolean; ms?: number; onClose?(): void;
}
interface Toast { el: HTMLElement; close(): void; update(type: string, message: string, ms?: number): void }
interface Toaster {
  (message: string, options?: ToastOptions): Toast;
  success(message: string, options?: ToastOptions): Toast;
  info(message: string, options?: ToastOptions): Toast;
  warn(message: string, options?: ToastOptions): Toast;
  error(message: string, options?: ToastOptions): Toast;
  loading(message: string, options?: ToastOptions): { el: HTMLElement; close(): void; done(message: string, ms?: number): void; fail(message: string, ms?: number): void };
  promise<T>(work: Promise<T>, messages: { loading: string; success: string | ((value: T) => string); error: string | ((error: unknown) => string) }): Promise<T>;
}
interface Dialog extends Handle { el: HTMLElement; open(from?: Element): void; close(value?: string): unknown; toggle(from?: Element): unknown; isOpen(): boolean }
interface TimeLeft { d: number; h: number; m: number; s: number }
interface CalendarEvent { title: string; start: string | Date; end?: string | Date; where?: string; note?: string }

export interface TEDxStageApi {
  readonly version: string;

  /* Motion */
  reduced(): boolean;
  onReduced(run: (reduced: boolean) => void): () => void;
  spring(from: number, to: number, onFrame: (x: number) => void, options?: { k?: number; c?: number }): unknown;
  nudge(el: Target): void;
  shake(el: Target): void;
  celebrate(from: Target<Element>, options?: { count?: number; spread?: number; into?: Target<Element> }): void;
  drawArt(svg: Target<Element>): Handle & { replay(): void };
  morph<T>(button: Target, work: Promise<T>, options?: { doneLabel?: string; hold?: number }): Promise<T>;

  /* Time */
  timeLeft(iso: string | Date): TimeLeft;
  countdown(root: Target, iso: string, options?: { roll?: boolean; onEnd?(root: HTMLElement): void }): Handle & { stop(): void };
  rollDigits(el: Target, value: number, pad?: number): void;

  /* Structure */
  tabs(root: Target, onChange?: (...args: any[]) => void): Handle & { select(tab: number | Target): void; index(): number };
  accordion(root: Target, options?: { single?: boolean }): Handle & { open(index: number): void; close(index: number): void };
  notice(el: Target, options?: { id?: string; onClose?(): void }): Handle & { close(): void; show(): void };

  /* Dashboard */
  chart(el: Target): Handle & { showTable(on?: boolean): void };
  columns(el: Target, options: { label: string; series: string[]; points: { label: string; values: number[] }[] }): Handle;
  checklist(el: Target, options?: { onChange?(box: HTMLInputElement, count: { done: number; total: number }): void }): Handle & { refresh(): { done: number; total: number } };
  /** onSave returns your own request. The bar says "Saved" only after it succeeds. */
  saveBar(bar: Target, form: Target<HTMLFormElement>, options: { onSave(data: FormData): Promise<unknown>; failed?: string }): Handle & { dirty(): boolean; save(): void };
  multiChoice(el: Target, options?: { empty?: string; all?: string; onChange?(values: string[]): void }): Handle & Popup & { readonly value: string[] };

  /* Overlays */
  toaster: Toaster;
  toast(message: string, options?: { action?: string; onAction?(): void; ms?: number }): unknown;
  dialog(el: Target): Dialog;
  sheet(el: Target): Dialog;
  popover(trigger: Target, panel: Target, options?: Record<string, unknown>): Handle & Popup & { toggle(): void; reposition(): void };
  menu(trigger: Target, menu: Target, options?: { placement?: string; onSelect?(value: string, item: HTMLElement): void }): Handle & Popup;
  tooltip(root?: Target | Document, options?: { delay?: number }): Handle & { el: HTMLElement; hide(): void };
  place(anchor: Element, floating: HTMLElement, placement?: string, size?: unknown, gap?: number): unknown;
  progress(el: Target, options?: { busyText?: string; doneText?: string }): Handle & { el: HTMLElement; set(value: number | null): unknown };
  steps(el: Target): Handle & { el: HTMLElement; go(index: number): unknown; next(): unknown; back(): unknown; index(): number };

  /* Loading */
  /** mood 'broken' and 'lost' are for error pages. */
  particles(el: Target, options?: { label?: string | false; mood?: 'turning' | 'broken' | 'lost' }): Handle & { done(): Promise<void> };
  /** For a list or a section. Three rows or more get the ring, and one or two get a short wave of dots. */
  sectionLoader(el: Target, options?: { rows?: number; label?: string; wait?: number }): Handle & { done(): void };
  /** Dots that form a picture. An icon is a 24 by 24 line <svg>, its selector or its markup. */
  dotShape(el: Target, options?: { picture?: 'ring' | 'done' | string | SVGElement; motion?: 'breathe' | 'swing' | 'float' | 'none'; enter?: 'gather' | 'rise'; rest?: number; dots?: number }): Handle & { show(picture: 'ring' | 'done' | string | SVGElement, motion?: 'breathe' | 'swing' | 'float' | 'none'): void; pulse(): void };
  /** Call start() on every page change. The ring appears only when the wait is noticeable. */
  pageLoader(options?: { label?: string; within?: Target; icon?: string | SVGElement; wait?: number; stay?: number }): Handle & { start(): void; stop(): void };
  /** The check forms only after onConfirm resolves. Reject, or resolve false, when the work was not saved. */
  slide(button: Target<HTMLButtonElement>, options: { action: string; doneLabel?: string; cover?: Target; onConfirm(): Promise<unknown> | boolean | void; onDone?(): void; onError?(error: unknown): void }): Handle & { reset(): void; confirm(): void };
  finish(from: Target, options?: { label?: string; cover?: Target }): Handle & { gather(): Promise<void>; back(): void; leave(): void };
  loader(el: Target, options?: { label?: string; short?: boolean }): Handle & { say(text: string): void; replay(): void; progress(value: number): void; done(): Promise<void> };
  skeleton(el: Target, options?: { delay?: number; min?: number; label?: string }): Handle & { done(content?: Target): Promise<HTMLElement | null> };

  /* Form fields */
  field(wrapper: Target, options?: { validate?(value: string): string | null | undefined; required?: boolean; label?: string; emptyMessage?: string }): Handle & { el: HTMLElement; input: HTMLInputElement | HTMLTextAreaElement; set(value: string): void; setError(message?: string): void; disable(off?: boolean): void; validate(): boolean; reset(): void };
  counter(textarea: Target, options?: { max?: number }): Handle & { over(): boolean };
  phone(input: Target, options?: { text?: Record<string, string> }): Handle & { full(): string; [method: string]: any };
  segmented(fieldset: Target): Handle & { place(): void };
  toggle(button: Target, options?: { name?: string; value?: string; on?: boolean; onChange?(on: boolean): void }): Handle & { el: HTMLElement; readonly value: boolean; set(on: boolean): void; reset(): void; disable(off?: boolean): void };
  stepper(el: Target, options?: ControlOptions<number> & { min?: number; max?: number; value?: number; onChange?(value: number): void }): Control<number> & { get(): number; set(value: number): void };
  slider(el: Target, options?: { format?(value: number): string }): Handle & { update(): void };
  rating(el: Target, options?: { labels?: string[]; onChange?(value: number, label: string): void }): Handle & { get(): number };
  otp(el: Target, options?: ControlOptions<string> & { length?: number; errorMessage?: string; text?: Record<string, string>; onComplete?(code: string): boolean | void | Promise<boolean | void> }): Control<string> & { code(): string };
  resend(button: Target, options?: { seconds?: number; onSend?(): void }): Handle & { stop(): void };
  /** Nothing is uploaded unless you pass `upload`. Without it, files stay in the native input. */
  fileDrop(el: Target, options?: ControlOptions<File[]> & {
    accept?: string[]; maxBytes?: number; maxFiles?: number; text?: Record<string, any>;
    upload?(file: File, tools: { progress(fraction: number): void; signal: AbortSignal }): Promise<any>;
    onFiles?(files: File[]): void; onError?(message: any, file: any): void;
  }): Control<File[]> & { add(files: File[] | FileList): void; results(): unknown[]; busy(): boolean };

  /* Pickers */
  datePicker(field: Target, options?: ControlOptions<Date | null> & { value?: DateLike; min?: DateLike; max?: DateLike; month?: DateLike; inline?: boolean; note?: string; onChange?(date: Date, label: string): void }): Control<Date | null> & Popup & { set(date: DateLike): void; setLimits(min: DateLike, max: DateLike): void };
  dateRangePicker(field: Target, options?: ControlOptions<{ from: Date | null; to: Date | null }> & { value?: [DateLike, DateLike]; min?: DateLike; max?: DateLike; quick?: false | { label: string; from: DateLike; to: DateLike }[]; text?: Record<string, any>; onChange?(from: Date, to: Date, nights: number): void }): Control<{ from: Date | null; to: Date | null }> & Popup & { set(from: DateLike, to: DateLike): void };
  typedDate(fieldset: Target, options?: ControlOptions<Date | null> & { value?: DateLike; min?: string; max?: string; minMessage?: string; maxMessage?: string; birthday?: boolean }): Control<Date | null> & { set(value: DateLike): void };
  timeSlots(el: Target, options?: ControlOptions<string | null> & { onChange?(value: string, slot?: HTMLElement): void }): Control<string | null> & { set(value: string | null): void; select(slot: HTMLElement): void };
  /** The value is in minutes after midnight, and the form receives `14:30`. */
  timeField(el: Target, options?: ControlOptions<number | null> & { value?: number | string; step?: number; onChange?(minutes: number, label: string): void }): Control<number | null> & Popup & { readonly label: string; set(value: number | string | null): void };
  select(el: Target, options?: ControlOptions<string> & { onChange?(value: string, label: string): void }): Control<string> & { set(value: string): void; refresh(): void };
  combobox(el: Target, options: ControlOptions<string> & { options: string[]; noun?: string | [string, string]; strict?: boolean; onChange?(value: string): void }): Control<string> & { set(value: string): void; setOptions(options: string[]): void };
  tags(el: Target, options: ControlOptions<string[]> & { options: string[]; value?: string[]; max?: number; noun?: string | [string, string]; text?: Record<string, any>; onChange?(value: string[]): void }): Control<string[]> & { set(value: string[]): void; add(value: string): void; remove(value: string): void };
  formatDate(date: DateLike): string;

  /* Checking */
  validateForm(form: Target<HTMLFormElement>, options?: { fields?: unknown[]; groups?: { el: Target; message: string; [option: string]: unknown }[]; summary?: Target; [option: string]: unknown }): Handle & { check(): boolean; [method: string]: any };
  groupError(host: HTMLElement, focus: HTMLElement | null, message: string): void;

  /* Button and text effects */
  magnetic(button: Target, options?: { strength?: number; radius?: number }): Handle;
  hold(button: Target, options?: { ms?: number; onConfirm?(button: HTMLElement): void; hint?: string }): Handle & { reset(): void };
  copyButton(button: Target, text: string | (() => string), options?: { doneLabel?: string; ms?: number }): Handle;
  burst(button: Target, options?: { count?: number }): void;
  odometer(el: Target, value: number, options?: { from?: number }): void;

  calendarFile(event: CalendarEvent): void;
  calendarLinks(event: CalendarEvent): { google: string; outlook: string };
  /** Turns a button into a menu of calendars. Return false from onAdd to handle the choice yourself. */
  addToCalendar(button: Target, event: CalendarEvent & { onAdd?(kind: 'google' | 'apple' | 'outlook' | 'file'): boolean | void }): Handle & Popup;

  /** Undoes every helper inside an element and restores its markup. */
  destroy(root: Target<Element>): void;
  /* For writing new helpers in the same way as the built-in ones. */
  bin(el: Element, key: string, snapshot?: boolean): any;
  entry(host: Element, bin: any, options: any, controls: any): any;
}

declare global {
  interface Window { TEDxStage: TEDxStageApi }
  const TEDxStage: TEDxStageApi;
}
