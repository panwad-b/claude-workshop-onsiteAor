# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

This repository is a single static HTML file, [index.html](index.html): a barbershop appointment booking UI (Thai language) built as a single-page app with no build tooling, no package manager, and no backend. All data is mocked client-side.

- Styling: Tailwind CSS loaded via the CDN `<script>` tag (`tailwind.config` is set inline in a `<script>` block for the `brand`/`mint` color palette and `Kanit` font).
- No JS framework — plain DOM manipulation via template-string rendering (`innerHTML`) and manual event binding.
- No dependencies to install, no build step, no test runner, and no linter configured.

## Running / testing changes

There is no dev server or build step. To verify changes, open `index.html` directly in a browser (double-click, or `start index.html` on Windows). Since there is no backend, all "booking" actions are mocked (`console.log` on confirm) — check the browser devtools console when verifying the confirm flow.

## Architecture

The whole app lives in one `<script>` block at the bottom of [index.html](index.html), structured as a small hand-rolled SPA:

- **Mock data** (top of the script): `SERVICES`, `BARBERS`, and date/time-slot generators (`buildDates`, `buildTimeSlots`). `buildTimeSlots` seeds a deterministic pseudo-random generator from the date string so the same date always produces the same "unavailable" slots on reload.
- **`state`**: a single mutable object holding the entire booking flow (`step`, `serviceId`, `barberId`, `dateKey`, `time`, `name`, `phone`, `note`, `bookingCode`). There is no reactivity system — any state mutation must be followed by an explicit call to `render()`.
- **`render()`**: the single entry point that redraws the stepper and swaps in the HTML for the current `state.step` (1–4, plus a `5` success view) by setting `innerHTML` on `#app-card`, then calls `bindEvents()` to (re)attach click/input listeners, since replacing `innerHTML` destroys previous listeners.
- **Per-step render functions** (`renderStep1`...`renderStep4`, `renderSuccess`) each return an HTML string built from `state` and the mock data — this is the pattern to follow when changing a step's markup.
- **`bindEvents()`**: attaches listeners scoped to the current step's DOM; navigation between steps goes through `goStep(n)` (sets `state.step` and re-renders) rather than direct `state.step` assignment, so scroll-to-top happens consistently.

When modifying a step, keep the render-function-returns-HTML-string / bindEvents-attaches-listeners split intact — it's what makes `innerHTML` replacement safe on every re-render.
