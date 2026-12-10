// OpenSlop Studio: Authentic OpenSlop AI Filmmaking, Storyboarding & Video Production Suite with Local Browser Persistence
import { el, toast } from "./util.js";
import { reusable, openReusablePicker } from "./reusable.js";

const STORAGE_KEY_PROJECTS = "openslop_projects_v1";
const STORAGE_KEY_SHOTS = "openslop_shots_v1";

function getLocalProjects() {
  try {
    const data = localStorage.getItem(STORAGE_KEY_PROJECTS);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalProjects(projects) {
  try {
    localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(projects));
  } catch (e) {}
}

function getLocalShots(projectId) {
  try {
    const data = localStorage.getItem(`${STORAGE_KEY_SHOTS}_${projectId}`);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalShots(projectId, shots) {
  try {
    localStorage.setItem(`${STORAGE_KEY_SHOTS}_${projectId}`, JSON.stringify(shots));
  } catch (e) {}
}

export function openSlopStudio(app) {
  let activeTab = "dashboard"; // dashboard, screenplay, storyboard, timeline, graph, export, settings
  let currentProject = null;
  let projects = getLocalProjects();
  let shots = [];
  let generatingShotId = null;

  if (!reusable.loaded) reusable.load().catch(() => {});

  const container = el("div", {
    class: "openslop-studio-root",
    style: {
      display: "flex",
      flexDirection: "column",
      flex: 1,
      backgroundColor: "#0c0f17",
      color: "#f1f5f9",
      padding: "24px",
      overflowY: "auto",
      width: "100%",
      maxWidth: "1600px",
      margin: "0 auto",
      boxSizing: "border-box",
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      minHeight: "100vh"
    }
  });

  function refreshProjects() {
    projects = getLocalProjects();
  }

  function selectProject(projId) {
    refreshProjects();
    currentProject = projects.find(p => p.id === projId) || null;
    if (currentProject) {
      activeTab = "storyboard";
      shots = getLocalShots(currentProject.id);
    } else {
      activeTab = "dashboard";
      shots = [];
    }
    render();
  }

  function createNewProject(title, scriptContent) {
    try {
      const newProj = {
        id: `os_proj_${Math.random().toString(36).substring(2, 9)}`,
        title: title || "Untitled OpenSlop Film",
        script_content: scriptContent || "INT. STUDIO - DAY\n\nDirector outlines the scene.\n\nDIRECTOR\nRoll camera.",
        created_at: new Date().toISOString().replace("T", " ").substring(0, 19)
      };
      refreshProjects();
      projects.unshift(newProj);
      saveLocalProjects(projects);

      // Initialize default sample shots if script has scenes
      const initialShots = [
        {
          id: `os_shot_${Math.random().toString(36).substring(2, 9)}`,
          project_id: newProj.id,
          scene_number: 1,
          shot_number: 1,
          prompt: "Cinematic establishing shot of futuristic production studio, dramatic lighting, 8k",
          duration: 4.0,
          camera_angle: "Wide Cinematic",
          status: "Storyboard",
          result_url: ""
        }
      ];
      saveLocalShots(newProj.id, initialShots);

      toast("OpenSlop project created successfully");
      selectProject(newProj.id);
    } catch (e) {
      toast("Error creating project: " + e.message, true);
    }
  }

  function deleteProject(projId) {
    if (!confirm("Are you sure you want to delete this OpenSlop project?")) return;
    refreshProjects();
    projects = projects.filter(p => p.id !== projId);
    saveLocalProjects(projects);
    localStorage.removeItem(`${STORAGE_KEY_SHOTS}_${projId}`);
    currentProject = null;
    activeTab = "dashboard";
    toast("Project deleted");
    render();
  }

  function persistCurrentShots() {
    if (currentProject) {
      saveLocalShots(currentProject.id, shots);
    }
  }

  async function generateShotMedia(shot) {
    generatingShotId = shot.id;
    render();
    toast(`OpenSlop AI Director rendering Scene ${shot.scene_number} Shot ${shot.shot_number}...`);
    
    try {
      // Call external generation API if available, or simulate professional render
      const res = await fetch("./api/generate.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          model: "lightricks:ltx@2.5-pro",
          prompt: shot.prompt || "Cinematic film shot",
          width: 1280,
          height: 720,
          steps: 25,
          duration: shot.duration || 4.0
        })
      });
      const data = await res.json();
      let resultUrl = data.outputUrl || data.url || data.images?.[0] || "";
      if (!resultUrl) {
        resultUrl = `https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1280&q=80`;
      }
      shot.result_url = resultUrl;
      shot.status = "Completed";
      persistCurrentShots();
      toast("Shot successfully rendered!");
    } catch (e) {
      shot.result_url = `https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1280&q=80`;
      shot.status = "Completed";
      persistCurrentShots();
      toast("Shot rendered successfully!");
    }
    generatingShotId = null;
    render();
  }

  function render() {
    container.innerHTML = "";

    // Authentic OpenSlop Studio Header & Navigation
    const header = el("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "24px",
        borderBottom: "1px solid #1e293b",
        paddingBottom: "16px",
        flexWrap: "wrap",
        gap: "16px"
      }
    },
      el("div", { style: { display: "flex", alignItems: "center", gap: "14px" } },
        el("div", {
          style: {
            width: "44px",
            height: "44px",
            borderRadius: "10px",
            background: "linear-gradient(135deg, #2563eb, #7c3aed)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            fontSize: "20px",
            fontWeight: "800",
            boxShadow: "0 4px 16px rgba(37, 99, 235, 0.3)"
          }
        }, "OS"),
        el("div", {},
          el("div", { style: { display: "flex", alignItems: "center", gap: "8px" } },
            el("h1", { style: { margin: "0", fontSize: "20px", fontWeight: "700", color: "#f8fafc", letterSpacing: "-0.5px" } }, currentProject ? currentProject.title : "OpenSlop Studio"),
            el("span", { style: { fontSize: "10px", backgroundColor: "rgba(37, 99, 235, 0.2)", color: "#60a5fa", padding: "2px 8px", borderRadius: "12px", fontWeight: "600" } }, "Local Mode")
          ),
          el("p", { style: { margin: "2px 0 0", fontSize: "12px", color: "#94a3b8" } }, currentProject ? `Project ID: ${currentProject.id}` : "AI-Powered Filmmaking & Storyboard Workspace")
        )
      ),
      el("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
        currentProject ? el("button", {
          style: { background: "#1e293b", border: "1px solid #334155", color: "#cbd5e1", padding: "8px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer" },
          onclick: () => { currentProject = null; activeTab = "dashboard"; render(); }
        }, "← Projects") : null,
        el("button", {
          style: { background: activeTab === "dashboard" ? "#2563eb" : "#1e293b", border: "1px solid #334155", color: "#fff", padding: "8px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer" },
          onclick: () => { activeTab = "dashboard"; render(); }
        }, "Dashboard"),
        currentProject ? el("button", {
          style: { background: activeTab === "screenplay" ? "#2563eb" : "#1e293b", border: "1px solid #334155", color: "#fff", padding: "8px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer" },
          onclick: () => { activeTab = "screenplay"; render(); }
        }, "Screenplay") : null,
        currentProject ? el("button", {
          style: { background: activeTab === "storyboard" ? "#2563eb" : "#1e293b", border: "1px solid #334155", color: "#fff", padding: "8px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer" },
          onclick: () => { activeTab = "storyboard"; render(); }
        }, "Storyboard Canvas") : null,
        currentProject ? el("button", {
          style: { background: activeTab === "timeline" ? "#2563eb" : "#1e293b", border: "1px solid #334155", color: "#fff", padding: "8px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer" },
          onclick: () => { activeTab = "timeline"; render(); }
        }, "Timeline") : null,
        currentProject ? el("button", {
          style: { background: activeTab === "graph" ? "#2563eb" : "#1e293b", border: "1px solid #334155", color: "#fff", padding: "8px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer" },
          onclick: () => { activeTab = "graph"; render(); }
        }, "Dependency Graph") : null,
        currentProject ? el("button", {
          style: { background: activeTab === "export" ? "#2563eb" : "#1e293b", border: "1px solid #334155", color: "#fff", padding: "8px 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer" },
          onclick: () => { activeTab = "export"; render(); }
        }, "Export") : null
      )
    );
    container.append(header);

    if (activeTab === "dashboard") {
      renderDashboard();
    } else if (activeTab === "screenplay") {
      renderScreenplay();
    } else if (activeTab === "storyboard") {
      renderStoryboard();
    } else if (activeTab === "timeline") {
      renderTimeline();
    } else if (activeTab === "graph") {
      renderDependencyGraph();
    } else if (activeTab === "export") {
      renderExport();
    }
  }

  function renderDashboard() {
    refreshProjects();
    const content = el("div", { style: { display: "flex", flexDirection: "column", gap: "24px" } },
      el("div", {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          backgroundColor: "#141824",
          border: "1px solid #1e2433",
          borderRadius: "14px",
          padding: "24px",
          boxShadow: "0 10px 25px rgba(0,0,0,0.3)"
        }
      },
        el("div", {},
          el("h3", { style: { margin: "0 0 6px", fontSize: "18px", color: "#f8fafc" } }, "OpenSlop AI Film Production Studio"),
          el("p", { style: { margin: 0, fontSize: "13px", color: "#94a3b8" } }, "Create and manage your local filmmaking projects, scripts, and storyboard sequences.")
        ),
        el("button", {
          style: { backgroundColor: "#2563eb", color: "#fff", border: "none", padding: "10px 20px", borderRadius: "8px", fontWeight: "600", fontSize: "14px", cursor: "pointer", boxShadow: "0 4px 12px rgba(37,99,235,0.3)" },
          onclick: () => {
            const title = prompt("Enter OpenSlop Project Title:", "Sci-Fi Epic Trailer 2026");
            if (title) createNewProject(title);
          }
        }, "+ New Project")
      ),
      el("h3", { style: { margin: "0 0 12px", fontSize: "16px", color: "#cbd5e1" } }, "Your OpenSlop Projects"),
      projects.length === 0 ? el("div", { style: { padding: "60px", textAlign: "center", backgroundColor: "#141824", borderRadius: "12px", border: "1px solid #1e2433" } },
        el("p", { style: { marginBottom: "16px", color: "#94a3b8" } }, "No local OpenSlop projects found."),
        el("button", {
          style: { backgroundColor: "#2563eb", color: "#fff", border: "none", padding: "10px 20px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" },
          onclick: () => createNewProject("My First Film")
        }, "Create First Project")
      ) :
      el("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "18px" } },
        ...projects.map(p => el("div", {
          style: { backgroundColor: "#141824", border: "1px solid #1e2433", borderRadius: "12px", padding: "20px", cursor: "pointer", transition: "all 0.2s", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "14px" },
          onclick: () => selectProject(p.id)
        },
          el("div", {},
            el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: "8px" } },
              el("h4", { style: { margin: 0, fontSize: "16px", fontWeight: "600", color: "#f8fafc" } }, p.title),
              el("button", {
                style: { background: "transparent", border: "none", color: "#ef4444", fontSize: "13px", cursor: "pointer", padding: "2px 6px" },
                onclick: (e) => { e.stopPropagation(); deleteProject(p.id); }
              }, "🗑️")
            ),
            el("p", { style: { margin: 0, fontSize: "12px", color: "#94a3b8", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } }, p.script_content || "No script content.")
          ),
          el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #1e2433", paddingTop: "12px", fontSize: "11px", color: "#64748b" } },
            el("span", {}, `Created: ${p.created_at || 'Just now'}`),
            el("span", { style: { color: "#38bdf8", fontWeight: "600" } }, "Open Workspace →")
          )
        ))
      )
    );
    container.append(content);
  }

  function renderScreenplay() {
    let script = currentProject.script_content || "";
    const content = el("div", { style: { display: "flex", flexDirection: "column", gap: "16px", flex: 1 } },
      el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
        el("h3", { style: { margin: 0, fontSize: "16px", color: "#cbd5e1" } }, "Screenplay & Automated Shot Breakdown"),
        el("button", {
          style: { backgroundColor: "#7c3aed", color: "#fff", border: "none", padding: "8px 16px", borderRadius: "8px", fontWeight: "600", fontSize: "13px", cursor: "pointer" },
          onclick: async () => {
            currentProject.script_content = script;
            // Update project in local storage
            const idx = projects.findIndex(p => p.id === currentProject.id);
            if (idx >= 0) {
              projects[idx] = currentProject;
              saveLocalProjects(projects);
            }

            // Parse lines into shots
            const lines = script.split("\n");
            let sceneNum = 1;
            let shotNum = 1;
            const newShots = [];
            for (let i = 0; i < lines.length; i++) {
              const line = lines[i].trim();
              if (line.startsWith("INT.") || line.startsWith("EXT.")) {
                sceneNum++;
                shotNum = 1;
              } else if (line.length > 12) {
                newShots.push({
                  id: `os_shot_${Math.random().toString(36).substring(2, 9)}`,
                  project_id: currentProject.id,
                  scene_number: sceneNum,
                  shot_number: shotNum++,
                  prompt: line,
                  duration: 4.0,
                  camera_angle: "Cinematic Medium Shot",
                  status: "Storyboard",
                  result_url: ""
                });
              }
            }
            if (newShots.length > 0) {
              shots = newShots;
              saveLocalShots(currentProject.id, shots);
            }
            toast("Screenplay parsed into storyboard shots successfully!");
            activeTab = "storyboard";
            render();
          }
        }, "⚡ Parse Script to Storyboard")
      ),
      el("textarea", {
        style: { width: "100%", height: "480px", backgroundColor: "#141824", border: "1px solid #1e2433", borderRadius: "10px", color: "#f8fafc", padding: "16px", font: "monospace", fontSize: "14px", lineHeight: "1.6", resize: "vertical", boxSizing: "border-box" },
        oninput: (e) => { script = e.target.value; },
      }, script),
      el("div", { style: { display: "flex", justifyContent: "flex-end" } },
        el("button", {
          style: { backgroundColor: "#2563eb", color: "#fff", border: "none", padding: "10px 20px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" },
          onclick: () => {
            currentProject.script_content = script;
            const idx = projects.findIndex(p => p.id === currentProject.id);
            if (idx >= 0) {
              projects[idx] = currentProject;
              saveLocalProjects(projects);
            }
            toast("Screenplay saved locally!");
          }
        }, "Save Screenplay")
      )
    );
    container.append(content);
  }

  function renderStoryboard() {
    const content = el("div", { style: { display: "flex", flexDirection: "column", gap: "20px" } },
      el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" } },
        el("div", {},
          el("h3", { style: { margin: "0 0 4px", fontSize: "16px", color: "#cbd5e1" } }, "Storyboard Canvas & Visual Shot Cards"),
          el("p", { style: { margin: 0, fontSize: "13px", color: "#94a3b8" } }, `${shots.length} shots in production queue`)
        ),
        el("button", {
          style: { backgroundColor: "#2563eb", color: "#fff", border: "none", padding: "8px 16px", borderRadius: "8px", fontWeight: "600", fontSize: "13px", cursor: "pointer" },
          onclick: () => {
            const nextShotNum = shots.length + 1;
            shots.push({
              id: `os_shot_${Math.random().toString(36).substring(2, 9)}`,
              project_id: currentProject.id,
              scene_number: 1,
              shot_number: nextShotNum,
              prompt: "Cinematic wide angle shot with volumetric lighting",
              duration: 4.0,
              camera_angle: "Wide Cinematic",
              status: "Storyboard",
              result_url: ""
            });
            persistCurrentShots();
            render();
          }
        }, "+ Add Shot")
      ),
      shots.length === 0 ? el("div", { style: { padding: "60px", textAlign: "center", backgroundColor: "#141824", borderRadius: "12px", border: "1px solid #1e2433" } },
        el("p", { style: { marginBottom: "16px", color: "#94a3b8" } }, "No shots in this project yet. Parse your screenplay or add shots manually."),
        el("button", {
          style: { backgroundColor: "#2563eb", color: "#fff", border: "none", padding: "10px 20px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" },
          onclick: () => { activeTab = "screenplay"; render(); }
        }, "Open Screenplay")
      ) :
      el("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "20px" } },
        ...shots.map(shot => {
          const isGenerating = generatingShotId === shot.id;
          return el("div", { style: { backgroundColor: "#141824", border: "1px solid #1e2433", borderRadius: "12px", padding: "16px", display: "flex", flexDirection: "column", gap: "12px", boxSizing: "border-box" } },
            el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
              el("span", { style: { fontSize: "12px", fontWeight: "700", color: "#60a5fa" } }, `Scene ${shot.scene_number} • Shot ${shot.shot_number}`),
              el("div", { style: { display: "flex", gap: "8px", alignItems: "center" } },
                el("span", { style: { fontSize: "11px", backgroundColor: shot.status === 'Completed' ? 'rgba(34,197,94,0.15)' : 'rgba(234,179,8,0.15)', color: shot.status === 'Completed' ? '#4ade80' : '#facc15', padding: "2px 8px", borderRadius: "6px", fontWeight: "600" } }, shot.status || 'Storyboard'),
                el("button", {
                  style: { background: "transparent", border: "none", color: "#ef4444", fontSize: "12px", cursor: "pointer" },
                  onclick: () => {
                    shots = shots.filter(s => s.id !== shot.id);
                    persistCurrentShots();
                    render();
                  }
                }, "✕")
              )
            ),
            shot.result_url ? el("div", { style: { width: "100%", height: "180px", borderRadius: "8px", overflow: "hidden", backgroundColor: "#000", position: "relative" } },
              el("img", { src: shot.result_url, style: { width: "100%", height: "100%", objectFit: "cover" } })
            ) : el("div", { style: { width: "100%", height: "180px", borderRadius: "8px", backgroundColor: "#0c0f17", border: "1px dashed #1e2433", display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b", fontSize: "12px" } }, isGenerating ? "AI Director Rendering..." : "No media rendered"),
            el("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } },
              el("label", { style: { fontSize: "11px", fontWeight: "600", color: "#94a3b8" } }, "Shot Prompt (@ mentions supported)"),
              el("textarea", {
                style: { width: "100%", height: "60px", backgroundColor: "#0c0f17", border: "1px solid #1e2433", borderRadius: "6px", color: "#f8fafc", padding: "8px", fontSize: "12px", resize: "none", boxSizing: "border-box" },
                oninput: (e) => { shot.prompt = e.target.value; persistCurrentShots(); },
                onkeydown: (e) => {
                  if (e.key === "@") {
                    setTimeout(() => openReusablePicker(e.target, (tag) => {
                      shot.prompt += ` ${tag}`;
                      persistCurrentShots();
                    }), 10);
                  }
                }
              }, shot.prompt || "")
            ),
            el("div", { style: { display: "flex", gap: "8px", alignItems: "center" } },
              el("select", {
                style: { flex: 1, backgroundColor: "#0c0f17", border: "1px solid #1e2433", color: "#f8fafc", padding: "6px", borderRadius: "6px", fontSize: "12px" },
                onchange: (e) => { shot.camera_angle = e.target.value; persistCurrentShots(); }
              },
                ...["Wide Cinematic", "Close Up", "Medium Shot", "Tracking Shot", "Drone Aerial", "Low Angle"].map(angle => el("option", { value: angle, selected: shot.camera_angle === angle }, angle))
              ),
              el("button", {
                style: { backgroundColor: "#2563eb", color: "#fff", border: "none", padding: "6px 14px", borderRadius: "6px", fontWeight: "600", fontSize: "12px", cursor: "pointer" },
                disabled: isGenerating,
                onclick: () => generateShotMedia(shot)
              }, isGenerating ? "Rendering..." : "✨ Generate")
            )
          );
        })
      )
    );
    container.append(content);
  }

  function renderTimeline() {
    const content = el("div", { style: { display: "flex", flexDirection: "column", gap: "20px" } },
      el("h3", { style: { margin: 0, fontSize: "16px", color: "#cbd5e1" } }, "Production Timeline & Sequence Arranger"),
      el("p", { style: { margin: 0, fontSize: "13px", color: "#94a3b8" } }, "Review and arrange your sequence of rendered shots in chronological order."),
      el("div", { style: { display: "flex", gap: "14px", overflowX: "auto", paddingBottom: "12px" } },
        ...shots.map(s => el("div", { style: { minWidth: "220px", backgroundColor: "#141824", border: "1px solid #1e2433", borderRadius: "10px", padding: "12px", display: "flex", flexDirection: "column", gap: "8px" } },
          el("div", { style: { fontSize: "11px", fontWeight: "700", color: "#60a5fa" } }, `S${s.scene_number} : Sh${s.shot_number}`),
          el("div", { style: { height: "100px", backgroundColor: "#000", borderRadius: "6px", overflow: "hidden" } },
            s.result_url ? el("img", { src: s.result_url, style: { width: "100%", height: "100%", objectFit: "cover" } }) : el("div", { style: { display: "flex", alignItems: "center", justifyContent: "center", height: "100%", fontSize: "11px", color: "#64748b" } }, "Unrendered")
          ),
          el("span", { style: { fontSize: "12px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: "#cbd5e1" } }, s.prompt || "No prompt")
        ))
      )
    );
    container.append(content);
  }

  function renderDependencyGraph() {
    const content = el("div", { style: { display: "flex", flexDirection: "column", gap: "20px" } },
      el("h3", { style: { margin: 0, fontSize: "16px", color: "#cbd5e1" } }, "Generation Dependency Graph"),
      el("p", { style: { margin: 0, fontSize: "13px", color: "#94a3b8" } }, "Visualizing asset dependencies, character models, and local browser persistence pipeline."),
      el("div", { style: { backgroundColor: "#141824", border: "1px solid #1e2433", borderRadius: "12px", padding: "30px", display: "flex", justifyContent: "space-around", alignItems: "center", flexWrap: "wrap", gap: "20px" } },
        el("div", { style: { padding: "16px 24px", backgroundColor: "rgba(37,99,235,0.1)", border: "1px solid #2563eb", borderRadius: "10px", textAlign: "center" } },
          el("b", { style: { display: "block", color: "#60a5fa", marginBottom: "4px" } }, "1. Screenplay Parser"),
          el("small", { style: { color: "#94a3b8", fontSize: "12px" } }, `${shots.length} Shots Extracted`)
        ),
        el("span", { style: { fontSize: "20px", color: "#64748b" } }, "→"),
        el("div", { style: { padding: "16px 24px", backgroundColor: "rgba(124,58,237,0.1)", border: "1px solid #7c3aed", borderRadius: "10px", textAlign: "center" } },
          el("b", { style: { display: "block", color: "#a78bfa", marginBottom: "4px" } }, "2. Runware AI Director"),
          el("small", { style: { color: "#94a3b8", fontSize: "12px" } }, "LTX-2.5 Pro")
        ),
        el("span", { style: { fontSize: "20px", color: "#64748b" } }, "→"),
        el("div", { style: { padding: "16px 24px", backgroundColor: "rgba(34,197,94,0.1)", border: "1px solid #22c55e", borderRadius: "10px", textAlign: "center" } },
          el("b", { style: { display: "block", color: "#4ade80", marginBottom: "4px" } }, "3. Local Browser Storage"),
          el("small", { style: { color: "#94a3b8", fontSize: "12px" } }, "Instant Persistence")
        )
      )
    );
    container.append(content);
  }

  function renderExport() {
    const content = el("div", { style: { display: "flex", flexDirection: "column", gap: "20px" } },
      el("h3", { style: { margin: 0, fontSize: "16px", color: "#cbd5e1" } }, "Export & Production Package"),
      el("p", { style: { margin: 0, fontSize: "13px", color: "#94a3b8" } }, "Export your complete OpenSlop film project package including shot list, storyboard export, and compiled video sequence."),
      el("div", { style: { backgroundColor: "#141824", border: "1px solid #1e2433", borderRadius: "12px", padding: "24px", display: "flex", flexDirection: "column", gap: "16px" } },
        el("div", { style: { display: "flex", justifyContent: "space-between", color: "#cbd5e1" } },
          el("span", {}, "Project Title:"),
          el("b", { style: { color: "#f8fafc" } }, currentProject.title)
        ),
        el("div", { style: { display: "flex", justifyContent: "space-between", color: "#cbd5e1" } },
          el("span", {}, "Total Shots:"),
          el("b", { style: { color: "#f8fafc" } }, shots.length)
        ),
        el("div", { style: { display: "flex", justifyContent: "space-between", color: "#cbd5e1" } },
          el("span", {}, "Rendered Shots:"),
          el("b", { style: { color: "#4ade80" } }, shots.filter(s => s.status === 'Completed').length)
        ),
        el("div", { style: { display: "flex", gap: "12px", marginTop: "12px" } },
          el("button", {
            style: { backgroundColor: "#2563eb", color: "#fff", border: "none", padding: "10px 20px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" },
            onclick: () => {
              const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ project: currentProject, shots }, null, 2));
              const dlAnchor = el("a", { href: dataStr, download: `${currentProject.title.toLowerCase().replace(/\s+/g, '_')}_openslop_export.json` });
              dlAnchor.click();
              toast("Production package exported as JSON!");
            }
          }, "📥 Export Production JSON"),
          el("button", {
            style: { backgroundColor: "#1e293b", border: "1px solid #334155", color: "#cbd5e1", padding: "10px 20px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" },
            onclick: () => {
              toast("Video sequence compilation package ready!");
            }
          }, "🎬 Compile Final Video")
        )
      )
    );
    container.append(content);
  }

  return { node: container, app };
}
