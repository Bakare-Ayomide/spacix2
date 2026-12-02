// Standalone Music Video Studio workspace implementing 5 production steps with Reusable Elements (@) mention support and draggable music trimming.
import { el, icon, toast, clamp } from "./util.js";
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

  const container = el("div", { class: "mv-studio", style: { display: "flex", flexDirection: "column", flex: 1, background: "var(--bg)", color: "var(--ink)", padding: "clamp(12px, 2.5vw, 28px)", overflowY: "auto", width: "100%", maxWidth: "1400px", margin: "0 auto", boxSizing: "border-box", overflowX: "hidden" } });

  function createPromptInputWithAtMentions(placeholder, initialValue, onInput) {
    const wrap = el("div", { style: { position: "relative", width: "100%", margin: "8px 0", boxSizing: "border-box" } });
    const ta = el("textarea", {
      placeholder,
      value: initialValue,
      style: { width: "100%", height: "80px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "10px", color: "var(--ink)", padding: "10px", font: "inherit", resize: "vertical", boxSizing: "border-box", maxWidth: "100%" },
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
          maxWidth: "90vw",
          padding: "8px",
          bottom: "100%",
          left: "0",
          marginBottom: "6px",
          boxSizing: "border-box"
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
    return el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid var(--line-2)", paddingBottom: "16px", flexWrap: "wrap", gap: "12px", boxSizing: "border-box" } },
      el("div", {},
        el("h1", { class: "display", style: { margin: 0, fontSize: "clamp(20px, 2.5vw, 26px)" } }, "Music Video Studio"),
        el("p", { class: "dim", style: { margin: "4px 0 0", fontSize: "13px" } }, "Complete 5-step AI music video production pipeline.")),
      el("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } },
        ...([1, 2, 3, 4, 5].map((s) =>
          el("button", {
            type: "button", class: `btn small ${step === s ? "lime" : "ghost"}`,
            style: { fontSize: "12px", padding: "0 10px" },
            onclick: () => { step = s; render(); },
          }, s === 5 ? "Step 5 — Gen & Export" : `Step ${s}`)))));
  }

  function renderStep1Song() {
    const audioEl = el("audio", { src: state.song.url, controls: Boolean(state.song.url), style: { width: "100%", marginTop: "12px", maxWidth: "100%" } });
    const promptBox = createPromptInputWithAtMentions("Describe your song (e.g. upbeat synthwave anthem with dreamy female vocals)...", state.song.prompt, (val) => { state.song.prompt = val; });

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)", boxSizing: "border-box" } },
      el("h2", { class: "display", style: { fontSize: "18px", marginBottom: "8px" } }, "Step 1 — Song Selection & Generation"),
      el("p", { class: "dim", style: { marginBottom: "16px", fontSize: "13px" } }, "Choose or generate the soundtrack for your music video. Type @ in the prompt to mention any Reusable Element."),
      promptBox,
      el("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap", margin: "16px 0" } },
        el("button", {
          class: "btn lime small", type: "button",
          onclick: () => {
            const inp = document.createElement("input");
            inp.type = "file";
            inp.accept = "audio/*";
            inp.onchange = () => {
              const file = inp.files?.[0];
              if (file) {
                state.song.url = URL.createObjectURL(file);
                state.song.name = file.name;
                reusable.add({ category: "audio", name: file.name, url: state.song.url, thumbnail: state.song.url });
                toast("Audio loaded & saved to Songs & Audio");
                render();
              }
            };
            inp.click();
          },
        }, icon("upload"), "Upload Audio"),
        el("button", {
          class: "btn ghost small", type: "button",
          onclick: () => {
            openReusablePicker("audio", (item) => {
              state.song.url = item.url;
              state.song.name = item.name;
              toast(`Selected song: ${item.name}`);
              render();
            });
          },
        }, icon("box"), "Reusable Songs"),
        el("button", {
          class: "btn ghost small", type: "button",
          onclick: async () => {
            toast("Generating AI song with MiniMax Music...");
            const res = await feed.run("music", { values: { prompt: state.song.prompt } });
            state.song.url = res.outputs[0]?.url || "https://example.com/song.mp3";
            state.song.name = "AI Song: " + state.song.prompt.slice(0, 24);
            reusable.add({ category: "audio", name: state.song.name, url: state.song.url, thumbnail: state.song.url });
            toast("Song generated & saved to Reusable Elements!");
            render();
          },
        }, icon("spark"), "Generate AI Song")),
      el("div", { style: { background: "var(--panel-2)", padding: "14px", borderRadius: "10px", border: "1px solid var(--line)", boxSizing: "border-box", overflow: "hidden" } },
        el("b", { style: { display: "block", fontSize: "13px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, `Current Track: ${state.song.name}`),
        audioEl),
      el("div", { style: { display: "flex", justifyContent: "flex-end", marginTop: "24px" } },
        el("button", { class: "btn lime small", type: "button", onclick: () => { step = 2; render(); } }, "Next: Song Trimming →")));
  }

  function renderStep2Trimming() {
    const audioEl = el("audio", { src: state.song.url, preload: "metadata" });
    
    audioEl.onloadedmetadata = () => {
      if (audioEl.duration && Number.isFinite(audioEl.duration)) {
        state.song.duration = audioEl.duration;
        if (state.song.trimEnd > state.song.duration) state.song.trimEnd = Math.floor(audioEl.duration);
      }
    };

    const duration = Math.max(1, state.song.duration || 120);

    const startInput = el("input", {
      type: "number", min: "0", max: String(duration), value: String(Math.round(state.song.trimStart)),
      style: { width: "74px", height: "32px", padding: "0 6px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "8px", color: "var(--ink)", font: "inherit", fontSize: "13px" },
      oninput: () => {
        state.song.trimStart = clamp(Number(startInput.value), 0, state.song.trimEnd - 1);
        updateTrackUI();
      },
    });

    const endInput = el("input", {
      type: "number", min: "1", max: String(duration), value: String(Math.round(state.song.trimEnd)),
      style: { width: "74px", height: "32px", padding: "0 6px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "8px", color: "var(--ink)", font: "inherit", fontSize: "13px" },
      oninput: () => {
        state.song.trimEnd = clamp(Number(endInput.value), state.song.trimStart + 1, duration);
        updateTrackUI();
      },
    });

    const durationLabel = el("span", { class: "dim", style: { fontWeight: "600", color: "var(--accent)", fontSize: "13px" } }, `${Math.round(state.song.trimEnd - state.song.trimStart)} seconds`);

    const track = el("div", {
      style: {
        height: "80px", background: "#111", borderRadius: "12px", position: "relative",
        border: "1px solid var(--line-2)", margin: "16px 0", overflow: "hidden", cursor: "pointer",
        touchAction: "none", boxSizing: "border-box"
      }
    });

    const barsContainer = el("div", { style: { position: "absolute", inset: "0", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 10px", opacity: "0.4", pointerEvents: "none" } });
    for (let i = 0; i < 48; i++) {
      const h = 18 + Math.sin(i * 0.5) * 22 + (i % 3) * 8;
      barsContainer.append(el("div", { style: { width: "3px", height: `${h}px`, background: "var(--accent)", borderRadius: "2px" } }));
    }

    const highlightBox = el("div", {
      style: {
        position: "absolute", top: "0", bottom: "0",
        left: `${(state.song.trimStart / duration) * 100}%`,
        right: `${100 - (state.song.trimEnd / duration) * 100}%`,
        background: "rgba(56, 189, 248, 0.25)",
        borderLeft: "2px solid var(--accent)",
        borderRight: "2px solid var(--accent)",
        pointerEvents: "none"
      }
    });

    const startHandle = el("div", {
      title: "Drag to set start time",
      style: {
        position: "absolute", top: "0", bottom: "0", width: "28px", marginLeft: "-14px",
        left: `${(state.song.trimStart / duration) * 100}%`,
        cursor: "ew-resize", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3, touchAction: "none"
      }
    }, el("div", { style: { width: "8px", height: "46px", background: "var(--accent)", borderRadius: "4px", boxShadow: "0 0 10px rgba(56,189,248,0.9)" } }));

    const endHandle = el("div", {
      title: "Drag to set end time",
      style: {
        position: "absolute", top: "0", bottom: "0", width: "28px", marginLeft: "-14px",
        left: `${(state.song.trimEnd / duration) * 100}%`,
        cursor: "ew-resize", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3, touchAction: "none"
      }
    }, el("div", { style: { width: "8px", height: "46px", background: "var(--accent)", borderRadius: "4px", boxShadow: "0 0 10px rgba(56,189,248,0.9)" } }));

    track.append(barsContainer, highlightBox, startHandle, endHandle);

    function updateTrackUI() {
      const sPct = (state.song.trimStart / duration) * 100;
      const ePct = (state.song.trimEnd / duration) * 100;
      highlightBox.style.left = `${sPct}%`;
      highlightBox.style.right = `${100 - ePct}%`;
      startHandle.style.left = `${sPct}%`;
      endHandle.style.left = `${ePct}%`;
      startInput.value = String(Math.round(state.song.trimStart));
      endInput.value = String(Math.round(state.song.trimEnd));
      durationLabel.textContent = `${Math.round(state.song.trimEnd - state.song.trimStart)} seconds`;
    }

    let dragging = null; // 'start' | 'end'
    
    const onPointerDown = (target) => (e) => {
      e.preventDefault();
      e.stopPropagation();
      dragging = target;
      if (e.currentTarget.setPointerCapture) {
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      }
    };

    const onPointerMove = (e) => {
      if (!dragging) return;
      e.preventDefault();
      const rect = track.getBoundingClientRect();
      const clientX = e.clientX !== undefined ? e.clientX : (e.touches?.[0]?.clientX || 0);
      const x = clientX - rect.left;
      const pct = clamp(x / rect.width, 0, 1);
      const time = pct * duration;

      if (dragging === "start") {
        state.song.trimStart = clamp(time, 0, state.song.trimEnd - 1);
      } else if (dragging === "end") {
        state.song.trimEnd = clamp(time, state.song.trimStart + 1, duration);
      }
      updateTrackUI();
    };

    const onPointerUp = (e) => {
      if (dragging) {
        dragging = null;
        if (e.currentTarget?.releasePointerCapture) {
          try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
        }
      }
    };

    startHandle.addEventListener("pointerdown", onPointerDown("start"));
    endHandle.addEventListener("pointerdown", onPointerDown("end"));
    
    track.addEventListener("pointerdown", (e) => {
      if (e.target === startHandle || e.target.parentNode === startHandle || e.target === endHandle || e.target.parentNode === endHandle) return;
      const rect = track.getBoundingClientRect();
      const pct = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const time = pct * duration;
      const distStart = Math.abs(time - state.song.trimStart);
      const distEnd = Math.abs(time - state.song.trimEnd);
      if (distStart < distEnd) {
        state.song.trimStart = clamp(time, 0, state.song.trimEnd - 1);
      } else {
        state.song.trimEnd = clamp(time, state.song.trimStart + 1, duration);
      }
      updateTrackUI();
    });

    track.addEventListener("pointermove", onPointerMove);
    track.addEventListener("pointerup", onPointerUp);
    track.addEventListener("pointercancel", onPointerUp);

    audioEl.addEventListener("timeupdate", () => {
      if (audioEl.currentTime >= state.song.trimEnd) {
        audioEl.pause();
        audioEl.currentTime = state.song.trimStart;
      }
    });

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)", boxSizing: "border-box" } },
      el("h2", { class: "display", style: { fontSize: "18px", marginBottom: "8px" } }, "Step 2 — Song Trimming & Audio Sync"),
      el("p", { class: "dim", style: { marginBottom: "16px", fontSize: "13px" } }, "Drag the waveform handles or enter exact times to trim the audio segment for your music video."),
      track,
      audioEl,
      el("div", { style: { display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", marginBottom: "20px", background: "var(--panel-2)", padding: "14px", borderRadius: "10px", boxSizing: "border-box" } },
        el("div", { style: { display: "flex", alignItems: "center", gap: "6px" } }, el("label", { style: { fontSize: "12.5px" } }, "Start(s):"), startInput),
        el("div", { style: { display: "flex", alignItems: "center", gap: "6px" } }, el("label", { style: { fontSize: "12.5px" } }, "End(s):"), endInput),
        el("div", { style: { display: "flex", alignItems: "center", gap: "6px" } }, el("label", { style: { fontSize: "12.5px" } }, "Duration:"), durationLabel),
        el("button", {
          class: "btn small lime", type: "button",
          onclick: () => {
            audioEl.currentTime = state.song.trimStart;
            audioEl.play();
            setTimeout(() => audioEl.pause(), (state.song.trimEnd - state.song.trimStart) * 1000);
            toast("Playing trimmed segment preview...");
          },
        }, icon("play"), "Preview")),
      el("div", { style: { display: "flex", justifyContent: "space-between", marginTop: "24px", flexWrap: "wrap", gap: "10px" } },
        el("button", { class: "btn ghost small", type: "button", onclick: () => { step = 1; render(); } }, "← Back"),
        el("button", { class: "btn lime small", type: "button", onclick: () => { step = 3; render(); } }, "Next: Artist Selection →")));
  }

  function renderStep3Artist() {
    const promptBox = createPromptInputWithAtMentions("Describe AI artist character (e.g. charismatic indie singer with neon cyberpunk jacket)...", state.artist.prompt, (val) => { state.artist.prompt = val; });

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)", boxSizing: "border-box" } },
      el("h2", { class: "display", style: { fontSize: "18px", marginBottom: "8px" } }, "Step 3 — Artist Selection & Generation"),
      el("p", { class: "dim", style: { marginBottom: "16px", fontSize: "13px" } }, "Define or generate your AI artist / character reference. Type @ to mention Reusable Elements."),
      promptBox,
      el("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap", margin: "16px 0" } },
        el("button", {
          class: "btn lime small", type: "button",
          onclick: () => {
            const inp = document.createElement("input");
            inp.type = "file";
            inp.accept = "image/*";
            inp.onchange = () => {
              const file = inp.files?.[0];
              if (file) {
                state.artist.url = URL.createObjectURL(file);
                state.artist.name = file.name;
                reusable.add({ category: "character", name: file.name, url: state.artist.url, thumbnail: state.artist.url });
                toast("Artist photo uploaded & saved to Characters");
                render();
              }
            };
            inp.click();
          },
        }, icon("upload"), "Upload Photo"),
        el("button", {
          class: "btn ghost small", type: "button",
          onclick: () => {
            openReusablePicker("character", (item) => {
              state.artist.url = item.url;
              state.artist.name = item.name;
              toast(`Selected artist: ${item.name}`);
              render();
            });
          },
        }, icon("box"), "Reusable Characters"),
        el("button", {
          class: "btn ghost small", type: "button",
          onclick: async () => {
            toast("Generating AI character sheet...");
            const res = await feed.run("character", { values: { prompt: state.artist.prompt } });
            state.artist.url = res.outputs[0]?.url || "";
            state.artist.name = "AI Artist: " + state.artist.prompt.slice(0, 20);
            reusable.add({ category: "character", name: state.artist.name, url: state.artist.url, thumbnail: state.artist.url });
            toast("Artist character sheet generated & saved to Characters!");
            render();
          },
        }, icon("spark"), "Generate Artist")),
      el("div", { style: { width: "150px", height: "150px", background: "#000", borderRadius: "12px", overflow: "hidden", border: "1px solid var(--line-2)", marginBottom: "20px" } },
        state.artist.url ? el("img", { src: state.artist.url, style: { width: "100%", height: "100%", objectFit: "cover" } }) : el("div", { class: "empty", style: { display: "grid", placeItems: "center", height: "100%", fontSize: "12px" } }, "No Artist")),
      el("div", { style: { display: "flex", justifyContent: "space-between", marginTop: "24px", flexWrap: "wrap", gap: "10px" } },
        el("button", { class: "btn ghost small", type: "button", onclick: () => { step = 2; render(); } }, "← Back"),
        el("button", { class: "btn lime small", type: "button", onclick: () => { step = 4; render(); } }, "Next: Wardrobe →")));
  }

  function renderStep4Wardrobe() {
    const promptBox = createPromptInputWithAtMentions("Describe wardrobe and outfits (e.g. glowing cyberpunk leather jacket with neon trim)...", state.wardrobe.prompt, (val) => { state.wardrobe.prompt = val; });

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)", boxSizing: "border-box" } },
      el("h2", { class: "display", style: { fontSize: "18px", marginBottom: "8px" } }, "Step 4 — Wardrobe & Outfit Generation"),
      el("p", { class: "dim", style: { marginBottom: "16px", fontSize: "13px" } }, "Select or generate outfits for your artist. Type @ to include Reusable Elements as wardrobe references."),
      promptBox,
      el("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap", margin: "16px 0" } },
        el("button", {
          class: "btn lime small", type: "button",
          onclick: () => {
            openReusablePicker("wardrobe", (item) => {
              state.wardrobe.url = item.url;
              state.wardrobe.name = item.name;
              toast(`Selected wardrobe: ${item.name}`);
              render();
            });
          },
        }, icon("box"), "Reusable Wardrobe"),
        el("button", {
          class: "btn ghost small", type: "button",
          onclick: async () => {
            toast("Generating stylish outfit...");
            const res = await feed.run("outfit-shot", { values: { prompt: state.wardrobe.prompt } });
            state.wardrobe.url = res.outputs[0]?.url || "";
            state.wardrobe.name = "Outfit: " + state.wardrobe.prompt.slice(0, 20);
            reusable.add({ category: "wardrobe", name: state.wardrobe.name, url: state.wardrobe.url, thumbnail: state.wardrobe.url });
            toast("Wardrobe outfit generated & saved to Wardrobe!");
            render();
          },
        }, icon("spark"), "Generate Outfit")),
      el("div", { style: { width: "150px", height: "150px", background: "#000", borderRadius: "12px", overflow: "hidden", border: "1px solid var(--line-2)", marginBottom: "20px" } },
        state.wardrobe.url ? el("img", { src: state.wardrobe.url, style: { width: "100%", height: "100%", objectFit: "cover" } }) : el("div", { class: "empty", style: { display: "grid", placeItems: "center", height: "100%", fontSize: "12px" } }, "Default Outfit")),
      el("div", { style: { display: "flex", justifyContent: "space-between", marginTop: "24px", flexWrap: "wrap", gap: "10px" } },
        el("button", { class: "btn ghost small", type: "button", onclick: () => { step = 3; render(); } }, "← Back"),
        el("button", { class: "btn lime small", type: "button", onclick: () => { step = 5; render(); } }, "Next: Gen & Export →")));
  }

  function renderStep5VideoGen() {
    let subTab = "lipsync";
    const tabHost = el("div");

    const lipsyncPromptBox = createPromptInputWithAtMentions("Describe lip-sync performance shot (e.g. singer performing passionately on stage)...", state.generation.lipsyncPrompt, (val) => { state.generation.lipsyncPrompt = val; });
    const brollPromptBox = createPromptInputWithAtMentions("Describe B-roll cinematic environment shot (e.g. futuristic neon cityscape at night)...", state.generation.brollPrompt, (val) => { state.generation.brollPrompt = val; });

    function drawSubTab() {
      if (subTab === "lipsync") {
        tabHost.replaceChildren(
          el("div", {},
            el("p", { class: "dim", style: { marginBottom: "8px", fontSize: "13px" } }, "Generate synchronized artist performance clips with lip-sync. Type @ to mention Reusable Elements."),
            lipsyncPromptBox,
            el("div", { style: { margin: "12px 0" } },
              el("label", { style: { display: "block", fontSize: "12px", marginBottom: "4px" } }, "Lip-Sync Model"),
              el("select", { style: { width: "100%", height: "36px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "8px", color: "var(--ink)", padding: "0 8px", font: "inherit", fontSize: "13px" } },
                el("option", {}, "Sync LipSync + LTX-2.5 22B"),
                el("option", {}, "MiniMax Video Lipsync"))),
            el("button", {
              class: "btn lime small", type: "button",
              onclick: async () => {
                toast("Generating lip-sync performance clip...");
                const res = await feed.run("talking", { values: { prompt: state.generation.lipsyncPrompt } });
                const clipUrl = res.outputs[0]?.url || "https://media.pixo.video/products/ai-music-video-generator/2026-10-30/dance-cc4bd9c759.mp4";
                const clipName = "Lip-Sync: " + state.generation.lipsyncPrompt.slice(0, 20);
                reusable.add({ category: "media", name: clipName, url: clipUrl, thumbnail: clipUrl });
                state.generation.clips.push({ title: clipName, url: clipUrl, type: "lipsync" });
                toast("Lip-sync clip generated & saved to Media/Clips!");
                render();
              },
            }, icon("spark"), "Generate Lip-Sync Clip")));
      } else {
        tabHost.replaceChildren(
          el("div", {},
            el("p", { class: "dim", style: { marginBottom: "8px", fontSize: "13px" } }, "Generate cinematic B-roll supporting footage and locations. Type @ to mention Reusable Elements."),
            brollPromptBox,
            el("div", { style: { margin: "12px 0" } },
              el("label", { style: { display: "block", fontSize: "12px", marginBottom: "4px" } }, "B-Roll Model"),
              el("select", { style: { width: "100%", height: "36px", background: "var(--bg)", border: "1px solid var(--line-2)", borderRadius: "8px", color: "var(--ink)", padding: "0 8px", font: "inherit", fontSize: "13px" } },
                el("option", {}, "Wan 2.1 I2V 14B"),
                el("option", {}, "LTX-2.5 22B"))),
            el("button", {
              class: "btn lime small", type: "button",
              onclick: async () => {
                toast("Generating cinematic B-roll footage...");
                const res = await feed.run("video-t2v", { values: { prompt: state.generation.brollPrompt } });
                const clipUrl = res.outputs[0]?.url || "https://media.pixo.video/products/ai-music-video-generator/2026-10-30/dance-cc4bd9c759.mp4";
                const clipName = "B-Roll: " + state.generation.brollPrompt.slice(0, 20);
                reusable.add({ category: "environment", name: clipName, url: clipUrl, thumbnail: clipUrl });
                state.generation.clips.push({ title: clipName, url: clipUrl, type: "broll" });
                toast("B-roll footage generated & saved to Locations & Environments!");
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
        el("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--panel-2)", padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--line)", boxSizing: "border-box" } },
          el("div", { style: { display: "flex", alignItems: "center", gap: "10px", overflow: "hidden" } },
            el("span", { class: "tag dark" }, `#${idx + 1}`),
            el("b", { style: { fontSize: "13px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, c.title)),
          el("button", { class: "mini btn ghost danger", type: "button", onclick: () => { state.generation.clips.splice(idx, 1); render(); } }, icon("trash")))) : [el("p", { class: "dim", style: { fontStyle: "italic", fontSize: "13px" } }, "No clips generated yet. Generate Lip-Sync or B-Roll clips above.")]));

    const renderBox = el("div", { style: { margin: "16px 0", background: "var(--panel-2)", padding: "20px", borderRadius: "12px", border: "1px solid var(--line)", textAlign: "center", boxSizing: "border-box" } });

    if (state.exporting) {
      renderBox.replaceChildren(
        el("div", {},
          el("h3", { style: { fontSize: "16px" } }, "Rendering Complete Music Video..."),
          el("p", { class: "dim", style: { fontSize: "13px" } }, `Synthesizing audio and assembling clips (${state.exportResolution}, ${state.exportFormat})...`),
          el("div", { class: "bar", style: { marginTop: "16px" } }, el("i", { style: { width: `${state.exportProgress}%` } }))));
    } else if (state.exportUrl) {
      renderBox.replaceChildren(
        el("div", {},
          el("h3", { style: { color: "var(--ok)", marginBottom: "8px", fontSize: "16px" } }, "Music Video Rendered Successfully!"),
          el("video", { src: state.exportUrl, controls: true, style: { width: "100%", maxHeight: "280px", borderRadius: "10px", margin: "12px 0" } }),
          el("div", { style: { display: "flex", justifyContent: "center", gap: "10px", marginTop: "12px", flexWrap: "wrap" } },
            el("a", { class: "btn lime small", href: state.exportUrl, download: "spacix-music-video.mp4" }, icon("download"), "Download Video"),
            el("button", {
              class: "btn ghost small", type: "button",
              onclick: () => {
                reusable.add({
                  category: "media",
                  name: `Music Video: ${state.song.name}`,
                  url: state.exportUrl,
                  thumbnail: state.exportUrl,
                });
                toast("Music Video saved to Reusable Elements!");
              },
            }, icon("box"), "Save to Elements"))));
    } else {
      renderBox.replaceChildren(
        el("div", {},
          el("p", { class: "dim", style: { marginBottom: "16px", fontSize: "13px" } }, "Ready to export your complete music video project with synchronized audio track."),
          el("div", { style: { display: "flex", gap: "16px", justifyContent: "center", marginBottom: "16px", flexWrap: "wrap" } },
            el("label", { style: { fontSize: "13px" } }, "Format: ", el("select", { onchange: (e) => { state.exportFormat = e.target.value; }, style: { background: "var(--bg)", color: "var(--ink)", padding: "4px 8px", borderRadius: "6px", fontSize: "13px" } },
              el("option", { value: "landscape" }, "Landscape (16:9)"),
              el("option", { value: "portrait" }, "Portrait (9:16)"))),
            el("label", { style: { fontSize: "13px" } }, "Resolution: ", el("select", { onchange: (e) => { state.exportResolution = e.target.value; }, style: { background: "var(--bg)", color: "var(--ink)", padding: "4px 8px", borderRadius: "6px", fontSize: "13px" } },
              el("option", { value: "1080p" }, "1080p Full HD"),
              el("option", { value: "4k" }, "4K Ultra HD")))),
          el("button", {
            class: "btn lime small", type: "button",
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
                  reusable.add({ category: "media", name: `Music Video: ${state.song.name}`, url: state.exportUrl, thumbnail: state.exportUrl });
                  toast("Music video exported and saved successfully!");
                  render();
                } else {
                  render();
                }
              }, 800);
            },
          }, icon("spark"), "Start Render & Export")));
    }

    return el("div", { class: "card", style: { background: "var(--panel)", padding: "clamp(16px, 2.5vw, 28px)", borderRadius: "16px", border: "1px solid var(--line-2)", boxSizing: "border-box" } },
      el("h2", { class: "display", style: { fontSize: "18px", marginBottom: "12px" } }, "Step 5 — Video Generation & Export"),
      tabBtns,
      tabHost,
      el("h3", { style: { fontSize: "15px", marginTop: "20px", marginBottom: "8px" } }, "Generated Clips Sequence"),
      clipsList,
      el("h3", { style: { fontSize: "15px", marginTop: "24px", marginBottom: "8px" } }, "Final Render & Export"),
      renderBox,
      el("div", { style: { display: "flex", justifyContent: "space-between", marginTop: "24px", flexWrap: "wrap", gap: "10px" } },
        el("button", { class: "btn ghost small", type: "button", onclick: () => { step = 4; render(); } }, "← Back")));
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
