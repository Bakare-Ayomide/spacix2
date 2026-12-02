# SPACIX AI Creative Studio

SPACIX is a state-of-the-art web-based AI creative studio for image, video, and audio production workflows, featuring the standalone **Music Video Studio** and **Global Reusable Elements** management system.

---

## Key Features

### 1. Standalone Music Video Studio
A comprehensive 5-step production pipeline for creating professional AI music videos:
- **Step 1 — Song Selection**: Upload audio files, generate AI tracks with MiniMax Music, or select songs from Reusable Elements.
- **Step 2 — Song Trimming & Audio Sync**: Interactive waveform editor with genuinely draggable start and end handles (supporting mouse and touch interactions) to precisely trim audio segments.
- **Step 3 — Artist Selection**: Generate AI character sheets or select persistent AI artist references to maintain consistent identity across scenes.
- **Step 4 — Wardrobe & Outfits**: Assign and generate custom outfits and wardrobe references for different scenes.
- **Step 5 — Video Generation & Export**: Generate synchronized Lip-Sync performance clips and cinematic B-Roll footage, then render and export the final video project.

### 2. Global Reusable Elements & `@` Mentions
- **Categorized Asset Management**: Save and organize generated or uploaded assets into dedicated categories:
  - Songs & Audio
  - Characters & Sheets
  - Wardrobe & Outfits
  - Locations & Environments
  - Images & Clips
- **`@` Mention Prompt Integration**: Type `@` inside any prompt input field across studios to instantly open a searchable popup of saved Reusable Elements and insert them as generation references.
- **Category Upload Modal**: Directly upload assets and assign them to the correct category.

### 3. Core Studios & Navigation
- **Explore**: Featured hero videos (featuring the Music Video Studio preview loop), quick-start tools, and gallery spotlights.
- **Image, Video, & Audio Studios**: Dedicated creation and editing interfaces optimized for desktop and mobile touchscreens.
- **Library**: Complete history of generated runs and lab examples.
- **Multi-lingual Support**: Full localization in English, Spanish, and Russian.

---

## Getting Started on Your PC

### Prerequisites
- Node.js (version >= 22.6.0 recommended)
- npm

### Installation & Development
1. Install dependencies:
   ```bash
   npm install
   ```
2. Run the development server (runs locally on port 3000):
   ```bash
   npm run dev
   ```
3. Open your browser at `http://localhost:3000`.

### Building for Production
To build the optimized static production bundle in `dist/`:
```bash
npm run build
```

### Running Tests
To run the test suite:
```bash
npm test
```

---

## Architecture & Tech Stack
- **Frontend**: Vanilla JavaScript (ES modules), Tailwind CSS / custom studio styling (`app.css`), Vite.
- **Persistence**: Client-side `localStorage` state management for history, runs, and Reusable Elements.
- **Interactions**: Responsive layouts with touch-friendly draggable waveform trimming and `@` mention popups.
