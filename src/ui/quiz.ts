import type { Question } from "../quiz/questions.ts";

interface Hooks {
  onQuestion: (id: string) => void;
  onAnswer: (id: string) => void;
}

const TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>';
const CROSS = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 5.5 9 9M14.5 5.5l-9 9" /></svg>';

export class Quiz {
  private index = 0;
  private results: boolean[] = [];
  private hintsShown = 0;
  private answered = false;
  private readonly root: HTMLElement;
  private readonly questions: Question[];
  private readonly hooks: Hooks;

  constructor(root: HTMLElement, questions: Question[], hooks: Hooks) {
    this.root = root;
    this.questions = questions;
    this.hooks = hooks;
    this.render(false);
  }

  private get question(): Question {
    return this.questions[this.index];
  }

  // On a small screen this also brings the title just under the map.
  private goTo(title: HTMLElement): void {
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: "start" });
  }

  private render(moveFocus: boolean): void {
    const q = this.question;
    const form = document.createElement("form");
    form.noValidate = true;
    form.innerHTML = `
      <p class="progress">Question ${this.index + 1} of ${this.questions.length}</p>
      <h2 id="question" tabindex="-1"></h2>
      <div class="options" role="radiogroup" aria-labelledby="question"></div>
      <div class="hints" aria-live="polite"></div>
      <p class="error" role="alert"></p>
      <div class="actions">
        <button type="submit" class="button primary">Check answer</button>
        <button type="button" class="button" data-hint>Hint</button>
      </div>
      <div class="feedback" aria-live="polite"></div>`;
    const title = form.querySelector("h2")!;
    title.textContent = q.text;
    title.classList.toggle("long", q.text.length > 60);
    const options = form.querySelector(".options")!;
    for (const option of q.options) {
      const label = document.createElement("label");
      label.className = "option";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `answer-${q.id}`;
      input.value = option.id;
      input.addEventListener("change", () => (form.querySelector(".error")!.textContent = ""));
      const text = document.createElement("span");
      text.textContent = option.label;
      label.append(input, text);
      options.append(label);
    }
    const hintButton = form.querySelector<HTMLButtonElement>("[data-hint]")!;
    hintButton.addEventListener("click", () => this.showHint(form, hintButton));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.check(form);
    });
    this.hintsShown = 0;
    this.answered = false;
    this.root.replaceChildren(form);
    this.root.scrollTop = 0;
    if (moveFocus) this.goTo(title);
  }

  private showHint(form: HTMLElement, button: HTMLButtonElement): void {
    const hint = document.createElement("p");
    hint.textContent = this.question.hints[this.hintsShown];
    form.querySelector(".hints")!.append(hint);
    this.hintsShown++;
    if (this.hintsShown === 1) {
      button.textContent = "Second hint";
    } else {
      button.hidden = true;
      form.querySelector<HTMLButtonElement>("button[type=submit]")!.focus();
    }
  }

  private check(form: HTMLElement): void {
    if (this.answered) return;
    const chosen = form.querySelector<HTMLInputElement>("input[type=radio]:checked");
    if (!chosen) {
      form.querySelector(".error")!.textContent = "Choose an answer first.";
      return;
    }
    this.answered = true;
    const q = this.question;
    const right = chosen.value === q.answer;
    this.results[this.index] = right;

    for (const input of form.querySelectorAll<HTMLInputElement>("input[type=radio]")) {
      input.disabled = true;
      const label = input.closest("label")!;
      const isAnswer = input.value === q.answer;
      if (!isAnswer && input !== chosen) {
        label.classList.add("unused");
        continue;
      }
      label.classList.add(isAnswer ? "right" : "wrong");
      const verdict = document.createElement("span");
      verdict.className = "verdict";
      verdict.innerHTML = `${isAnswer ? TICK : CROSS}${isAnswer ? "Correct" : "Your answer"}`;
      label.append(verdict);
    }
    form.querySelector(".actions")!.remove();
    form.querySelector(".hints")!.remove();
    form.querySelector(".error")!.remove();

    const result = document.createElement("p");
    result.className = "result";
    result.textContent = right
      ? "That's right."
      : `The answer is ${q.options.find((o) => o.id === q.answer)!.label}.`;
    const explanation = document.createElement("p");
    explanation.textContent = q.explanation;
    const next = document.createElement("button");
    next.type = "button";
    next.className = "button primary";
    const last = this.index === this.questions.length - 1;
    next.textContent = last ? "See results" : "Next question";
    next.addEventListener("click", () => (last ? this.finish() : this.next()));
    form.querySelector(".feedback")!.append(result, explanation);
    form.append(next);
    this.hooks.onAnswer(q.id);
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: "nearest" });
  }

  private next(): void {
    this.index++;
    this.render(true);
    this.hooks.onQuestion(this.question.id);
  }

  private finish(): void {
    const total = this.questions.length;
    const score = this.results.filter(Boolean).length;
    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <p class="progress">Results</p>
      <h2 tabindex="-1">${score} out of ${total}</h2>
      <p>Every answer came from times and positions, which many phone apps collect.</p>
      <ol class="results"></ol>
      <button type="button" class="button primary">Start again</button>`;
    const list = wrap.querySelector(".results")!;
    this.questions.forEach((q, i) => {
      const item = document.createElement("li");
      item.className = this.results[i] ? "right" : "wrong";
      const answer = q.options.find((o) => o.id === q.answer)!.label;
      item.innerHTML = `${this.results[i] ? TICK : CROSS}<div><span class="visually-hidden">${this.results[i] ? "Correct" : "Missed"}: </span></div>`;
      const text = item.querySelector("div")!;
      text.append(q.short);
      const strong = document.createElement("strong");
      strong.textContent = answer;
      text.append(strong);
      list.append(item);
    });
    wrap.querySelector("button")!.addEventListener("click", () => {
      this.index = 0;
      this.results = [];
      this.render(true);
      this.hooks.onQuestion(this.question.id);
    });
    this.root.replaceChildren(wrap);
    this.root.scrollTop = 0;
    this.goTo(wrap.querySelector("h2")!);
  }
}
