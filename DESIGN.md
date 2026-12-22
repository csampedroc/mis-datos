---
name: ¿Y mis datos?
description: Ink, sun yellow and a coral marker on the home page; paper inside. A confused person asks the brand's question next to the real spam she gets and the real letter she sends.
colors:
  ink: '#141413'
  muted: '#4a4740'
  paper: '#f6f1e7'
  line: '#d9cfbd'
  surface: '#ffffff'
  blue: '#1d4ed8'
  blue-soft: '#dbe4ff'
  coral: '#c2410c'
  coral-bright: '#f26b3a'
  sun: '#ffd84d'
  rule: '#b9b5ab'
typography:
  display:
    fontFamily: 'Bricolage Grotesque, sans-serif'
    fontSize: 'clamp(2.4rem, 6.2vw, 4.25rem)'
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: '-0.035em'
  heading:
    fontFamily: 'Bricolage Grotesque, sans-serif'
    fontSize: 'clamp(1.75rem, 3.4vw, 2.25rem)'
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: '-0.025em'
  body:
    fontFamily: 'Atkinson Hyperlegible, sans-serif'
    fontSize: '1.1875rem'
    fontWeight: 400
    lineHeight: 1.55
  lead:
    fontFamily: 'Atkinson Hyperlegible, sans-serif'
    fontSize: '1.375rem'
    fontWeight: 400
    lineHeight: 1.5
  hand:
    fontFamily: 'Caveat, cursive'
    fontSize: '1.5rem'
    fontWeight: 600
    lineHeight: 1
  letter:
    fontFamily: 'Georgia, serif'
    fontWeight: 400
rounded:
  sm: '4px'
  md: '14px'
  lg: '22px'
spacing:
  sm: '12px'
  md: '20px'
  lg: '40px'
components:
  button-primary:
    backgroundColor: '{colors.coral}'
    textColor: '#ffffff'
    rounded: '{rounded.md}'
    padding: '16px 24px'
  situation-row:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    padding: '20px 0'
  top-bar:
    backgroundColor: 'rgba(246,241,231,0.78)'
    textColor: '{colors.ink}'
---

# Design System: ¿Y mis datos?

## Overview

Paper and ink with a coral marker. The page feels like a friend's annotated notebook, not a SaaS landing: a hand-drawn person (Open Peeps, CC0) asks "¿Y mis datos?", surrounded by the spam she really gets and holding the letter she will send.

The home page (`landing` in `Base.astro`) has its own look: three colors only (`sun`, `ink`, `coral`) on white, in full-width bands. The other pages keep the paper.

The rule that keeps it out of AI slop: **concrete beats generic**. Real-looking messages with masked numbers and times, a letter with readable text, people's own words in the situations, a privacy line with a voice. No placeholder bars, no icon-in-a-box cards, no decorative blobs.

## Colors

### Primary

`coral` is the one primary action per screen and the marker (underlines, handwritten notes, the "Lista para enviar" stamp). `sun` fills the first and last bands of the home page. `blue` is for links on the inner pages; on the home page links are `ink`, underlined.

### Neutral

`ink` on `paper` for text; `surface` white only for things that are objects on the paper (messages, the letter, forms). `muted` for secondary text, never lighter. `line` for dividers, `rule` for dividers on the white home page.

### Named Rules

- **Coral means act:** the primary button, the marker strokes and the stamp. It also marks where you are and what is missing: the keyboard focus ring, the brand's question mark, the current page in the menu and the letter's "Faltan N espacios" counter. On `/derechos`, a page with no primary button, it colors the rights icons. On the home page it adds small accents to the situation drawings and circles the deadline. Nothing else is coral.
- **Sun means attention:** on the home page, its two bands and, in its lighter tint, what the person writes or fills in. Elsewhere, text selection, hover highlights and the illustration's alert, nothing decorative.

## Typography

Bricolage Grotesque for display and headings, Atkinson Hyperlegible for everything people read, Caveat only for at most two handwritten notes per page, Georgia only inside letters. All self-hosted.

### Hierarchy

Display for the one headline, heading for section titles, lead for the subtitle, body for everything else. Body never below 18px.

## Layout

Single column on mobile; on desktop the hero puts the headline above a full-width scene. Content width 68rem; text measure under 70ch. Situations are a ruled list of quotes, four on the home page plus a link to more. On phones the home page keeps only what helps to act: the sample answer, the pictures of each step and the privacy comparison show from 48rem up.

## Elevation & Depth

Flat paper. Objects on it (messages, the letter, the button) cast a short, soft offset shadow; on the home page they are flat with an ink outline. The sticky top bar is the only glass, translucent paper with blur, and solid `sun` on the home page. No blobs, no halos.

## Shapes

Small radii on paper objects (4px letter and message corners), 14px on the button, 22px on the speech bubble. The illustration and paper objects use a 2–3px ink outline.

## Components

### Buttons

One coral button per screen with a pressed-edge shadow; secondary actions are outlined ink buttons. A link goes somewhere (another page, a site, the mail app); anything that acts on the page, such as copying, sharing or clearing, is a button. The rare exception is a text button inside the letter's own sentence ("¿Usas pasaporte?", "Cambiar lo que pides"): it is a real button that keeps the look of the line it edits.

### Situations

A hand-inked drawing of the situation (thick, slightly uneven strokes like the peep, `ink`, `sun` and `coral`, never in a box), the person's words, then the action underlined in bold. The whole row is the link; hover highlights the quote with a `sun` marker.

### Case box

The assistant's place on the home page, right after the situations: a field to tell the case and a sample answer beside it. It says it is artificial intelligence and shows what it is good for, the law behind the answer; no robots, sparkles or floating chat. «Continuar» sends nothing: the text waits in `/cuentame`, where the person sees exactly what will be sent.

### Illustration scene

The peep (Medium Bangs, monochrome, four faces) at the center, the "¿Y mis datos?" bubble, spam messages on the left, the letter tilted on the right with its square coral stamp. It plays once: messages arrive, she asks, the letter comes up, the stamp lands and the messages are struck out. Two Caveat notes ("nunca les di mi número…", "mejor así ✓") on desktop only. Letters show a fictional company and placeholder name; never real companies, never article numbers that are not in the corpus.

## UX Laws Applied

From lawsofux.com/es, the reference for every decision here:

- Hick and choice overload: one primary action per screen, four situations on the home page.
- Von Restorff: coral is only the action, so the button stands out.
- Serial position: the strongest situations go first and last in the list.
- Jakob: familiar patterns (top bar, chat bubbles, a letter) over novel ones.
- Aesthetic-usability: the scene buys patience; it never costs legibility.
- Peak-end: the letter is the high point, already visible in the hero, and the flow ends with the clear next step (the deadline).
- Doherty: feedback under 400 ms; slow work (the assistant) shows progress at once.

## Do's and Don'ts

- Do show the problem in concrete detail, then the action, then the law.
- Do put the legal disclaimer at the end of the page.
- Don't use placeholder lines, icon-in-a-box cards, gradient blobs or glass beyond the top bar.
- Don't use more than two handwritten notes per page.
- Don't add more than one animated moment per page.
- Don't use emoji as icons; draw SVG with one stroke weight. Emoji inside a quoted message is content, not an icon.
