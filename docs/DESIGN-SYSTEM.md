# Kano · Design foundation v0.1.1
Retains the Phase 1 Folio editorial minimalism; revises brand, editor and personal appearance.

## Brand
Kano — 可能 / Kanō (possible). Deep brand ink #263D34 on light; #DCEDE1 on dark; pencil band #79D49B in both. Original rounded-pencil K silhouette, a circular element and a rounded diagonal stroke echo the user's concept without embedding the downloaded pencil artwork. The logo is independent from personalized interface accents. Clear space at least the width of the pencil stem when using the mark outside the app. Avoid gradients, shading, decorative borders or unapproved styling. Name/mark have not received trademark clearance.

## Visual system
Use src/styles.css for semantic color tokens. Warm neutral canvas #F6F5F1 light / #121715 dark, white or charcoal writing panel, subtle borders, Inter UI typography and optional Lora writing typeface. Default UI green #276749 / #8DD7AA; presets and custom accents derive foreground and selected-surface pairs to improve contrast. Accent should communicate actions and selection, not cover every panel. Tags use a colored dot and restrained tint with readable text. Label all color inputs and never rely on color alone.

Spacing: 4px base, typical control radius 8–12px, note cards 13px, dialogs 20px. Main app logo has no unnecessary background tile. Outline icons are meaningful, 18–23px. Sidebar arrows are simple chevrons. Use dark theme-specific tokens rather than inversion.

## Writing
Same note heading, content geometry and typography for read and edit. Reader has no editable body/title; explicit checkboxes may be completed on active notes. Pencil unlocks visual editing; book restores read-only state. No raw Markdown syntax or duplicated read/edit button pair. New note immediately opens for writing.
Desktop dock appears above document only while editing; phone dock appears at bottom above footer/keyboard space. Circular mode control floats over document with bottom content room. Inputs respect reduced motion and touch targets.

Editor prototype supports paragraph, heading, bold, italic, underline, strike, quote, lists, checklist and code block. Existing markdown sample notes are converted to semantic blocks. Enter creates plain paragraph; Shift+Enter soft line break. State feedback and cursor behavior are prototype contracts; production rich editor must be tested for exact browser/IME behavior. No claim of full Markdown / Word fidelity.

## Navigation
All notes, Inbox, Today, Favorites, Spaces, Archive, Trash, Import notes, Appearance. Today has one page per local date and is optional. Main document shows title, tags, content and local save status. Contextual More contains note organization and Markdown export. No unimplemented sharing or AI controls.

## Onboarding
Four skippable steps: Possible / Kano, direct writing demo, Today interactive checklist example, personal tags/appearance and import/export. No gamification, forced note entry, or mandatory settings. Replay under Appearance. Persist completion flag. Production onboarding may be contextual and step-by-step with actual UI anchors once the app is stable.

## Motion / accessibility
140 ms feedback, 220 ms note/modal transitions, 340 ms drawer; reduced-motion system preference eliminates animation. Keyboard focus, semantic buttons and explicit status. 44px mobile toolbar/touch target objective. Theme color contrast tested at token level, not yet complete WCAG audit. Use viewport-based keyboard handling only as a progressive enhancement, verify actual iOS/Android keyboards later.
