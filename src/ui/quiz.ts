import type { Question } from "../quiz/questions.ts";
import { loopSvg } from "./pencil.ts";

interface Hooks {
  onQuestion: () => void;
  onAnswer: (id: string) => void;
}

export class Quiz {
  private index = 0;
  private score = 0;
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

  private render(moveFocus: boolean): void {
    const q = this.question;
    const wrap = document.createElement("div");
    wrap.className = "quiz";
    wrap.innerHTML = `
      <p class="progress">Question ${this.index + 1} of ${this.questions.length}</p>
      <h2 tabindex="-1"></h2>
      <form novalidate>
        <fieldset class="options">
          <legend class="visually-hidden"></legend>
        </fieldset>
        <ol class="hints" aria-live="polite"></ol>
        <p class="error" role="alert" hidden>Pick an answer first.</p>
        <div class="actions">
          <button type="submit" class="solid">Check</button>
          <button type="button" class="plain" data-hint>Hint</button>
        </div>
      </form>
      <div class="feedback" aria-live="polite"></div>`;
    const title = wrap.querySelector("h2")!;
    title.textContent = q.text;
    title.classList.toggle("long", q.text.length > 90);
    wrap.querySelector("legend")!.textContent = q.text;
    const fieldset = wrap.querySelector("fieldset")!;
    q.options.forEach((option, i) => {
      const label = document.createElement("label");
      label.className = "option";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `answer-${q.id}`;
      input.value = option.id;
      const text = document.createElement("span");
      text.textContent = option.label;
      text.insertAdjacentHTML("beforeend", loopSvg(200, 40, i + this.index * 2, "loop"));
      label.append(input, text);
      fieldset.append(label);
    });
    const hintButton = wrap.querySelector<HTMLButtonElement>("[data-hint]")!;
    hintButton.addEventListener("click", () => this.showHint(wrap, hintButton));
    wrap.querySelector("form")!.addEventListener("submit", (event) => {
      event.preventDefault();
      this.check(wrap);
    });
    this.hintsShown = 0;
    this.answered = false;
    this.root.replaceChildren(wrap);
    if (moveFocus) title.focus();
  }

  private showHint(wrap: HTMLElement, button: HTMLButtonElement): void {
    const item = document.createElement("li");
    item.textContent = this.question.hints[this.hintsShown];
    wrap.querySelector(".hints")!.append(item);
    this.hintsShown++;
    if (this.hintsShown === 1) {
      button.textContent = "Another hint";
    } else {
      button.hidden = true;
      wrap.querySelector<HTMLButtonElement>("button[type=submit]")!.focus();
    }
  }

  private check(wrap: HTMLElement): void {
    if (this.answered) return;
    const chosen = wrap.querySelector<HTMLInputElement>("input[type=radio]:checked");
    const error = wrap.querySelector<HTMLElement>(".error")!;
    error.hidden = Boolean(chosen);
    if (!chosen) return;
    this.answered = true;
    const q = this.question;
    const right = chosen.value === q.answer;
    if (right) this.score++;

    for (const input of wrap.querySelectorAll<HTMLInputElement>("input[type=radio]")) {
      input.disabled = true;
      const label = input.closest("label")!;
      if (input.value === q.answer) label.classList.add("right");
      else if (input === chosen) label.classList.add("wrong");
      else label.hidden = true;
    }
    wrap.querySelector(".actions")!.remove();
    wrap.querySelector(".hints")!.remove();

    const result = document.createElement("p");
    result.className = "result";
    result.textContent = right ? "Right." : `No. ${q.options.find((o) => o.id === q.answer)!.label}.`;
    const explanation = document.createElement("p");
    explanation.textContent = q.explanation;
    const next = document.createElement("button");
    next.type = "button";
    next.className = "solid";
    const last = this.index === this.questions.length - 1;
    next.textContent = last ? "See my score" : "Next question";
    next.addEventListener("click", () => (last ? this.finish() : this.next()));
    wrap.querySelector(".feedback")!.append(result, explanation);
    wrap.append(next);
    this.hooks.onAnswer(q.id);
    next.focus({ preventScroll: true });
  }

  private next(): void {
    this.index++;
    this.render(true);
    this.hooks.onQuestion();
  }

  private finish(): void {
    const wrap = document.createElement("div");
    wrap.className = "quiz end";
    const total = this.questions.length;
    wrap.innerHTML = `
      <p class="score" tabindex="-1">${this.score} out of ${total}</p>
      <p>All of it came from times and positions, which a lot of apps collect.</p>
      <button type="button" class="solid">Start again</button>`;
    wrap.querySelector("button")!.addEventListener("click", () => {
      this.index = 0;
      this.score = 0;
      this.render(true);
      this.hooks.onQuestion();
    });
    this.root.replaceChildren(wrap);
    wrap.querySelector<HTMLElement>(".score")!.focus();
  }
}
