---
name: Atelier Risograph Tabletop
colors:
  surface: '#fff8f4'
  surface-dim: '#e0d9d3'
  surface-bright: '#fff8f4'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#faf2ed'
  surface-container: '#f4ece7'
  surface-container-high: '#eee7e1'
  surface-container-highest: '#e9e1dc'
  on-surface: '#1e1b18'
  on-surface-variant: '#5a413d'
  inverse-surface: '#33302c'
  inverse-on-surface: '#f7efea'
  outline: '#8e706b'
  outline-variant: '#e2bfb9'
  surface-tint: '#b12c1d'
  primary: '#ae291b'
  on-primary: '#ffffff'
  primary-container: '#d14230'
  on-primary-container: '#fffbff'
  inverse-primary: '#ffb4a8'
  secondary: '#485f84'
  on-secondary: '#ffffff'
  secondary-container: '#bbd3fd'
  on-secondary-container: '#445a7f'
  tertiary: '#8b4c11'
  on-tertiary: '#ffffff'
  tertiary-container: '#a96428'
  on-tertiary-container: '#fffbff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdad4'
  primary-fixed-dim: '#ffb4a8'
  on-primary-fixed: '#410100'
  on-primary-fixed-variant: '#8f1007'
  secondary-fixed: '#d5e3ff'
  secondary-fixed-dim: '#b0c7f1'
  on-secondary-fixed: '#001b3c'
  on-secondary-fixed-variant: '#30476a'
  tertiary-fixed: '#ffdcc4'
  tertiary-fixed-dim: '#ffb780'
  on-tertiary-fixed: '#2f1400'
  on-tertiary-fixed-variant: '#6f3800'
  background: '#fff8f4'
  on-background: '#1e1b18'
  surface-variant: '#e9e1dc'
typography:
  display-hero:
    fontFamily: Epilogue
    fontSize: 56px
    fontWeight: '800'
    lineHeight: 64px
    letterSpacing: -0.03em
  display-hero-mobile:
    fontFamily: Epilogue
    fontSize: 38px
    fontWeight: '800'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Epilogue
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Epilogue
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Epilogue
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Epilogue
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  card-numeral-lg:
    fontFamily: Epilogue
    fontSize: 44px
    fontWeight: '900'
    lineHeight: 44px
    letterSpacing: -0.04em
  card-numeral-sm:
    fontFamily: Epilogue
    fontSize: 20px
    fontWeight: '800'
    lineHeight: 20px
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
  label-lg:
    fontFamily: Space Grotesk
    fontSize: 14px
    fontWeight: '700'
    lineHeight: 18px
    letterSpacing: 0.06em
  label-md:
    fontFamily: Space Grotesk
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.08em
  label-stamp:
    fontFamily: Space Grotesk
    fontSize: 10px
    fontWeight: '700'
    lineHeight: 12px
    letterSpacing: 0.12em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.25rem
  gutter-desktop: 2rem
  margin: 1rem
  margin-desktop: 2.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.25rem
  space-xxl: 3.5rem
---

## Brand & Style
This design system pairs the tactile materiality of bespoke mid-century board games with the vibrant idiosyncrasies of risograph printmaking. It creates the digital illusion of sitting at an artisan game designer’s sunlit workshop desk—surrounded by heavy cotton cardstock, semi-translucent soy inks, washi tape labels, brass hardware, and hand-stamped paper chits.

The aesthetic philosophy centers on **Tactile Materiality & Printed Ink Craft**:
- **Soy-Ink Misregistration & Multiply Blending:** Visual elements embrace delicate risograph plate offsets, ink stippling, and color overlays where overlapping shapes produce unexpected third tones via CSS `mix-blend-mode: multiply`.
- **Physical Weight & Dimension:** Cards, tokens, and chips do not simply hover; they cast contact shadows onto warm wood and linen surfaces, featuring physical card thickness, subtle fiber grain, and debossed letterpress impressions.
- **Mid-Century Workshop Elegance:** Functional, charming, and meticulous. It avoids corporate cleanliness in favor of hand-curated character, celebrating the warmth of analog tabletop gaming elevated through refined web engineering.

## Colors
The palette is rooted in analog printing inks poured over natural fibers. Rather than sterile digital hexes, each shade represents a distinct riso drum formulation with slight opacity nuances.

- **Primary (`#E04D3A` — Vermilion Punch):** The hero print ink. Radiant, vibrant, and warm. Used for primary interactions, key score highlights, active turn indicators, and primary card suits.
- **Secondary (`#1D3557` — Deep Cobalt / Royal Indigo):** A deep, saturated pigment grounding the palette. Used for card backs, high-contrast frame geometry, primary typography, and secondary action triggers.
- **Tertiary (`#F4A261` — Marigold Sun):** A golden midday accent used for wild cards, multiplier tokens, celebration states, and warm highlighted borders.
- **Neutral (`#1E1B18` — Linocut Charcoal):** A rich, warm off-black derived from carbon oil-based inks. Used for body text, fine linework, card pip numerals, and high-density labels.
- **Surface Canvas (`#F7F3E9` — Studio Linen):** The base desk layer; warm, cream-tinted, and non-glare, simulating heavy paper stock under soft studio lighting.
- **Cardstock Surface (`#FFFDF8` — Cotton Rag Ivory):** The card face color; pristine off-white cardstock featuring subtle edge tooth and deboss shading.
- **Auxiliary Riso Inks:**
  - *Forest Sage (`#2A9D8F`):* Card suits, utility tokens, success banners, positive bank scores.
  - *Velvet Mulberry (`#7209B7`):* Special ability suits, penalty flags, deck discard piles.

All tinted color states should leverage layered transparencies (`rgba`) over surfaces to mimic non-opaque soy ink soaking directly into raw paper grain.

## Typography
Typography bridges mid-century editorial design and technical tabletop mechanics:

- **Display & Headlines (`Epilogue`):** A high-character humanist-geometric font with structural warmth, punchy ink traps, and bold weights. Chosen for card face numerals, round banners, victory headings, and game titles.
- **Body (`Plus Jakarta Sans`):** Balanced, clean, and legible at small scales. Used for rule explanations, chat, modal lore, and player settings. Its soft curves complement the tactile, organic paper tone.
- **Labels, Indices & Mechanical Metadata (`Space Grotesk`):** A disciplined, technical grotesque font. Configured in uppercase letterspacing for washi tape indicators, score trackers, deck counters, card indices, and brass badge stamps.

## Layout & Spacing
The layout follows a central **Focal Playmat Grid** simulating a physical table felt with floating side trays:
- **Canvas Composition:** The table surface fills 100vh with safe inner margins (`margin-desktop: 2.5rem`). Layout logic relies on anchored stages: center board (tableau and active push-your-luck fanned river), bottom dock (player hand and action deck buttons), top header (score chits, player avatars, game status), and slide-out side drawers (rulebooks, discard history).
- **Responsive Adaptations:**
  - *Desktop (>1024px):* 12-column stage where the active card fan spreads horizontally with overlapping z-index margins.
  - *Tablet (768px - 1023px):* 8-column layout; card hand scales down by 15%, maintaining horizontal spread with horizontal kinetic dragging.
  - *Mobile (<768px):* Single-column central stage with stacked deck zones (`gutter: 1.25rem`). Cards scale down dynamically via aspect-ratio containers (standard 2.5:3.5 card proportion) with compact vertical overlapping hands.

## Elevation & Depth
Depth in this system is created using physical lighting angles (a simulated 45-degree desk lamp from top-left) rather than standard digital blurs.

- **Desk Level 0 (Tabletop Surface):** Flat linen grain (`#F7F3E9`) textured with faint 3% opacity micro-noise and occasional faint riso ink ring watermarks.
- **Level 1 (Tokens, Chits, Pressed Washi Tape):**
  - Crisp, flat contact shadow: `box-shadow: 0 1px 2px rgba(30, 27, 24, 0.12), 0 2px 4px rgba(30, 27, 24, 0.08)`.
  - Washi tape strips feature torn SVG edge masks and a semi-translucent backdrop (`opacity: 0.94; mix-blend-mode: multiply`).
- **Level 2 (Static Resting Cards & Deck Stacks):**
  - Thick cotton bevel effect: `box-shadow: 0 2px 0 #E3DC split highlight, 0 4px 10px rgba(30, 27, 24, 0.14), 0 12px 24px -4px rgba(30, 27, 24, 0.08)`.
  - Stacked deck illusion created by stepped multi-layered pseudo-elements simulating 50+ cards underneath.
- **Level 3 (Card Hover / Lift State):**
  - When hovered or drawn, cards translate upward `translateY(-12px) rotate(1.5deg) scale(1.03)`.
  - Shadow broadens dynamically: `box-shadow: 0 24px 38px -8px rgba(30, 27, 24, 0.22), 0 12px 18px -4px rgba(30, 27, 24, 0.12)`.
- **Level 4 (Modals, Overlays, Score Summaries):**
  - Elevated clipboard or heavy woodblock trays cast a deep perimeter shadow (`box-shadow: 0 32px 64px -12px rgba(30, 27, 24, 0.35)`), with backdrop light softened by a warm amber tint overlay (`rgba(247, 243, 233, 0.6)` with 4px backdrop blur).

## Shapes
Roundedness level `2` sets the baseline (0.5rem radius, scaling to 1rem for cards and large containers).
- **Cards:** Crisp die-cut radius of `0.75rem` (12px) matching standard physical playing cards. Inner decorative borders mirror this curve with nested 8px rounded borders and inset printed pin-stripes.
- **Score Chits & Punch-Out Tokens:** Pure geometric circles (`rounded-full`) or octagonal die-cut chips with notched corners.
- **Washi Tape & Labels:** Sharp, slightly irregular angles (0px - 2px radius) with subtle random 0.5-degree rotational skews (`transform: rotate(-0.75deg)`) to convey manual placement by human hands.
- **Action Buttons:** Sturdy `0.75rem` rounded corners with heavy bottom borders simulating molded bakelite or thick pressed chipboard.

## Components

### 1. Playing Cards (The Core Artifact)
- **Geometry & Skin:** Standard 5:7 ratio crafted in `#FFFDF8` with subtle paper tooth. Bordered with a 2px inner riso frame in `#1D3557` or `#E04D3A`.
- **Indices & Centerpiece:** Top-left and bottom-right indices display `card-numeral-sm` and a mini suit pip. Center features bold `card-numeral-lg` alongside high-contrast geometric risograph illustrations (sunbursts, mirrored diamond prisms, optical line art).
- **Physical Edge:** Inset shadow `inset 0 0 0 1px rgba(30, 27, 24, 0.08)` creates the micro-bevel of die-cut cotton paper.

### 2. Action Buttons (Desk Buttons)
- **Primary ("Hit / Flip", "Bank Points"):** High-pigment fill (`#E04D3A` or `#2A9D8F`) with heavy contrast typography (`#FFFDF8`, `label-lg`). Border is a tactile 3D base: `border-bottom: 4px solid rgba(30, 27, 24, 0.3)`.
- **Interaction:** On click/active, the button physically depresses (`transform: translateY(3px); border-bottom-width: 1px`), replicating an arcade or desk push-button.

### 3. Washi Tape & Badges
- **Form:** Rectangular banner with semi-translucent matte fills (`#F4A261` or `#2A9D8F` at 90% opacity).
- **Accents:** Jagged CSS clip-path on horizontal ends simulating torn paper. Typographic labels rendered in `label-stamp` with ink-bleed letterforms.

### 4. Score Tokens & Multiplier Chits
- **Structure:** Double-ringed circular disks. Background uses cream with stamped Vermilion or Indigo numerals. 
- **Deboss Effect:** `text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8), 0 -1px 0 rgba(0, 0, 0, 0.15)` creates a letterpress indentation.

### 5. Checkboxes, Radios & Switches
- **Checkboxes:** Stylized as woodblock stamped checkboxes. Checked state reveals an expressive hand-drawn cross or check in `#E04D3A` that slightly exceeds the box boundary.
- **Radios:** Concentric stamped riso rings. Active state fills with a solid dot of `#1D3557`.

### 6. Scoreboards & Drawers
- **Style:** Styled as craft clipboard slates or ledger cards with stitched borders, faint rule lines in `#E3DC split grid`, and brass grommets at top corners.