/* Types for stage.js, core.js, forms.js and scenes.js. The script defines window.TEDxStage.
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
type RegistrationState = 'soon' | 'open' | 'few' | 'waitlist' | 'closed';
interface SearchItem { title: string; href?: string; note?: string; group?: string; words?: string[] }
interface Ticket { [detail: string]: unknown }

export interface TEDxStageApi {
  readonly version: string;

  /* Motion */
  reduced(): boolean;
  onReduced(run: (reduced: boolean) => void): () => void;
  reveal(root?: Target<Element>, options?: Record<string, unknown>): Handle;
  words(el: Target): void;
  boot(host: Target, options?: { mode?: 'full' | 'short'; logo?: string }): Handle & { replay(): void };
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
  siteHeader(el: Target): Handle & Popup;
  notice(el: Target, options?: { id?: string; onClose?(): void }): Handle & { close(): void; show(): void };
  /** Chooses one of five messages from the dates and the seats that remain. */
  registrationStatus(el: Target, options?: { opens?: string | Date; closes?: string | Date; left?: number; few?: number; waitlist?: boolean; state?: RegistrationState; onChange?(state: RegistrationState): void }): Handle & { readonly state: RegistrationState; update(options: { left?: number; state?: RegistrationState | null; opens?: string | Date; closes?: string | Date }): void };
  themeStatement(el: Target): Handle & { fit(): void; replay(): void };
  agendaFilter(filter: Target, list: Target): Handle & { show(session?: string): void };
  eventPhase(el: Target, options: { opens: string | Date; ends: string | Date; onChange?(phase: 'before' | 'during' | 'after'): void }): Handle & { readonly phase: 'before' | 'during' | 'after'; preview(phase?: 'before' | 'during' | 'after' | null): void };
  showMore(list: Target, button: Target, options?: { step?: number; start?: number; total?: number; noun?: string; note?: Target; load?(count: number): Promise<HTMLElement[]> }): Handle & { more(): void };
  search(el: Target, options: { items: SearchItem[]; empty?: string; onSelect?(item: SearchItem): boolean | void }): Handle & { set(items: SearchItem[]): void; find(words: string): void };
  /** Start tracking only inside onAccept. It also runs on later visits by someone who accepted. */
  privacyChoice(el: Target, options?: { id?: string; onAccept?(): void; onDecline?(): void }): Handle & { readonly value: 'yes' | 'no' | null; open(): void };
  printTicket(ticket: Target): void;
  talkVideo(el: Target, options: { id?: string; title: string; start?: number; embed?: string; stopLabel?: string; onPlay?(): void }): Handle & { play(): void; stop(): void };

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
  loader(el: Target, options?: { label?: string; short?: boolean }): Handle & { replay(): void; progress(value: number): void; done(): Promise<void> };
  pageBar(host?: Target): Handle & { start(): void; done(): void };
  skeleton(el: Target, options?: { delay?: number; min?: number; label?: string }): Handle & { done(content?: Target): Promise<HTMLElement | null> };

  /* Form fields */
  field(wrapper: Target, options?: { validate?(value: string): string | null | undefined; required?: boolean; label?: string; emptyMessage?: string }): Handle & { el: HTMLElement; input: HTMLInputElement | HTMLTextAreaElement; set(value: string): void; setError(message?: string): void; disable(off?: boolean): void; validate(): boolean; reset(): void };
  /** Pass the result to validateForm() in `fields`. */
  guestRows(el: Target, options?: { min?: number; max?: number; start?: number; title?: string; onChange?(count: number): void }): Handle & { readonly el: HTMLElement; readonly count: number; rows(): unknown[]; add(): void; reset(): void; validate(): boolean };
  review(el: Target, options: { form?: Target<HTMLFormElement>; values?: Record<string, unknown> | (() => Record<string, unknown>); items: ({ part: string } | { name: string; label: string; format?(value: any, all: Record<string, any>): string; empty?: string })[]; onEdit?(name: string): boolean | void }): Handle & { update(): void };
  /** "Saved" is shown only after the promise from save() succeeds. */
  savedLine(el: Target, options: { form: Target<HTMLFormElement>; save(data: FormData): Promise<unknown>; wait?: number; savedAt?: string | Date; idle?: string; failed?: string }): Handle & { save(): Promise<boolean>; readonly unsaved: boolean };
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
  timeWheel(el: Target, options?: ControlOptions<number | null> & { value?: number | string; step?: number; onChange?(minutes: number, label: string): void }): Control<number | null> & { get(): number; set(value: number | string): void };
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
  scramble(el: Target, options?: { ms?: number; stagger?: number }): { replay(): void };
  wordRoll(el: Target, words: string[], options?: { ms?: number; cycles?: number }): Handle & { stop(): void; replay(): void };
  odometer(el: Target, value: number, options?: { from?: number }): void;

  /* Scenes */
  litText(el: Target): (() => void) & Handle;
  lineUp(el: Target, options?: { onChange?(index: number): void }): Handle & { show(index: number, focus?: boolean): void };
  tearTicket(el: Target, options?: { button?: Target; onTear?(): void }): Handle & { tear(): void; reset(): void };
  widePicture(el: Target): (() => void) & Handle;
  board(el: Target, options?: { cols?: number; lines?: number }): Handle & { set(text: string): void };
  sessionStack(el: Target): (() => void) & Handle;
  sectionIndex(nav: Target): (() => void) & Handle;

  /* Photographs and page changes */
  speakerLight(root?: Target): Handle;
  speakerProfile(root: Target): Handle & { open(index: number): Promise<void> | undefined; close(): Promise<void> | undefined };
  gallery(el: Target): Handle & { open(index: number): Promise<void> | undefined; close(): Promise<void> | undefined };
  pageTransition(update: () => unknown, options?: { kind?: 'cover' | 'fade' }): Promise<unknown>;

  /* The ending shown after your own request succeeds. It sends nothing by itself. */
  reserve(form: Target<HTMLFormElement>, work: Promise<Ticket>, options?: Record<string, any>): Promise<Handle & { panel: HTMLElement; replay(): void; reset(): void }>;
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
