# Axon Church - Astro Project Context

## Project Overview
This is a rebuild of the Axon Church website from a Figma design into a production-ready Astro application. The site uses Astro for hybrid rendering (SSG/SSR), Tailwind CSS for styling, and React for interactive islands.

## Design System

### Typography
- **Font Family:** Inter (sans-serif)
- **Weights:** 400 (Regular), 500 (Medium), 600 (SemiBold), 700 (Bold)

### Color Palette (Tailwind Config)
- `bg-axon-dark`: #0F172A (Primary dark background)
- `bg-axon-darker`: #0A0E17 (Secondary dark background)
- `bg-axon-surface`: #1A2332 (Dark surface/card)
- `bg-axon-light`: #FFFFFF (Primary light background)
- `bg-axon-gray`: #F8FAFC (Secondary light background)
- `text-axon-primary`: #0F172B (Dark text on light bg)
- `text-axon-inverse`: #FFFFFF (Light text on dark bg)
- `text-axon-muted`: #45556C (Muted text on light bg)
- `text-axon-muted-inverse`: #D1DAE6 (Muted text on dark bg)
- `text-axon-accent-green`: #A5F3C7 (Mint green accent)
- `text-axon-accent-orange`: #FFD4A8 (Peach/orange accent)
- `text-axon-accent-blue`: #155DFC (Blue accent)

## Component Architecture
- Use semantic HTML5 tags (`<section>`, `<article>`, `<header>`, `<footer>`)
- All sections should be responsive (mobile-first)
- Use Tailwind container classes: `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`
- Images should use Astro's `<Image>` component from `astro:assets` where possible, or standard `<img>` tags pointing to `/images/`

## Section Guidelines
When generating a section component:
1. Create it in `src/components/sections/`
2. Name it descriptively (e.g., `HeroSection.astro`, `AboutSection.astro`)
3. Accept props if the content should be dynamic, but default to the hardcoded Figma content for now
4. Ensure pixel-perfect spacing using Tailwind padding/margin classes that match the Figma layout (e.g., `py-24` for ~96px padding)

## Image Assets
All images are available in `public/images/`:
- `church-building-exterior.png`
- `pastor-elias-thorne.png`
- `sarah-voss-thorne.png`
- `serve-buckeye-day.png`
- `logo-light.png`
- `logo-dark.png`
