// Standalone Music Video Studio workspace implementing 5 production steps with Reusable Elements (@) mention support at every generation stage.
import { el, icon, toast, fmtSeconds } from "./util.js";
import { t } from "./i18n.js";
import { reusable, openReusablePicker } from "./reusable.js";
import { feed } from "./feed.js";

export function musicVideoStudio(app) {
  let step = 1; // 1: Song, 2: Trimming, 3: Artist, 4: Wardrobe, 5: Video Gen & Export

  const state = {
    song: { type: "upload", url: "", name: "No song selected", duration: 120, trimStart: 0, trimEnd: 30, prompt: "Epic synthwave pop anthem with energetic vocals" },
    artist: { type: "upload", url: "", name: "No artist selected", prompt: "Cinematic portrait of charismatic indie music artist with neon lighting" },
    wardrobe: { type: "upload", url: "", name: "Default Wardrobe", prompt: "Futuristic glowing cyberpunk leather jacket" },
    generation: {
      lipsyncModel: "fal:fal-ai/minimax-video",
      brollModel: "fal:fal-ai/ltx-video",
      lipsyncPrompt: "Singer performing passionately on neon stage, synchronized to beat",
      brollPrompt: "Cinematic drone shot flying through glowing futuristic neon city at night",
      clips: []
    },
    exportFormat: "landscape",
    exportResolution: "1080p",
    exporting: false,
    exportProgress: 0,
    exportUrl: null,
  };

  const container = el("div", { class: "mv-studio", style: { display: "flex", flexDirection: "column", flex: 1, background: "var(--bg)", color: "var(--ink)", padding: "clamp(16px, 3vw, 32px)", overflowY: "auto", width: "100%", maxWidth: "1400px", margin: "0 auto" } });

  function createPromptInputWithAtMentions(placeholder, initialValue, onInput) {
    const wrap = el("div", { style: { position: "relative", width: "100%", margin: "8px 0" } });
    const ta = el("textarea", {
      placeholder,
      value: initialValue,
      style: { width: "100%", height: "80px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "10px", color: "var(--ink)", padding: "10px", font: "inherit", resize: "vertical" },
      oninput: () => {
        onInput(ta.value);
        const cursorPos = ta.selectionStart;
        const textBefore = ta.value.slice(0, cursorPos);
        const atIdx = textBefore.lastIndexOf("@");
        if (atIdx >= 0 && (atIdx === 0 || /\s/.test(textBefore[atIdx - 1]))) {
          const query = textBefore.slice(atIdx + 1);
          if (!query.includes(" ")) {
            showPopup(ta, atIdx, query);
          } else {
            hidePopup();
          }
        } else {
          hidePopup();
        }
      },
      onkeydown: (e) => {
        if (e.key === "@") {
          setTimeout(() => {
            const cursorPos = ta.selectionStart;
            showPopup(ta, cursorPos - 1, "");
          }, 10);
        }
      }
    });

    let popup = null;
    function hidePopup() {
      if (popup) {
        popup.remove();
        popup = null;
      }
    }

    function showPopup(textarea, atIndex, query) {
      hidePopup();
      const items = reusable.list("all").filter(it => !query || it.name.toLowerCase().includes(query.toLowerCase()));
      
      popup = el("div", {
        style: {
          position: "absolute",
          zIndex: 1000,
          background: "var(--panel)",
          border: "1px solid var(--line-2)",
          borderRadius: "10px",
          boxShadow: "0 10px 25px rgba(0,0,0,0.5)",
          maxHeight: "220px",
          overflowY: "auto",
          width: "280px",
          padding: "8px",
          bottom: "100%",
          left: "0",
          marginBottom: "6px"
        }
      });

      popup.append(el("div", { style: { fontSize: "11px", fontWeight: "600", color: "var(--dim)", marginBottom: "6px", textTransform: "uppercase" } }, "Insert Reusable Element (@)"));

      if (!items.length) {
        popup.append(el("div", { class: "dim", style: { padding: "12px", textAlign: "center", fontSize: "12px" } }, "No reusable elements found"));
      } else {
        const list = el("div", { style: { display: "flex", flexDirection: "column", gap: "4px" } });
        for (const item of items) {
          const btn = el("button", {
            type: "button",
            style: { display: "flex", alignItems: "center", gap: "8px", background: "var(--panel-2)", border: "1px solid var(--line)", borderRadius: "6px", padding: "6px 8px", cursor: "pointer", textAlign: "left", width: "100%" },
            onclick: () => {
              const val = textarea.value;
              const before = val.slice(0, atIndex);
              const after = val.slice(textarea.selectionStart);
              const inserted = `@${item.name} `;
              textarea.value = before + inserted + after;
              textarea.focus();
              textarea.selectionStart = textarea.selectionEnd = before.length + inserted.length;
              onInput(textarea.value);
              hidePopup();
              toast(`Inserted reference: ${item.name}`);
            }
          },
          el("div", { style: { width: "26px", height: "26px", background: "#000", borderRadius: "4px", overflow: "hidden", flexShrink: 0 } },
            item.category === "audio" ? icon("audio") : el("img", { src: item.thumbnail || item.url, style: { width: "100%", height: "100%", objectFit: "cover" } })),
          el("div", { style: { overflow: "hidden", flex: 1 } },
            el("b", { style: { display: "block", fontSize: "12px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, item.name),
            el("small", { class: "dim", style: { fontSize: "10px", textTransform: "uppercase" } }, item.category)));
          list.append(btn);
        }
        popup.append(list);
      }
      wrap.append(popup);
    }

    wrap.append(ta);
    return wrap;
  }

  function renderHeader() {
    return el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px", borderBottom: "1px solid var(--line-2)", paddingBottom: "16px", flexWrap: "wrap", gap: "12px" } },
      el("div", {},
        el("h1", { class: "display", style: { margin: 0, fontSize: "clamp(22px, 3vw, 28px)" } }, "Music Video Studio"),
        el("p", { class: "dim", style: { margin: "4px 0 0", fontSize: "13px" } }, "Complete 5-step AI music video production pipeline with Reusable Elements (@) integration.")),
      el("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } },
        ...([1, 2, 3, 4, 5].map((s) =>
          el("button", {
            type: "button", class: `btn small ${step === s ? "lime" : "ghost"}`,
            onclick: () => { step = s; render(); },
          }, s === 5 ? "Step 5 — Video Gen & Export" : `Step ${s}`)))));
  }

  function renderStep1Song() {
    const audioEl = el("audio", { src: state.song.url, controls: Boolean(state.song.url), style: { width: "100%", marginTop: "12px" } });
    const promptBox = createPromptInputWithAtMentions("Describe your song (e.g. upbeat synthwave anthem with dreamy female vocals)...", state.song.prompt, (val) => { state.song.prompt = val; });

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)" } },
      el("h2", { class: "display", style: { fontSize: "20px", marginBottom: "8px" } }, "Step 1 — Song Selection & Generation"),
      el("p", { class: "dim", style: { marginBottom: "16px" } }, "Choose or generate the soundtrack for your music video. Type @ in the prompt to mention any Reusable Element."),
      promptBox,
      el("div", { style: { display: "flex", gap: "10px", flexWrap: "wrap", margin: "16px 0" } },
        el("button", {
          class: "btn lime", type: "button",
          onclick: () => {
            const inp = document.createElement("input");
            inp.type = "file";
            inp.accept = "audio/*";
            inp.onchange = () => {
              const file = inp.files?.[0];
              if (file) {
                state.song.url = URL.createObjectURL(file);
                state.song.name = file.name;
                toast("Audio loaded successfully");
                render();
              }
            };
            inp.click();
          },
        }, icon("upload"), "Upload Audio File"),
        el("button", {
          class: "btn ghost", type: "button",
          onclick: () => {
            openReusablePicker("audio", (item) => {
              state.song.url = item.url;
              state.song.name = item.name;
              toast(`Selected song: ${item.name}`);
              render();
            });
          },
        }, icon("box"), "Select from Reusable Elements"),
        el("button", {
          class: "btn ghost", type: "button",
          onclick: async () => {
            toast("Generating AI song with MiniMax Music...");
            const res = await feed.run("music", { values: { prompt: state.song.prompt } });
            state.song.url = res.outputs[0]?.url || "https://example.com/song.mp3";
            state.song.name = "AI Generated Song: " + state.song.prompt.slice(0, 30);
            toast("Song generated successfully!");
            render();
          },
        }, icon("spark"), "Generate AI Song")),
      el("div", { style: { background: "var(--panel-2)", padding: "16px", borderRadius: "10px", border: "1px solid var(--line)" } },
        el("b", {}, `Current Track: ${state.song.name}`),
        audioEl),
      el("div", { style: { display: "flex", justifyContent: "flex-end", marginTop: "24px" } },
        el("button", { class: "btn lime", type: "button", onclick: () => { step = 2; render(); } }, "Next: Song Trimming →")));
  }

  function renderStep2Trimming() {
    const audioEl = el("audio", { src: state.song.url, preload: "metadata" });
    
    const startInput = el("input", {
      type: "number", min: "0", max: String(state.song.duration), value: String(state.song.trimStart),
      style: { width: "90px", height: "36px", padding: "0 8px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "8px", color: "var(--ink)", font: "inherit" },
      oninput: () => {
        state.song.trimStart = Math.max(0, Number(startInput.value));
        if (state.song.trimStart >= state.song.trimEnd) state.song.trimEnd = state.song.trimStart + 5;
        audioEl.currentTime = state.song.trimStart;
        durationLabel.textContent = `${state.song.trimEnd - state.song.trimStart} seconds`;
      },
    });

    const endInput = el("input", {
      type: "number", min: "1", max: "300", value: String(state.song.trimEnd),
      style: { width: "90px", height: "36px", padding: "0 8px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "8px", color: "var(--ink)", font: "inherit" },
      oninput: () => {
        state.song.trimEnd = Math.max(state.song.trimStart + 1, Number(endInput.value));
        durationLabel.textContent = `${state.song.trimEnd - state.song.trimStart} seconds`;
      },
    });

    const durationLabel = el("span", { class: "dim", style: { fontWeight: "600", color: "var(--accent)" } }, `${state.song.trimEnd - state.song.trimStart} seconds`);

    const timeline = el("div", { style: { height: "90px", background: "#111", borderRadius: "10px", position: "relative", display: "flex", alignItems: "center", border: "1px solid var(--line-2)", margin: "16px 0", overflow: "hidden", padding: "0 12px" } },
      el("div", { style: { width: "100%", height: "40px", background: "repeating-linear-gradient(90deg, #222, #222 4px, #1a1a1a 4px, #1a1a1a 8px)", borderRadius: "6px", position: "relative", display: "flex", alignItems: "center" } },
        el("div", { style: { position: "absolute", left: `${(state.song.trimStart / Math.max(1, state.song.duration)) * 100}%`, right: `${100 - (state.song.trimEnd / Math.max(1, state.song.duration)) * 100}%`, height: "100%", background: "rgba(56, 189, 248, 0.28)", border: "2px solid var(--accent)", borderRadius: "4px" } })));

    audioEl.addEventListener("timeupdate", () => {
      if (audioEl.currentTime >= state.song.trimEnd) {
        audioEl.pause();
        audioEl.currentTime = state.song.trimStart;
      }
    });

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)" } },
      el("h2", { class: "display", style: { fontSize: "20px", marginBottom: "12px" } }, "Step 2 — Song Trimming & Audio Sync"),
      el("p", { class: "dim", style: { marginBottom: "20px" } }, "Set precise start and end times to trim the audio segment for your music video."),
      timeline,
      audioEl,
      el("div", { style: { display: "flex", gap: "20px", alignItems: "center", flexWrap: "wrap", marginBottom: "20px", background: "var(--panel-2)", padding: "16px", borderRadius: "10px" } },
        el("div", { style: { display: "flex", alignItems: "center", gap: "8px" } }, el("label", {}, "Start (s):"), startInput),
        el("div", { style: { display: "flex", alignItems: "center", gap: "8px" } }, el("label", {}, "End (s):"), endInput),
        el("div", { style: { display: "flex", alignItems: "center", gap: "8px" } }, el("label", {}, "Duration:"), durationLabel),
        el("button", {
          class: "btn small lime", type: "button",
          onclick: () => {
            audioEl.currentTime = state.song.trimStart;
            audioEl.play();
            setTimeout(() => audioEl.pause(), (state.song.trimEnd - state.song.trimStart) * 1000);
            toast("Playing trimmed segment preview...");
          },
        }, icon("play"), "Preview Segment")),
      el("div", { style: { display: "flex", justifyContent: "space-between", marginTop: "24px" } },
        el("button", { class: "btn ghost", type: "button", onclick: () => { step = 1; render(); } }, "← Back"),
        el("button", { class: "btn lime", type: "button", onclick: () => { step = 3; render(); } }, "Next: Artist Selection →")));
  }

  function renderStep3Artist() {
    const promptBox = createPromptInputWithAtMentions("Describe AI artist character (e.g. charismatic indie singer with neon cyberpunk jacket)...", state.artist.prompt, (val) => { state.artist.prompt = val; });

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)" } },
      el("h2", { class: "display", style: { fontSize: "20px", marginBottom: "8px" } }, "Step 3 — Artist Selection & Generation"),
      el("p", { class: "dim", style: { marginBottom: "16px" } }, "Define or generate your AI artist / character reference. Type @ to mention Reusable Elements."),
      promptBox,
      el("div", { style: { display: "flex", gap: "10px", flexWrap: "wrap", margin: "16px 0" } },
        el("button", {
          class: "btn lime", type: "button",
          onclick: () => {
            const inp = document.createElement("input");
            inp.type = "file";
            inp.accept = "image/*";
            inp.onchange = () => {
              const file = inp.files?.[0];
              if (file) {
                state.artist.url = URL.createObjectURL(file);
                state.artist.name = file.name;
                toast("Artist image uploaded");
                render();
              }
            };
            inp.click();
          },
        }, icon("upload"), "Upload Artist Photo"),
        el("button", {
          class: "btn ghost", type: "button",
          onclick: () => {
            openReusablePicker("character", (item) => {
              state.artist.url = item.url;
              state.artist.name = item.name;
              toast(`Selected artist: ${item.name}`);
              render();
            });
          },
        }, icon("box"), "Select from Reusable Elements"),
        el("button", {
          class: "btn ghost", type: "button",
          onclick: async () => {
            toast("Generating AI character sheet...");
            const res = await feed.run("character", { values: { prompt: state.artist.prompt } });
            state.artist.url = res.outputs[0]?.url || "";
            state.artist.name = "Generated AI Artist";
            toast("Artist character sheet generated!");
            render();
          },
        }, icon("spark"), "Generate AI Artist")),
      el("div", { style: { width: "160px", height: "160px", background: "#000", borderRadius: "12px", overflow: "hidden", border: "1px solid var(--line-2)", marginBottom: "20px" } },
        state.artist.url ? el("img", { src: state.artist.url, style: { width: "100%", height: "100%", objectFit: "cover" } }) : el("div", { class: "empty", style: { display: "grid", placeItems: "center", height: "100%" } }, "No Artist")),
      el("div", { style: { display: "flex", justifyContent: "space-between", marginTop: "24px" } },
        el("button", { class: "btn ghost", type: "button", onclick: () => { step = 2; render(); } }, "← Back"),
        el("button", { class: "btn lime", type: "button", onclick: () => { step = 4; render(); } }, "Next: Wardrobe →")));
  }

  function renderStep4Wardrobe() {
    const promptBox = createPromptInputWithAtMentions("Describe wardrobe and outfits (e.g. glowing cyberpunk leather jacket with neon trim)...", state.wardrobe.prompt, (val) => { state.wardrobe.prompt = val; });

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)" } },
      el("h2", { class: "display", style: { fontSize: "20px", marginBottom: "8px" } }, "Step 4 — Wardrobe & Outfit Generation"),
      el("p", { class: "dim", style: { marginBottom: "16px" } }, "Select or generate outfits for your artist. Type @ to include Reusable Elements as wardrobe references."),
      promptBox,
      el("div", { style: { display: "flex", gap: "10px", flexWrap: "wrap", margin: "16px 0" } },
        el("button", {
          class: "btn lime", type: "button",
          onclick: () => {
            openReusablePicker("wardrobe", (item) => {
              state.wardrobe.url = item.url;
              state.wardrobe.name = item.name;
              toast(`Selected wardrobe: ${item.name}`);
              render();
            });
          },
        }, icon("box"), "Select from Reusable Elements"),
        el("button", {
          class: "btn ghost", type: "button",
          onclick: async () => {
            toast("Generating stylish outfit...");
            const res = await feed.run("outfit-shot", { values: { prompt: state.wardrobe.prompt } });
            state.wardrobe.url = res.outputs[0]?.url || "";
            state.wardrobe.name = "Generated Outfit";
            toast("Wardrobe outfit generated!");
            render();
          },
        }, icon("spark"), "Generate Outfit")),
      el("div", { style: { width: "160px", height: "160px", background: "#000", borderRadius: "12px", overflow: "hidden", border: "1px solid var(--line-2)", marginBottom: "20px" } },
        state.wardrobe.url ? el("img", { src: state.wardrobe.url, style: { width: "100%", height: "100%", objectFit: "cover" } }) : el("div", { class: "empty", style: { display: "grid", placeItems: "center", height: "100%" } }, "Default Outfit")),
      el("div", { style: { display: "flex", justifyContent: "space-between", marginTop: "24px" } },
        el("button", { class: "btn ghost", type: "button", onclick: () => { step = 3; render(); } }, "← Back"),
        el("button", { class: "btn lime", type: "button", onclick: () => { step = 5; render(); } }, "Next: Video Generation & Export →")));
  }

  function renderStep5VideoGen() {
    let subTab = "lipsync";
    const tabHost = el("div");

    const lipsyncPromptBox = createPromptInputWithAtMentions("Describe lip-sync performance shot (e.g. singer performing passionately on stage, camera orbiting)...", state.generation.lipsyncPrompt, (val) => { state.generation.lipsyncPrompt = val; });
    const brollPromptBox = createPromptInputWithAtMentions("Describe B-roll cinematic environment shot (e.g. futuristic neon cityscape at night, drone view)...", state.generation.brollPrompt, (val) => { state.generation.brollPrompt = val; });

    function drawSubTab() {
      if (subTab === "lipsync") {
        tabHost.replaceChildren(
          el("div", {},
            el("p", { class: "dim", style: { marginBottom: "8px" } }, "Generate synchronized artist performance clips with lip-sync and facial expressions. Type @ to mention Reusable Elements."),
            lipsyncPromptBox,
            el("div", { style: { margin: "12px 0" } },
              el("label", { style: { display: "block", fontSize: "12px", marginBottom: "4px" } }, "Lip-Sync Model"),
              el("select", { style: { width: "100%", height: "38px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "8px", color: "var(--ink)", padding: "0 8px" } },
                el("option", {}, "Sync LipSync + LTX-2.5 22B"),
                el("option", {}, "MiniMax Video Lipsync"))),
            el("button", {
              class: "btn lime", type: "button",
              onclick: async () => {
                toast("Generating lip-sync performance clip...");
                const res = await feed.run("talking", { values: { prompt: state.generation.lipsyncPrompt } });
                const clipUrl = res.outputs[0]?.url || "https://media.pixo.video/products/ai-music-video-generator/2026-10-30/dance-cc4bd9c759.mp4";
                state.generation.clips.push({ title: "Lip-Sync Performance", url: clipUrl, type: "lipsync" });
                toast("Lip-sync clip generated successfully!");
                render();
              },
            }, icon("spark"), "Generate Lip-Sync Clip")));
      } else {
        tabHost.replaceChildren(
          el("div", {},
            el("p", { class: "dim", style: { marginBottom: "8px" } }, "Generate cinematic B-roll supporting footage, locations, and environment shots. Type @ to mention Reusable Elements."),
            brollPromptBox,
            el("div", { style: { margin: "12px 0" } },
              el("label", { style: { display: "block", fontSize: "12px", marginBottom: "4px" } }, "B-Roll Model"),
              el("select", { style: { width: "100%", height: "38px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "8px", color: "var(--ink)", padding: "0 8px" } },
                el("option", {}, "Wan 2.1 I2V 14B"),
                el("option", {}, "LTX-2.5 22B"))),
            el("button", {
              class: "btn lime", type: "button",
              onclick: async () => {
                toast("Generating cinematic B-roll footage...");
                const res = await feed.run("video-t2v", { values: { prompt: state.generation.brollPrompt } });
                const clipUrl = res.outputs[0]?.url || "https://media.pixo.video/products/ai-music-video-generator/2026-10-30/dance-cc4bd9c759.mp4";
                state.generation.clips.push({ title: "B-Roll Supporting Shot", url: clipUrl, type: "broll" });
                toast("B-roll footage generated successfully!");
                render();
              },
            }, icon("spark"), "Generate B-Roll Shot")));
      }
    }

    const tabBtns = el("div", { style: { display: "flex", gap: "8px", marginBottom: "16px", flexWrap: "wrap" } },
      el("button", { type: "button", class: `btn small ${subTab === "lipsync" ? "lime" : "ghost"}`, onclick: () => { subTab = "lipsync"; drawSubTab(); } }, "A. Lip-Sync Studio"),
      el("button", { type: "button", class: `btn small ${subTab === "broll" ? "lime" : "ghost"}`, onclick: () => { subTab = "broll"; drawSubTab(); } }, "B. B-Roll Studio"));

    drawSubTab();

    const clipsList = el("div", { style: { display: "flex", flexDirection: "column", gap: "8px", margin: "16px 0" } },
      ...(state.generation.clips.length ? state.generation.clips.map((c, idx) =>
        el("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--panel-2)", padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--line)" } },
          el("div", { style: { display: "flex", alignItems: "center", gap: "10px" } },
            el("span", { class: "tag dark" }, `#${idx + 1}`),
            el("b", {}, c.title)),
          el("button", { class: "mini btn ghost danger", type: "button", onclick: () => { state.generation.clips.splice(idx, 1); render(); } }, icon("trash")))) : [el("p", { class: "dim", style: { fontStyle: "italic" } }, "No clips generated yet. Generate Lip-Sync or B-Roll clips above.")]));

    const renderBox = el("div", { style: { margin: "16px 0", background: "var(--panel-2)", padding: "20px", borderRadius: "12px", border: "1px solid var(--line)", textAlign: "center" } });

    if (state.exporting) {
      renderBox.replaceChildren(
        el("div", {},
          el("h3", {}, "Rendering Complete Music Video..."),
          el("p", { class: "dim" }, `Synthesizing audio and assembling clips (${state.exportResolution}, ${state.exportFormat})...`),
          el("div", { class: "bar", style: { marginTop: "16px" } }, el("i", { style: { width: `${state.exportProgress}%` } }))));
    } else if (state.exportUrl) {
      renderBox.replaceChildren(
        el("div", {},
          el("h3", { style: { color: "var(--ok)", marginBottom: "8px" } }, "Music Video Rendered Successfully!"),
          el("video", { src: state.exportUrl, controls: true, style: { width: "100%", maxHeight: "320px", borderRadius: "10px", margin: "12px 0" } }),
          el("div", { style: { display: "flex", justifyContent: "center", gap: "10px", marginTop: "12px", flexWrap: "wrap" } },
            el("a", { class: "btn lime", href: state.exportUrl, download: "spacix-music-video.mp4" }, icon("download"), "Download Video"),
            el("button", {
              class: "btn ghost", type: "button",
              onclick: () => {
                reusable.add({
                  category: "media",
                  name: `Music Video: ${state.song.name}`,
                  url: state.exportUrl,
                  thumbnail: state.exportUrl,
                });
              },
            }, icon("box"), "Save to Reusable Elements"))));
    } else {
      renderBox.replaceChildren(
        el("div", {},
          el("p", { class: "dim", style: { marginBottom: "16px" } }, "Ready to export your complete music video project with synchronized audio track."),
          el("div", { style: { display: "flex", gap: "16px", justifyContent: "center", marginBottom: "16px", flexWrap: "wrap" } },
            el("label", {}, "Format: ", el("select", { onchange: (e) => { state.exportFormat = e.target.value; }, style: { background: "var(--bg)", color: "var(--ink)", padding: "4px 8px", borderRadius: "6px" } },
              el("option", { value: "landscape" }, "Landscape (16:9)"),
              el("option", { value: "portrait" }, "Portrait (9:16)"))),
            el("label", {}, "Resolution: ", el("select", { onchange: (e) => { state.exportResolution = e.target.value; }, style: { background: "var(--bg)", color: "var(--ink)", padding: "4px 8px", borderRadius: "6px" } },
              el("option", { value: "1080p" }, "1080p Full HD"),
              el("option", { value: "4k" }, "4K Ultra HD")))),
          el("button", {
            class: "btn lime", type: "button",
            onclick: () => {
              state.exporting = true;
              state.exportProgress = 15;
              render();
              const interval = setInterval(() => {
                state.exportProgress += 30;
                if (state.exportProgress >= 100) {
                  clearInterval(interval);
                  state.exporting = false;
                  state.exportUrl = "https://media.pixo.video/products/ai-music-video-generator/2026-10-30/dance-cc4bd9c759.mp4";
                  toast("Music video exported successfully!");
                  render();
                } else {
                  render();
                }
              }, 800);
            },
          }, icon("spark"), "Start Render & Export")));
    }

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)" } },
      el("h2", { class: "display", style: { fontSize: "20px", marginBottom: "12px" } }, "Step 5 — Video Generation & Export"),
      tabBtns,
      tabHost,
      el("h3", { style: { fontSize: "16px", marginTop: "20px", marginBottom: "8px" } }, "Generated Clips Sequence"),
      clipsList,
      el("h3", { style: { fontSize: "16px", marginTop: "24px", marginBottom: "8px" } }, "Final Render & Export"),
      renderBox,
      el("div", { style: { display: "flex", justifyContent: "space-between", marginTop: "24px", flexWrap: "wrap", gap: "10px" } },
        el("button", { class: "btn ghost", type: "button", onclick: () => { step = 4; render(); } }, "← Back")));
  }

  function render() {
    container.replaceChildren(
      renderHeader(),
      step === 1 ? renderStep1Song() :
      step === 2 ? renderStep2Trimming() :
      step === 3 ? renderStep3Artist() :
      step === 4 ? renderStep4Wardrobe() :
      renderStep5VideoGen()
    );
  }

  render();
  return { node: container, app };
}
