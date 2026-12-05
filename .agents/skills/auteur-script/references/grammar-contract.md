# Grammar Contract & Patch/IR Reference (`v0.4.0`)

Exact syntax, formatting, tagless export, and programmatic patch contracts for Auteur Script.

---

## 1. Two-Phase Document Partition

An Auteur Script is plain text partitioned into **Macro-Blocks** separated by a single blank line (`\n\n`):
- **Header Regex**: `/^\[([A-Z0-9 _-]+)\]$/` on its own line.
- **Phase 1 — Staging (`MB0`, `MB1`, ...)**:
  - Canonical headers: `[INTENT]`, `[LOGIC]`, `[AESTHETIC]`, `[OPENING]`, `[CONTINUITY PROTOCOL]`, `[CHARACTERS]`, `[REFERENCES]`, `[STAGE]`.
  - `[AESTHETIC]` parses `Key: Value` rows (`/^\s*([A-Za-z0-9_/-][A-Za-z0-9 _/-]*):(?:\s*(.*))?$/`). Shorthand token mappings inside rows follow `Description -> TOKEN` (`/^(.*?)\s*(?:->|→)\s*([A-Za-z0-9_-]+)\s*$/`) separated by `;`.
- **Phase 2 — Execution (`S1`, `S2`, ...)**:
  - Opened by `[EXECUTION]` (canonical). Once Phase 2 begins, subsequent `[TAG]` tokens are inline Sub-State tags, never new Macro-Blocks.
  - Every non-empty line in `[EXECUTION]` is one **Macro-State** (`S1`, `S2`, ...).
  - Segments separated by `->` (or `→`) are **Sub-States** (`S1.1`, `S1.2`, ...).

---

## 2. Canonical Inline Sub-State Precedence

Inside `[EXECUTION]`, each `->`-separated Sub-State classifies in strict precedence order:

1. **Bracketed `[TAG]`** (`/^\[([A-Z0-9 _-]+)\](?:\s+(.*))?$/`):
   - **Camera**: `[CAM]` (unnumbered montage) or slotted `[CAM 01]` / `[CAM 02A]` / `[CAM POV]` / `[CAM POV A]` (`/^CAM\s+([A-Z0-9][A-Z0-9 _-]*)$/`). Bare `[CAM 01]` / `[CAM POV]` holds/recalls without re-declaring scale.
   - **Performance**: `[ACT] ...`
   - **Spatial Fence**: `[BLOCK] ...`
   - **Dynamic Light**: `[LIGHT] ...`
   - **Boundary Clamps**: `[STATE IN] ...`, `[STATE OUT] ...`
   - **Tier-2 / Custom Extensions**: `[ENV]`, `[VFX]`, `[TRANS]`, `[EDIT]`, `[PROP]`, `[FOCUS]`, `[SPEED]`, `[CROWD]`, or user-confirmed uppercase `[TAG]`.
2. **Diegetic Foley**: `<short physical sound>` (`/^<([^<>]+)>$/`).
3. **On-Screen Text**: `【Exact text】` (`/^【([^】]+)】$/`).
4. **Opt-In Score**: `(instrumental description)` (`/^\(([^()]+)\)$/` spanning the whole Sub-State).
5. **Spoken Dialogue**:
   `Speaker says|sings|raps [in Language] [(modifiers)] {line}`
   Regex: `/^(?<speaker>[A-Za-z0-9 _-]+?)\s+(?<verb>says|sings|raps)(?:\s+in\s+(?<lang>[A-Za-z-]+))?(?:[\s,]+(?<mods>[^{]+?))?\s*\{(?<line>[^}]+)\}$/`
   - Never use quotation marks or legacy `[DIAL]`/`[AUDIO]` tags.
6. **Timestamp Cues (Opt-In)**: `[00:00 - 00:04]`, `[00:00.0 - 00:04.5]`, `[0.0s:4.0s]`, `[0s - 4s]`, `[START AT 00:06]`, `[AT 00:06]`, `[00:06]`. Accepted as a leading Macro-State prefix without `->` (`[00:00.0 - 00:02.0] [CAM 01] -> ...`), `->`-chained Sub-State, or mid-line Sub-State prefix.
7. **Plain Fallback**: Any unstructured segment (preserved losslessly).

---

## 3. Formatting & Tagless Export

- **Canonical Formatting (`auteur-cli.mjs format`)**:
  - `\n` line endings, strip trailing spaces/tabs per line, remove empty lines inside blocks, separate every Macro-Block by `\n\n`, zero leading/trailing blank lines.
- **Tagless Export (`auteur-cli.mjs tagless`)**:
  - Keeps Phase 1 Staging blocks and `[EXECUTION]` timestamps intact while stripping leading `[TAG] ` prefixes from each `->` segment, preserving prefix vs. `->`-chained timestamp spacing, and dropping empty segments (like bare `[CAM 01] ->` holds so lines don't start with a dangling `->`).

---

## 4. Transactional Patch Ops (`auteur-cli.mjs patch`)

When editing an existing script via `scripts/auteur-cli.mjs patch <script> <patch.json> --write`, supply JSON using text-first ops (canonical `v0.4.0` text without `# MB#` / `S#:` prefixes):

```json
{
  "expectedSnapshotHash": "<from inspect>",
  "ops": [
    { "op": "set_block", "targetId": "MB0", "body": "..." },
    { "op": "insert_block", "header": "REFERENCES", "body": "...", "afterTargetId": "MB0" },
    { "op": "delete_block", "targetId": "MB2" },
    { "op": "replace_state", "targetId": "S2", "line": "[CAM 01] -> [ACT] ..." },
    { "op": "insert_states", "afterTargetId": "S2", "lines": ["[CAM 02] CU -> [ACT] ..."] },
    { "op": "delete_state", "targetId": "S4" },
    { "op": "reorder_state", "targetId": "S3", "beforeTargetId": "S2" },
    { "op": "replace_text", "find": "Mara", "replace": "Elena", "wholeWord": true }
  ]
}
```

- `expectedSnapshotHash` guards against stale edits.
- New lint errors abort the transaction automatically (unless `--allow-lint-errors` is passed).
