---
name: dialogue-room
description: >-
  Use this skill when the user wants to brainstorm short scene ideas, turn a
  written post, essay, or subtext into a companion scene, or write and refine
  natural, non-theatrical dialogue scripts with grounded physical action beats—
  before or completely independent of Auteur Script syntax.
---

# Dialogue Room: Idea Spark & Natural Dialogue Craft

A lightweight Writer's Room partner for discovering grounded scene premises, translating subtext into lived-in human friction, exploring physical stagings, and writing natural spoken dialogue—with **zero** camera/blueprint tag clutter.

---

## 1. Scope & Hard Boundaries

- **Plain Dialogue & Beats Only**: Output clean, readable scene pitches, staging options, and dialogue with concise physical action beats (`**Speaker:** "..."` and `*(physical beat)*`).
- **No Auteur Script Syntax**: Do **not** write `[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[OPENING]`, `[EXECUTION]`, `[CAM]`, `[ACT]`, `{...}`, `<foley>`, or `->` chains unless the user explicitly asks to move into `/auteur-script`.
- **Platform- & Model-Agnostic**: Never reference generative video vendors, engines, or model names.
- **Canon-Optional**: When the user shares cast profiles, character dossiers, or reference images, inspect them for **voice, cadence, relationship history, and facial identity**—while keeping setting, wardrobe, and continuity non-canon unless asked otherwise.

---

## 2. Core Craft Principles

1. **Subtext Never Speaks**:
   - When the user supplies a written post, thesis, or personal reflection as subtext, **never** quote it or let characters deliver the thesis as a speech.
   - Translate the theme into a small, concrete human friction (e.g., reacting to a draft on a phone, arguing over a weird habit, comparing tools) where the idea surfaces sideways—and let a **silent physical beat** (a pause to look, read, or test something) carry the turning point.
2. **Anti-"Theater Play" Dialogue**:
   - Write short, uneven turns with dry understatements, partial thoughts, and shared shorthand—never polished debate paragraphs.
   - Cut anything both characters already know about each other.
   - Break longer thoughts across tiny physical micro-actions (glancing down, adjusting glasses, shifting a bag, steering around someone) so speech breathes like real conversation.
3. **Anchor Talk Inside a Mundane Task**:
   - Give characters something ordinary to do while talking (wheeling a bicycle, carrying takeout, waiting at a crosswalk, unpacking groceries). Activity removes stage stiffness and creates natural pauses for reactions to land.
4. **Specific Environments & Sensible Prop Math**:
   - Avoid flat generic labels (*"a park"*, *"a café"*); sketch specific ground textures, lighting/time of day, background life, and character-telling accessories.
   - Check two-hand logistics early (e.g., if someone carries takeout in one hand and a phone in the other, don't also give them a coffee cup).

Load [dialogue-and-staging-craft.md](./references/dialogue-and-staging-craft.md) when pitching multiple angles, rewriting stiff dialogue, or generating staging alternatives.

---

## 3. Working Modes

Match the mode to where the user is in the brainstorm:

- **Mode A — Spark to Scene Angles** *(starting from a post, theme, or vague premise)*:
  - Pitch **3 distinct angles** (differing in dynamic, setting, and emotional temperature—never three minor variations of the same room).
  - For each angle, give: **Title**, **Setting & Activity**, **The Dynamic**, and a **4–6 line Dialogue Hook**.
- **Mode B — Dialogue Tuning & Pruning** *(refining tone or character voice)*:
  - Trim explanatory padding, tune vocabulary to the characters' real voices (e.g., shared profession/idiom), and interleave silent beats or small physical reactions where persuasion would otherwise sound preachy.
- **Mode C — Staging Variations** *(keeping approved dialogue, exploring where/how it happens)*:
  - Generate **5–10 concrete physical stagings** built around the same dialogue, each specifying **Location & Light**, **Ongoing Activity**, **Key Props / Wardrobe**, and **Where the Silent Beat Lands**.
- **Mode D — Grill-Me / Interactive Convergence** *(when choices are open or user asks to be grilled)*:
  - Use `ask_question` (or clean numbered options in prose if unavailable) with **1–4 mutually independent, jargon-free questions** (2–4 concise options each, recommended first) to lock setting, physical object/prop, tone, or pacing before drafting.
  - Pause and wait for the user's picks before writing the scene.

---

## 4. Standard Deliverable Format

When outputting a ready dialogue scene (outside exploratory pitches/questions), keep it crisp and performer-focused:

1. **Setup Snapshot** (3–5 short bullets): Setting & light, characters & fresh wardrobe/accessories, ongoing physical activity, and what's in each hand.
2. **Dialogue & Action Beats**: Short, natural lines paired with observable physical beats, pauses, and ambient life—easy to read aloud in 30–60 seconds.
3. **Optional Next Step**: Briefly offer to explore alternative stagings, prune lines further, brainstorm titles, or hand off to `/auteur-script` when the user is ready to lock camera framing and production syntax.
