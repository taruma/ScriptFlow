---
description: Enforce CSS stacking-context isolation so local HUDs and canvases never bleed over global or sibling dropdowns
---

# UI Stacking-Context Isolation Rule

When adding or modifying ScriptFlow views, HUD toolbars, canvases, or dropdown menus:

1. **Respect the Global Layer Hierarchy**:
   - **Modals / Lightboxes**: `z-[100]+` (`UI_TOKENS.modal.overlay`)
   - **Global Top Bar (`TopSlateBar`) & Global Menus**: `z-40` (`UI_TOKENS.layout.appHeader`)
   - **Workspace Mode Roots (`Live`, `Graph`, `Timeline`, `Source`)**: **`relative z-0`**
   - **Inside a Mode Root**: `Local HUD / Toolbar Popovers (relative z-30)` > `Local Canvas / Scroll Panes (relative z-0)`

2. **Isolate Every Top-Level Workspace View**:
   - The root container of every workspace view (`LiveDocument`, `AuteurGraphView`, `AuteurTimelineView`, `SourceEditor`) MUST establish its own stacking context (`relative z-0` or `isolate`) so no internal element (`z-20`, `z-30`, `z-50`) can ever paint above `TopSlateBar` dropdowns (`File`, `Settings`, `Copy`).

3. **Isolate Layered Sibling Canvases**:
   - Whenever a view stacks a local toolbar/HUD (with popovers/menus) above a sibling canvas or scroll region that uses internal `z-*` layers (sticky rails, playheads, SVG overlays), the sibling canvas root MUST declare `relative z-0` (or `isolate`).

4. **No Z-Index Whack-a-Mole**:
   - Never "fix" a dropdown bleed merely by bumping a popover to `z-50` or lowering a HUD bar without checking the sibling canvas's internal `z-*` children. Always isolate the container stacking context first.
