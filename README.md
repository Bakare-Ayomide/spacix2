# Sapacix


| App | Rebuilds | Base | Inputs |
|---|---|---|---|
| `poster` | Poster | `edit` | product photo, headline |
| `packshot` | Packshot | `edit` | product photo, backdrop |
| `macro-scene` | Macroshot Scene | `edit` | product photo, setting |
| `macro-product` | Macroshot Product | `edit` | product photo |
| `giant-product` | Giant Product | `edit` | product photo, time of day |
| `billboard` | Billboard Ad | `edit` | your photo, where |
| `graffiti-ad` | Graffiti Ad | `edit` | product photo |
| `fridge-ad` | Fridge Ad | `edit` | product photo |
| `ugc-shot` | Marketing (UGC) | `edit` | product photo, where |
| `headshot` | AI Headshot Generator | `edit` | your selfie, backdrop, outfit |
| `commercial-faces` | Commercial Faces | `edit` | your photo, campaign |
| `style-snap` | Style Snap | `edit` | your photo, style |
| `skin-enhancer` | Skin Enhancer | `edit` | your photo |
| `outfit-vending` | Outfit Vending Machine | `edit` | your photo |
| `glitter-sticker` | Glitter Sticker | `edit` | your photo |
| `game-styles` | Game Dump | `edit` | your photo, game style |
| `plushie` | Plushies | `edit` | your photo |
| `render-3d` | 3D Render | `edit` | your photo |
| `figure-3d` | 3D Figure | `edit` | your photo |
| `pixel-game` | Pixel Game | `edit` | your photo |
| `brick-toy` | Brick Cube | `edit` | your photo |
| `sketch-to-real` | Sketch-to-Real | `edit` | your sketch |
| `paint-app` | Paint App | `edit` | your photo |
| `mural` | Signboard | `edit` | your photo |
| `micro-beasts` | Surrounded by Animals | `edit` | your photo, animals |
| `meme` | Meme Generator | `create-image` | scene, top text, bottom text |
| `j-magazine` | J-Magazine | `edit` | your photo |
| `cafe-60s` | 60s Cafe | `edit` | your photo |
| `victory-card` | Victory Card | `edit` | your photo |
| `j-poster` | J-Poster | `edit` | your photo |
| `mascot` | Mascot | `edit` | your photo, mascot |
| `burning-sunset` | Burning Sunset | `edit` | your photo |
| `comic-book` | Comic Book | `edit` | your photo |
| `giallo` | Giallo Horror | `edit` | your photo |
| `renaissance` | Renaissance | `edit` | your photo |
| `japanese-show` | Japanese Show | `edit` | your photo |
| `breakdown` | Breakdown | `edit` | your photo |
| `edit-text` | Edit Text | `edit` | image with text, text to replace, new text |
| `image-effects` | Image Effects | `edit` | your photo, effect |
| `color-grade` | Color Grading | `edit` | your photo, look |
| `fashion-factory` | Fashion Factory | `edit` | your photo, garment photo, scene |
| `try-on` | AI Stylist | `edit` | your photo, garment photo |
| `outfit-swap` | Outfit Swap | `edit` | your photo, photo of the outfit |
| `outfit-shot` | Outfit Shot | `edit` | model photo, garment photo, pose |
| `character-swap` | Character Swap | `edit` | scene photo, photo of the new person |
| `face-swap` | Face Swap | `edit` | photo to edit, photo of the face |
| `behind-the-scenes` | Behind the Scenes | `video` | your photo |
| `asmr-product` | ASMR Add-On | `video` | product photo |
| `asmr-whisper` | ASMR Classic | `video` | your photo |
| `asmr-host` | ASMR Host | `video` | your photo |
| `chameleon` | Chameleon | `morph` | product photo, product colors |
| `magic-button` | Magic button | `video` | product photo |
| `truck-ad` | Truck Ad | `video` | product photo |
| `kick-ad` | Kick Ad | `video` | product photo |
| `volcano-ad` | Volcano Ad | `morph` | product photo |
| `roller-coaster` | Roller Coaster | `morph` | your photo |
| `storm-creature` | Storm Creature | `video` | your photo |
| `cloud-surf` | Cloud Surf | `morph` | your photo |
| `mukbang` | Mukbang | `video` | your photo |
| `melting-doodle` | Melting Doodle | `video` | your photo |
| `rap-video` | Rap God | `video` | your photo |
| `idol` | Idol | `video` | your photo |
| `expand-image` | Expand Image | `edit` | your photo, expand |
| `ai-influencer` | AI Influencer | `create-image` | character type, gender, age, origin, skin tone, build, height, proportions, hairstyle, hair color, head shape, neck, eye shape, eye color, facial features, facial hair, distinctive traits, style, accessories, scene |
| `ai-influencer-photo` | AI Influencer (your photo) | `edit` | your photo, hairstyle, hair color, build, facial hair, facial features, distinctive traits, style, accessories, scene |
| `bullet-time-scene` | Bullet Time Scene | `effects` | your photo, who or what is in the photo |
| `bullet-time-white` | Bullet Time White | `edit + effects` | your photo, who or what is in the photo |
| `bullet-time-splash` | Bullet Time Splash | `edit + effects` | your photo, who or what is in the photo |
| `angles` | Angles 2.0 | `relight + Qwen-Edit-2509-Multiple-angles` | your photo, camera move |
| `shots` | Shots | `relight + Qwen-Edit-2509-Multiple-angles` | your photo, shot |
| `zooms` | Zooms | `relight + Qwen-Edit-2509-Multiple-angles` | your photo, zoom |
| `whats-next` | What's Next? | `relight + next-scene-qwen-image-lora-2509` | your photo, continuation |


### The web app

`npm run serve` opens a studio laid out like the one it rebuilds:

- **Explore**: featured apps as video cards, the studios, and one lab example per app.
- Pointing at **Image**, **Video** or **Audio** in the top bar opens a menu with every app of that studio, grouped as
  in the studio, and a column with the open models behind them and how many apps use each.
- **Image** and **Audio**: prompt-first apps. Results fill the page and a floating bar holds the prompt, reference
  images (click **+**, drop or paste them), one chip per setting, the number of generations and **Generate**, which shows
  how long the lab example took on the GPU.
- **Video** (and the upload-first tools): controls in a left column (*Create video*, *Edit video*, *Motion control*),
  results on the right.
- Every app has **History** (what you generated with it), **Library** (the lab example, *Load this example*) and
  **How it works** (models and licenses, VRAM by phase, the download and terminal commands, and *Download the
  workflow*: drop it on ComfyUI's canvas to open the app as nodes and chain it with others).
- A select marked `multiple` takes up to a few options at once and sends them in the order picked (Cinema Studio
  Video's camera moves are numbered; AI Influencer's facial features, distinctive traits and accessories). Apps that
  list each other under `modes` show a switch at the top of the form: *Image / Video* in Cinema Studio, *New character
  / Your photo* in AI Influencer.
- **Use in…** on any image or video result (in History and in the viewer) puts the file into another app and opens
  it: the usual next steps first (Image to Video, Motion Transfer, Relight, Upscale…), then every app that takes it.
- An image input marked `paint` in `app.json` (`inpaint`) opens a brush over the photo it names: what you paint becomes
  a white-on-black mask the size of the photo (`web/js/paint.js`).
- A thumbs-down on any lab example (Explore, Library, the viewer, the effects picker) marks it *mediocre*. The marks
  live in `lab/flags.json` (key `<app>` or `<app>/<input>/<option>`), **Library → Lab examples → Mediocre** lists them,
  and `lab/publish.py` clears a mark when a new run replaces that example. It is how a reviewer tells the lab which
  results need a better model, LoRA or prompt.
- **Apps** lists every app by category; **Library** shows everything you generated; **VRAM map** draws each app's
  weights, largest phase and measured peak against 24 and 48 GB.
- **Compare** (on any result) puts it next to another file side by side, or as a wipe for two images; videos play in
  sync. Drop the result of the same prompt from Higgsfield, or anything else; dropped files never leave the browser.
- The **GPU** pill says whether the backend is warm (asking never wakes it) and wakes it on request, so a cold start
  happens while you prepare the inputs. When warm it shows the VRAM in use and which app is loaded.
- English, Spanish or Russian (the globe button); it follows the browser until you pick one.
  Russian includes app names, descriptions, form labels, options and help, plus proper count plurals.
  The language changes display text only: workflow IDs, option values, default generation prompts,
  examples, model names and license identifiers stay unchanged. Translation coverage and placeholders
  are checked by `npm test`; see [`docs/localization.md`](docs/localization.md) to maintain or add a locale.

Runs are recorded before they are submitted and kept in `out/history/<id>/` (inputs, outputs and a `meta.json` with
the values, the seed that was used, and timings), so they survive a closed tab, the backend's retention and a server
restart; runs still going when the server stops are picked up again. *Recreate* puts any result's inputs and settings
back in the form.
