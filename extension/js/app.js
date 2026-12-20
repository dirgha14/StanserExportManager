(function () {
  var fs = require("fs");
  var path = require("path");
  var os = require("os");

  var cs = new CSInterface();
  var rawEnv = (typeof window.__adobe_cep__ !== "undefined" && typeof window.__adobe_cep__.getHostEnvironment === "function")
    ? window.__adobe_cep__.getHostEnvironment()
    : (cs.hostEnvironment || (typeof cs.getHostEnvironment === "function" ? cs.getHostEnvironment() : null));
  var hostEnv = rawEnv;
  if (typeof hostEnv === "string") {
    try { hostEnv = JSON.parse(hostEnv); } catch (e) { hostEnv = null; }
  }
  var hostApp = (hostEnv && (hostEnv.appName || hostEnv.appId)) || "";
  var isAE = /aeft|after\s*effects|afterfx/i.test(String(hostApp));
  var termSeq = isAE ? "Composition" : "Sequence";
  var termSeqLower = isAE ? "composition" : "sequence";
  var termProjExt = isAE ? ".aep" : ".prproj";

  function applyHostBadge() {
    var hostBadgeEl = document.getElementById("hostBadge");
    if (hostBadgeEl) {
      hostBadgeEl.textContent = isAE ? "AE" : "PR";
      hostBadgeEl.title = isAE ? "Adobe After Effects (AEFT)" : "Adobe Premiere Pro (PPRO)";
      hostBadgeEl.style.background = isAE ? "rgba(153,153,255,0.22)" : "rgba(234,119,255,0.18)";
      hostBadgeEl.style.color = isAE ? "#b8b8ff" : "#ea9eff";
    }
  }
  var syncCompactTokenEditorFromInput = null;
  var refreshCompactTokenEditorsForHost = null;
  function applyHostUI() {
    applyHostBadge();
    var directBtn = document.getElementById("btnDirectMode") || document.querySelector('#modeToggle .toggle-btn[data-val="premiere"]');
    if (directBtn) directBtn.textContent = isAE ? "Direct After Effects" : "Direct Premiere";

    var waSelect = document.getElementById("workAreaSelect");
    var optInOut = document.getElementById("optWorkAreaInOut") || (waSelect && waSelect.querySelector('option[value="1"]'));
    var optEntire = document.getElementById("optWorkAreaEntire") || (waSelect && waSelect.querySelector('option[value="0"]'));
    if (optInOut) optInOut.style.display = isAE ? "none" : "";
    if (optEntire) optEntire.textContent = isAE ? "Length of Comp" : "Entire Sequence";
    if (isAE && waSelect) {
      var aeWa = (typeof config !== "undefined" && config && config.aeWorkArea !== undefined) ? config.aeWorkArea : 0;
      waSelect.value = String(aeWa === 1 ? 0 : aeWa);
    }

    var eprGroup = document.getElementById("presetEprGroup");
    if (eprGroup) eprGroup.classList.toggle("hidden", isAE);
    var aeGroup = document.getElementById("aeOutputModuleGroup");
    if (aeGroup) aeGroup.classList.toggle("hidden", !isAE);

    var hintGlobal = document.getElementById("hintGlobalRelPath");
    if (hintGlobal) {
      hintGlobal.innerHTML = "Gunakan <b>..</b> untuk naik 1 folder dari lokasi " + termProjExt + ". Kosongkan untuk folder yang sama dengan " + termProjExt + ".";
    }

    document.querySelectorAll(".ae-only").forEach(function (el) {
      el.classList.toggle("hidden", !isAE);
    });
    if (typeof updateAEGlobalBarVisibility === "function") {
      updateAEGlobalBarVisibility();
    }
    if (typeof refreshCompactTokenEditorsForHost === "function") {
      refreshCompactTokenEditorsForHost();
    }
  }
  applyHostUI();

  var BUILTIN_AE_PRESETS = [
    {
      id: "def_ae_h_264_match_render_settings_5_mbps",
      name: "H.264 - Match Render Settings - 5 Mbps",
      category: "Default",
      ext: ".mp4",
      template: "{seq}",
      relPath: "",
      pinned: false,
      isBuiltIn: true,
      aeOutputModule: "H.264 - Match Render Settings - 5 Mbps"
    },
    {
      id: "def_ae_h_264_match_render_settings_15_mbps",
      name: "H.264 - Match Render Settings - 15 Mbps",
      category: "Default",
      ext: ".mp4",
      template: "{seq}",
      relPath: "",
      pinned: false,
      isBuiltIn: true,
      aeOutputModule: "H.264 - Match Render Settings - 15 Mbps"
    },
    {
      id: "def_ae_high_quality",
      name: "High Quality",
      category: "Default",
      ext: ".mov",
      template: "{seq}",
      relPath: "",
      pinned: false,
      isBuiltIn: true,
      aeOutputModule: "High Quality"
    },
    {
      id: "def_ae_high_quality_with_alpha",
      name: "High Quality with Alpha",
      category: "Default",
      ext: ".mov",
      template: "{seq}",
      relPath: "",
      pinned: false,
      isBuiltIn: true,
      aeOutputModule: "High Quality with Alpha"
    }
  ];

  var BUILTIN_AE_RENDERPASS_PRESETS = [
    { id: "def_ae_rp_output", name: "OUTPUT", category: "Output", ext: ".mov", template: "{seq}", relPath: "../../06. COMPOSITE FOOTAGE/COMPOSITION/_OUTPUT", aeOutputModule: "MOV 4444", script: "RenderPass/_modular/renderpass_output.jsx" },
    { id: "def_ae_rp_pisahan", name: "PISAHAN", category: "Output", ext: ".mov", template: "{seq}", relPath: "../../06. COMPOSITE FOOTAGE/COMPOSITION/_OUTPUT", aeOutputModule: "MOV RGBA", script: "RenderPass/_modular/renderpass_pisahan.jsx" },
    { id: "def_ae_rp_wip", name: "WIP", category: "Work in Progress", ext: ".mp4", template: "{seq}", relPath: "../../00. OUTPUTS/3. ONLINE/PREVIEW WIP", aeOutputModule: "H.264 - Match Render Settings - 40 Mbps", script: "RenderPass/_modular/renderpass_wip.jsx" },
    { id: "def_ae_rp_wip_still", name: "WIP STILL", category: "Work in Progress", ext: ".png", template: "{seq}", relPath: "../../00. OUTPUTS/3. ONLINE/PREVIEW WIP", aeOutputModule: "Still PNG", script: "RenderPass/_modular/renderpass_wip_still.jsx" },
    { id: "def_ae_rp_prerender_nama", name: "Prerender (Nama)", category: "Render ke Folder Nama", ext: ".mov", template: "{seq}", relPath: "", aeOutputModule: "MOV 4444", script: "RenderPass/prerender_nama.jsx" },
    { id: "def_ae_rp_video", name: "VIDEO", category: "Pre-render", ext: ".mov", template: "{seq}", relPath: "../../06. COMPOSITE FOOTAGE/COMPOSITION/PRERENDER", aeOutputModule: "MOV 4444", script: "RenderPass/_modular/renderpass_prerender_video.jsx" },
    { id: "def_ae_rp_rgba", name: "RGBA", category: "Pre-render", ext: ".mov", template: "{seq}", relPath: "../../06. COMPOSITE FOOTAGE/COMPOSITION/PRERENDER", aeOutputModule: "MOV RGBA", script: "RenderPass/_modular/renderpass_prerender_rgba.jsx" },
    { id: "def_ae_rp_still", name: "STILL", category: "Pre-render", ext: ".png", template: "{seq}", relPath: "../../06. COMPOSITE FOOTAGE/COMPOSITION/PRERENDER", aeOutputModule: "Still PNG", script: "RenderPass/prerender_still.jsx" },
    { id: "def_ae_rp_matte", name: "MATTE", category: "Pre-render", ext: ".mp4", template: "{seq}_matte", relPath: "../../06. COMPOSITE FOOTAGE/COMPOSITION/PRERENDER", aeOutputModule: "H.264 - Match Render Settings - 40 Mbps", script: "RenderPass/_modular/renderpass_prerender_matte.jsx" },
    { id: "def_ae_rp_psd", name: "PSD", category: "Photoshop", ext: ".psd", template: "{seq}", relPath: "", aeOutputModule: "Still PSD", script: "RenderPass/PSD.jsx" },
    { id: "def_ae_rp_png", name: "PNG", category: "Photoshop", ext: ".png", template: "{seq}", relPath: "", aeOutputModule: "Still PNG", script: "RenderPass/PNG STILL.jsx" },
    { id: "def_ae_rp_grad_comp", name: "GRAD COMP", category: "Grading Compose", ext: ".mov", template: "{seq}_tgc", relPath: "../../06. COMPOSITE FOOTAGE/COMPOSITION/TO_GRAD_COMP", aeOutputModule: "MOV 4444", script: "RenderPass/_modular/renderpass_to_gradcomp.jsx" },
    { id: "def_ae_rp_bkd", name: "BKD", category: "Baked Online", ext: ".mov", template: "{seq}", relPath: "../../13. BAKED ONLINE", aeOutputModule: "MOV 4444", script: "RenderPass/_modular/renderpass_bkd.jsx" },
    { id: "def_ae_rp_video_to_ai", name: "VIDEO TO AI", category: "Render AI", ext: ".mp4", template: "{seq}", relPath: "", aeOutputModule: "H.264 - Match Render Settings - 40 Mbps", script: "RenderPass/VIDEO_TO_AI.jsx" },
    { id: "def_ae_rp_image_to_ai", name: "IMAGE TO AI", category: "Render AI", ext: ".png", template: "{seq}", relPath: "", aeOutputModule: "Still PNG", script: "RenderPass/IMAGE_TO_AI.jsx" }
  ];

  function _normAeTemplateName(s) {
    return String(s || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function _resolveAeTemplateFromList(targetName, outputModules) {
    if (!Array.isArray(outputModules) || !outputModules.length) return targetName;
    if (outputModules.indexOf(targetName) !== -1) return targetName;
    var normTarget = _normAeTemplateName(targetName);
    for (var i = 0; i < outputModules.length; i++) {
      if (_normAeTemplateName(outputModules[i]) === normTarget) {
        return outputModules[i];
      }
    }
    return targetName;
  }

  function syncBuiltInAEPresets(outputModules, shouldRender) {
    if (!isAE || typeof config === "undefined" || !config) return;
    if (!Array.isArray(config.presets)) config.presets = [];
    var changed = false;

    var canonicalDefIds = {};
    BUILTIN_AE_PRESETS.forEach(function (bp) { canonicalDefIds[bp.id] = true; });
    BUILTIN_AE_RENDERPASS_PRESETS.forEach(function (rp) { canonicalDefIds[rp.id] = true; });

    var beforeLen = config.presets.length;
    config.presets = config.presets.filter(function (p) {
      var pid = String(p.id || "");
      if (pid === "def_ae_lossless" || pid === "def_ae_lossless_with_alpha" || pid.indexOf("def_ae_adv_") === 0) {
        return false;
      }
      if (pid.indexOf("def_ae_") === 0 && !canonicalDefIds[pid]) {
        return false;
      }
      return true;
    });
    if (config.presets.length !== beforeLen) changed = true;

    BUILTIN_AE_PRESETS.forEach(function (bp) {
      var resolvedOm = _resolveAeTemplateFromList(bp.aeOutputModule, outputModules);
      var existing = config.presets.find(function (p) { return p.id === bp.id; });
      if (!existing) {
        config.presets.push({
          id: bp.id,
          name: bp.name,
          category: bp.category,
          color: "",
          pinned: false,
          isBuiltIn: true,
          eprPath: "",
          aeOutputModule: resolvedOm,
          ext: bp.ext,
          template: bp.template,
          relPath: bp.relPath
        });
        changed = true;
      } else {
        if (
          !existing.isBuiltIn ||
          existing.isDefault ||
          existing.name !== bp.name ||
          existing.category !== bp.category ||
          existing.ext !== bp.ext ||
          existing.aeOutputModule !== resolvedOm
        ) {
          existing.isBuiltIn = true;
          delete existing.isDefault;
          existing.name = bp.name;
          existing.category = bp.category;
          existing.ext = bp.ext;
          existing.aeOutputModule = resolvedOm;
          changed = true;
        }
      }
    });

    BUILTIN_AE_RENDERPASS_PRESETS.forEach(function (rp) {
      var existingRp = config.presets.find(function (p) { return p.id === rp.id; });
      if (!existingRp) {
        config.presets.push({
          id: rp.id,
          name: rp.name,
          category: rp.category,
          color: "",
          pinned: false,
          isBuiltIn: true,
          eprPath: "",
          aeOutputModule: rp.aeOutputModule,
          stanserScript: rp.script,
          ext: rp.ext,
          template: rp.template || "{seq}",
          relPath: rp.relPath || ""
        });
        changed = true;
      } else if (
        existingRp.name !== rp.name ||
        existingRp.stanserScript !== rp.script ||
        existingRp.category !== rp.category ||
        existingRp.ext !== rp.ext ||
        existingRp.aeOutputModule !== rp.aeOutputModule ||
        existingRp.template !== (rp.template || "{seq}") ||
        existingRp.relPath !== (rp.relPath || "") ||
        !existingRp.isBuiltIn
      ) {
        existingRp.name = rp.name;
        existingRp.stanserScript = rp.script;
        existingRp.category = rp.category;
        existingRp.template = rp.template || "{seq}";
        existingRp.relPath = rp.relPath || "";
        existingRp.ext = rp.ext;
        existingRp.aeOutputModule = rp.aeOutputModule;
        existingRp.isBuiltIn = true;
        changed = true;
      }
    });

    if (changed) {
      saveConfig(true);
      if (shouldRender && typeof renderPresetList === "function") {
        renderPresetList();
      }
    }
  }

  function ensureDefaultAEPresets(outputModules) {
    syncBuiltInAEPresets(outputModules, true);
  }

  var _aeOutputModules = [];
  function refreshAETemplates(force) {
    if (!isAE) return;
    if (!force && _aeOutputModules.length > 0) return;
    cs.evalScript("QE_getAETemplates()", function (tmplRes) {
      try {
        var tmpls = JSON.parse(tmplRes || "{}");
        if (Array.isArray(tmpls.outputModules) && tmpls.outputModules.length > 0) {
          _aeOutputModules = tmpls.outputModules.slice();
          ensureDefaultAEPresets(tmpls.outputModules);
        } else {
          ensureDefaultAEPresets([]);
        }
      } catch (e) { }
    });
  }

  function activateAEMode() {
    try {
      isAE = true;
      termSeq = "Composition";
      termSeqLower = "composition";
      termProjExt = ".aep";
      applyHostUI();
      if (typeof config !== "undefined" && config) {
        syncBuiltInAEPresets(_aeOutputModules, true);
      }
      var extRoot = decodeURIComponent(window.location.pathname).replace(/^\/([A-Za-z]:)/, "$1");
      var aeHostPath = path.join(path.dirname(extRoot), "jsx", "host_ae.jsx").replace(/\\/g, "/");
      var stanserBridgePath = path.join(path.dirname(extRoot), "jsx", "stanser_ae", "stanser_bridge.jsx").replace(/\\/g, "/");
      var ensureOmPath = path.join(path.dirname(extRoot), "jsx", "stanser_ae", "RenderPass", "_modular", "ensure_om_templates.jsx").replace(/\\/g, "/");
      cs.evalScript('$.evalFile("' + aeHostPath + '")', function () {
        applyHostUI();
        cs.evalScript('$.evalFile("' + ensureOmPath + '")', function () {
          refreshAETemplates(true);
        });
        refreshContext();
      });
      cs.evalScript('$.evalFile("' + stanserBridgePath + '")', function () {
        if (typeof loadStanserAEConfig === "function") loadStanserAEConfig();
      });
    } catch (e) { }
  }

  if (isAE) {
    activateAEMode();
  } else {
    try {
      cs.evalScript("typeof CompItem !== 'undefined' ? 'AEFT' : 'PPRO'", function (detected) {
        if (detected === "AEFT") activateAEMode();
      });
    } catch (e) { }
  }

  var configDir = path.join(
    process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
    "QuickExportManager"
  );
  var presetsDir = path.join(configDir, "presets");
  var configPath = path.join(configDir, "config.json");
  var syncMetaPath = path.join(configDir, "sync.json");

  function loadSyncFolder() {
    try {
      if (fs.existsSync(syncMetaPath)) {
        return (JSON.parse(fs.readFileSync(syncMetaPath, "utf8")).syncFolder || "").trim();
      }
    } catch (e) { }
    return "";
  }

  function saveSyncFolder(folder) {
    try {
      if (!fs.existsSync(configDir)) fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(syncMetaPath, JSON.stringify({ syncFolder: folder || "" }), "utf8");
    } catch (e) { }
  }

  var defaultConfig = {
    mode: "ame",
    workArea: 1,
    aeWorkArea: 0,
    conflict: "increment",
    globalRelPath: "EXPORT",
    globalPrefix: "",
    globalSuffix: "",
    dateFormat: "YYMMDD",
    timeFormat: "HH.mm",
    lastOutputDir: "",
    showConflictBackup: true,
    showConflictNew: true,
    showConflictReplace: true,
    playBatchSound: true,
    warnFolderMismatch: true,
    autoCheckUpdate: true,
    presets: []
  };

  var BUILTIN_PRESETS = [
    {
      id: "builtin_h264_medium",
      name: "H.264 MP4 - Medium Quality",
      category: "Default",
      ext: ".mp4",
      template: "{seq}",
      relPath: "",
      pinned: false,
      isBuiltIn: true,
      defaultFile: "default_h264_medium.epr"
    },
    {
      id: "builtin_h264_high",
      name: "H.264 MP4 - High Quality",
      category: "Default",
      ext: ".mp4",
      template: "{seq}",
      relPath: "",
      pinned: false,
      isBuiltIn: true,
      defaultFile: "default_h264_high.epr"
    },
    {
      id: "builtin_prores_422",
      name: "ProRes 422",
      category: "Default",
      ext: ".mov",
      template: "{seq}",
      relPath: "",
      pinned: false,
      isBuiltIn: true,
      defaultFile: "default_prores_422.epr"
    },
    {
      id: "builtin_prores_4444",
      name: "ProRes 4444",
      category: "Default",
      ext: ".mov",
      template: "{seq}",
      relPath: "",
      pinned: false,
      isBuiltIn: true,
      defaultFile: "default_prores_4444.epr"
    }
  ];

  function ensureDefaultPresets() {
    if (!config.presets) config.presets = [];

    if (isAE) {
      syncBuiltInAEPresets(_aeOutputModules, false);
      return;
    }

    var defDir = path.join(__dirname, "default_presets");
    if (!fs.existsSync(defDir)) {
      defDir = path.join(path.resolve(__dirname, ".."), "default_presets");
    }
    var changed = false;
    BUILTIN_PRESETS.forEach(function (bp) {
      var eprFull = path.join(defDir, bp.defaultFile);
      var existing = config.presets.find(function (p) { return p.id === bp.id; });
      if (!existing) {
        config.presets.push({
          id: bp.id,
          name: bp.name,
          category: bp.category,
          ext: bp.ext,
          template: bp.template,
          relPath: bp.relPath,
          pinned: false,
          isBuiltIn: true,
          eprPath: eprFull
        });
        changed = true;
      } else {
        existing.isBuiltIn = true;
        existing.category = bp.category;
        existing.eprPath = eprFull;
      }
    });
    if (changed) saveConfig(true);
  }

  var config = loadConfig();
  ensureDefaultPresets();
  syncToAmePresets();
  var ctx = {
    hasProject: false,
    projectDir: "",
    projectName: "",
    hasSequence: false,
    sequenceName: ""
  };

  function loadConfig() {
    try {
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }
      if (fs.existsSync(configPath)) {
        var raw = fs.readFileSync(configPath, "utf8");
        var parsed = JSON.parse(raw);
        return Object.assign({}, defaultConfig, parsed);
      }
    } catch (e) {
      console.error("Load config error:", e);
    }
    return Object.assign({}, defaultConfig);
  }

  function syncToAmePresets() {
    try {
      var ameRoot = path.join(os.homedir(), "Documents", "Adobe", "Adobe Media Encoder");
      if (!fs.existsSync(ameRoot)) return;
      var verDirs = fs.readdirSync(ameRoot);
      verDirs.forEach(function (ver) {
        var presetsBase = path.join(ameRoot, ver, "Presets");
        if (!fs.existsSync(presetsBase)) return;
        var targetDir = path.join(presetsBase, "StanserExportManager");
        if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

        var desired = {};
        getHostFilteredPresets("").forEach(function (p) {
          if (p.eprPath && fs.existsSync(p.eprPath)) {
            var fname = sanitizeName(p.name || p.id) + ".epr";
            desired[fname] = p.eprPath;
          }
        });

        try {
          fs.readdirSync(targetDir).forEach(function (f) {
            if (f.toLowerCase().endsWith(".epr") && !desired[f]) {
              try { fs.unlinkSync(path.join(targetDir, f)); } catch (e) { }
            }
          });
        } catch (e) { }

        Object.keys(desired).forEach(function (fname) {
          var src = desired[fname];
          var dst = path.join(targetDir, fname);
          try {
            var copyNeeded = !fs.existsSync(dst);
            if (!copyNeeded) {
              var sStat = fs.statSync(src);
              var dStat = fs.statSync(dst);
              if (sStat.size !== dStat.size || sStat.mtimeMs > dStat.mtimeMs) {
                copyNeeded = true;
              }
            }
            if (copyNeeded) fs.copyFileSync(src, dst);
          } catch (e) { }
        });
      });
    } catch (e) { }
  }

  function saveConfig(skipSyncPush) {
    try {
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }
      if (!skipSyncPush) config.updatedAt = Date.now();
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), "utf8");
      if (!skipSyncPush) pushToSyncFolder();
      syncToAmePresets();
    } catch (e) {
      showStatus("Gagal menyimpan pengaturan: " + e.message, "error");
    }
  }

  function pushToSyncFolder() {
    var sf = loadSyncFolder();
    if (!sf || !fs.existsSync(sf)) return;
    try {
      var sfCfgPath = path.join(sf, "sync_config.json");
      var existingPresets = [];
      if (fs.existsSync(sfCfgPath)) {
        try {
          var existing = JSON.parse(fs.readFileSync(sfCfgPath, "utf8"));
          if ((existing.presets || []).length > 0 && (config.presets || []).length === 0) {
            return;
          }
          existingPresets = existing.presets || [];
          fs.copyFileSync(sfCfgPath, path.join(sf, "sync_config.backup.json"));
        } catch (e) { }
      }
      var sfPresets = path.join(sf, "presets");
      if (!fs.existsSync(sfPresets)) fs.mkdirSync(sfPresets, { recursive: true });
      var syncPresets = (config.presets || []).map(function (p) {
        var copy = Object.assign({}, p);
        if (p.eprPath && fs.existsSync(p.eprPath)) {
          var fname = path.basename(p.eprPath);
          var dst = path.join(sfPresets, fname);
          if (!fs.existsSync(dst)) fs.copyFileSync(p.eprPath, dst);
          copy.eprFileName = fname;
        }
        delete copy.eprPath;
        return copy;
      });
      // Merge preset dari Sync Folder yang belum ada di lokal, dan hormati deletedIds (tombstone)
      var deletedSet = {};
      (config.deletedIds || []).forEach(function (id) { deletedSet[id] = true; });
      (existing.deletedIds || []).forEach(function (id) { deletedSet[id] = true; });
      var mergedDeletedIds = Object.keys(deletedSet);

      var localIds = {};
      syncPresets = syncPresets.filter(function (p) {
        if (p.id && deletedSet[p.id]) return false;
        if (p.id) localIds[p.id] = true;
        return true;
      });
      existingPresets.forEach(function (ep) {
        if (ep.id && !localIds[ep.id] && !deletedSet[ep.id]) {
          syncPresets.push(ep);
        }
      });
      var payload = Object.assign({}, config, { presets: syncPresets, deletedIds: mergedDeletedIds });
      fs.writeFileSync(path.join(sf, "sync_config.json"), JSON.stringify(payload, null, 2), "utf8");
    } catch (e) { }
  }

  function pullFromSyncFolder() {
    var sf = loadSyncFolder();
    if (!sf || !fs.existsSync(sf)) return false;
    var sfCfgPath = path.join(sf, "sync_config.json");
    if (!fs.existsSync(sfCfgPath)) {
      pushToSyncFolder();
      return false;
    }
    try {
      var remote = JSON.parse(fs.readFileSync(sfCfgPath, "utf8"));
      var deletedSet = {};
      (config.deletedIds || []).forEach(function (id) { deletedSet[id] = true; });
      (remote.deletedIds || []).forEach(function (id) { deletedSet[id] = true; });
      var mergedDeletedIds = Object.keys(deletedSet);

      if (!fs.existsSync(presetsDir)) fs.mkdirSync(presetsDir, { recursive: true });
      var sfPresets = path.join(sf, "presets");
      var remoteIds = {};
      var localPresets = (remote.presets || [])
        .filter(function (p) { return !(p.id && deletedSet[p.id]); })
        .map(function (p) {
          if (p.id) remoteIds[p.id] = true;
          var copy = Object.assign({}, p);
          if (p.eprFileName) {
            var src = path.join(sfPresets, p.eprFileName);
            var dst = path.join(presetsDir, p.eprFileName);
            if (fs.existsSync(src) && !fs.existsSync(dst)) fs.copyFileSync(src, dst);
            copy.eprPath = dst;
          }
          delete copy.eprFileName;
          return copy;
        });
      // Pertahankan preset lokal yang belum ada di remote dan tidak dihapus
      (config.presets || []).forEach(function (lp) {
        if (lp.id && !remoteIds[lp.id] && !deletedSet[lp.id]) {
          localPresets.push(lp);
        }
      });
      config = Object.assign({}, defaultConfig, remote, { presets: localPresets, deletedIds: mergedDeletedIds });
      ensureDefaultPresets();
      saveConfig(true);
      return true;
    } catch (e) {
      return false;
    }
  }

  function showStatus(msg, type) {
    var upd = document.getElementById("updateBanner");
    if (upd) upd.classList.add("hidden");
    var bar = document.getElementById("statusBar");
    bar.textContent = msg;
    bar.className = "status-bar " + (type || "success");
    bar.onclick = function () {
      bar.className = "status-bar";
      clearTimeout(bar._timer);
    };
    clearTimeout(bar._timer);
    bar._timer = setTimeout(function () {
      bar.className = "status-bar";
    }, 5000);
  }

  function sanitizeName(str) {
    return String(str || "").replace(/[\\/:*?"<>|]/g, "_").trim();
  }

  function pad2(n) {
    return n < 10 ? "0" + n : "" + n;
  }

  function formatDatePattern(now, pattern) {
    var yyyy = String(now.getFullYear());
    var yy = yyyy.slice(-2);
    var mm = pad2(now.getMonth() + 1);
    var dd = pad2(now.getDate());
    var hh = pad2(now.getHours());
    var min = pad2(now.getMinutes());
    var ss = pad2(now.getSeconds());

    return String(pattern || "")
      .replace(/YYYY/g, yyyy)
      .replace(/YY/g, yy)
      .replace(/MM/g, mm)
      .replace(/DD/g, dd)
      .replace(/HH/g, hh)
      .replace(/mm/g, min)
      .replace(/ss/g, ss);
  }

  function formatTokens(template, presetName) {
    var now = new Date();
    var dateStr = formatDatePattern(now, config.dateFormat || "YYMMDD");
    var timeStr = formatDatePattern(now, config.timeFormat || "HH.mm");
    var seqClean = sanitizeName(ctx.sequenceName || termSeq);
    var projClean = sanitizeName(
      (ctx.projectName || "Project").replace(/\.(prproj|aepx?)$/i, "")
    );
    var presetClean = sanitizeName(presetName || "Preset");
    var scMatch = String(ctx.sequenceName || "").match(/SC\s*_?(\d+)([A-Za-z]{0,2})(?![A-Za-z0-9])/i);
    var grMatch = !scMatch ? String(ctx.sequenceName || "").match(/(?:^|[_\-\s])(V\d+-\d+)(?![A-Za-z0-9])/i) : null;
    var scClean = scMatch ? ("SC" + scMatch[1] + (scMatch[2] || "").toUpperCase()) : (grMatch ? grMatch[1].toUpperCase() : "SC");

    return String(template || "")
      .replace(/\{seq\}/gi, seqClean)
      .replace(/\{proj\}/gi, projClean)
      .replace(/\{preset\}/gi, presetClean)
      .replace(/\{date\}/gi, dateStr)
      .replace(/\{time\}/gi, timeStr)
      .replace(/\{sc\}/gi, scClean)
      .replace(/\{prev_time\}/gi, timeStr);
  }

  function buildOutputPath(preset) {
    var baseDir = ctx.projectDir || os.homedir();
    var presetRel = (preset.relPath || "").trim();
    var globalRel = (config.globalRelPath || "").trim();
    var rel = formatTokens(presetRel || globalRel, preset.name);
    var outDir = rel ? path.resolve(baseDir, rel) : baseDir;

    var prefix = formatTokens(config.globalPrefix, preset.name);
    var core = formatTokens(preset.template || "{seq}", preset.name);
    var suffix = formatTokens(config.globalSuffix, preset.name);

    var fileName = sanitizeName(prefix + core + suffix) + (preset.ext || ".mp4");
    return path.join(outDir, fileName);
  }

  function refreshContext(callback) {
    cs.evalScript("QE_getContext()", function (res) {
      var prevJson = JSON.stringify(ctx);
      try {
        ctx = JSON.parse(res);
      } catch (e) {
        ctx = { hasProject: false, hasSequence: false };
      }
      if (JSON.stringify(ctx) !== prevJson || typeof callback === "function") {
        renderPresetList("export");
      }
      refreshAETemplates();
      if (typeof callback === "function") callback();
    });
  }

  var _lastWakeRefresh = 0;
  function wakePanelContext() {
    var now = Date.now();
    if (now - _lastWakeRefresh < 500) return;
    _lastWakeRefresh = now;
    refreshContext();
  }
  window.addEventListener("focus", wakePanelContext);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) wakePanelContext();
  });

  function applyPresetColor(el, p) {
    if (p && p.color) {
      el.style.backgroundColor = p.color;
      el.style.borderColor = "rgba(255,255,255,0.14)";
    }
  }

  function getHostFilteredPresets(query) {
    var hostPresets = (config.presets || []).filter(function (p) {
      return isAE ? !!p.aeOutputModule : !p.aeOutputModule;
    });
    if (!query) return hostPresets;
    return hostPresets.filter(function (p) {
      return (
        (p.name || "").toLowerCase().indexOf(query) !== -1 ||
        (p.category || "").toLowerCase().indexOf(query) !== -1 ||
        (p.ext || "").toLowerCase().indexOf(query) !== -1
      );
    });
  }

  function renderPresetList(targetMode) {
    if (!targetMode) {
      renderPresetList("export");
      renderPresetList("manage");
      return;
    }
    var isExport = targetMode === "export";
    if (!isExport) {
      _renderManageTab();
      return;
    }
    var container = document.getElementById(isExport ? "exportPresetList" : "managePresetList");
    var previewEl = document.getElementById("outputPreview");
    var searchEl = document.getElementById(isExport ? "exportSearch" : "manageSearch");
    var query = searchEl ? searchEl.value.trim().toLowerCase() : "";
    container.innerHTML = "";

    var filtered = getHostFilteredPresets(query);
    if (!filtered.length) {
      container.innerHTML = query
        ? '<div style="color:#999;font-size:11px;padding:8px 0;">Tidak ada preset yang cocok.</div>'
        : (isAE
          ? '<div style="color:#999;font-size:11px;padding:8px 0;">Belum ada preset After Effects. Buka tab <b>Presets</b> untuk menambahkan Output Module Template Anda.</div>'
          : '<div style="color:#999;font-size:11px;padding:8px 0;">Belum ada preset. Buka tab <b>Presets</b> untuk menambahkan file .epr Anda.</div>');
      if (!query) previewEl.textContent = "-";
      return;
    }

    previewEl.textContent = "Arahkan kursor ke preset di bawah untuk melihat preview output";
    previewEl.style.color = "#888888";

    var groups = {};
    var pinnedList = filtered.filter(function (p) { return !!p.pinned; });
    if (pinnedList.length) {
      groups["★ Favorit"] = pinnedList;
    }

    filtered.forEach(function (p) {
      if (p.pinned) return;
      var cat = (p.category || "").trim() || "Umum";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(p);
    });

    config.collapsedCats = config.collapsedCats || {};

    Object.keys(groups).forEach(function (catName) {
      var list = groups[catName].slice().sort(function (a, b) {
        return (a.name || "").localeCompare(b.name || "");
      });
      var isCollapsed = (config.collapsedCats[catName] !== false) && !query;

      var header = document.createElement("div");
      header.className = "cat-header";
      header.innerHTML =
        "<span>" + escapeHtml(catName) + " (" + list.length + ")</span>" +
        "<span>" + (isCollapsed ? "▸" : "▾") + "</span>";
      header.addEventListener("click", function () {
        config.collapsedCats[catName] = config.collapsedCats[catName] === false ? true : false;
        saveConfig();
        renderPresetList("export");
      });
      container.appendChild(header);

      if (isCollapsed) return;

      list.forEach(function (p) {
        var exists = isAE ? !!p.aeOutputModule : fs.existsSync(p.eprPath);
        var extClean = (p.ext || ".mp4").replace(".", "").toLowerCase();
        var item = document.createElement("div");
        item.className = "preset-item";

        var pinBtn = document.createElement("button");
        pinBtn.className = "pin-btn" + (p.pinned ? " pinned" : "");
        pinBtn.title = p.pinned ? "Lepas Pin" : "Pin ke Favorit";
        pinBtn.textContent = "★";
        pinBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          p.pinned = !p.pinned;
          saveConfig();
          renderPresetList("manage");
          renderPresetList("export");
        });

        var btn = document.createElement("button");
        btn.className = "preset-btn" + (exists ? "" : " missing");
        applyPresetColor(btn, p);
        btn.innerHTML =
          '<div><div class="preset-name"><span class="ext-badge ext-' +
          escapeHtml(extClean) + '">' + escapeHtml(extClean) + "</span>" +
          escapeHtml(p.name) +
          (exists ? "" : ' <span style="color:#ff8a8a;font-size:10px;">[File .epr tidak ditemukan]</span>') +
          '</div></div><span style="font-size:14px;">▶</span>';

        var previewBar = document.getElementById("outputPreviewBar");
        btn.addEventListener("mouseenter", function () {
          if (window._previewHideTimer) {
            clearTimeout(window._previewHideTimer);
            window._previewHideTimer = null;
          }
          if (p.stanserScript) {
            var modeEl = document.getElementById("aeWorkMode");
            var roleSub = (modeEl && modeEl.value === "motion_graphics") ? "MOTION GRAPHICS" : "COMPOSITION";
            var compName = (typeof ctx !== "undefined" && ctx && ctx.sequenceName) ? ctx.sequenceName : "Comp";
            var rpMap = {
              "def_ae_rp_output": "..\\..\\06. COMPOSITE FOOTAGE\\" + roleSub + "\\_OUTPUT\\" + compName + ".mov",
              "def_ae_rp_pisahan": "..\\..\\06. COMPOSITE FOOTAGE\\" + roleSub + "\\_OUTPUT\\" + compName + "_PISAHAN.mov",
              "def_ae_rp_wip": "..\\..\\00. OUTPUTS\\3. ONLINE\\PREVIEW WIP\\" + compName + "_WIP.mp4",
              "def_ae_rp_wip_still": "..\\..\\00. OUTPUTS\\3. ONLINE\\PREVIEW WIP\\" + compName + ".png",
              "def_ae_rp_prerender_nama": "..\\..\\06. COMPOSITE FOOTAGE\\" + roleSub + "\\PRERENDER\\VIDEO\\(Nama)\\" + compName + ".mov",
              "def_ae_rp_video": "..\\..\\06. COMPOSITE FOOTAGE\\" + roleSub + "\\PRERENDER\\VIDEO\\" + compName + "_prerender.mov",
              "def_ae_rp_rgba": "..\\..\\06. COMPOSITE FOOTAGE\\" + roleSub + "\\PRERENDER\\RGB ALPHA\\" + compName + ".mov",
              "def_ae_rp_still": "..\\..\\06. COMPOSITE FOOTAGE\\" + roleSub + "\\PRERENDER\\STILL IMAGE\\" + compName + "_Frame.png",
              "def_ae_rp_matte": "..\\..\\06. COMPOSITE FOOTAGE\\" + roleSub + "\\PRERENDER\\MATTE\\" + compName + "_matte.mp4",
              "def_ae_rp_psd": "..\\03. PHOTOSHOP\\" + compName + "_Frame.psd",
              "def_ae_rp_png": "..\\03. PHOTOSHOP\\" + compName + "_Frame.png",
              "def_ae_rp_grad_comp": "..\\..\\06. COMPOSITE FOOTAGE\\COMPOSITION\\TO_GRAD_COMP\\" + compName + "_tgc.mov",
              "def_ae_rp_bkd": "..\\..\\13. BAKED ONLINE\\" + compName + ".mov",
              "def_ae_rp_video_to_ai": "..\\..\\06. COMPOSITE FOOTAGE\\" + roleSub + "\\PRERENDER\\TO_AI\\" + compName + "_VIDEO GUIDE.mp4",
              "def_ae_rp_image_to_ai": "..\\..\\06. COMPOSITE FOOTAGE\\" + roleSub + "\\PRERENDER\\TO_AI\\" + compName + "_GUIDE IMAGE.png"
            };
            previewEl.textContent = rpMap[p.id] || ("RenderPass: " + p.name);
          } else {
            var fullOut = buildOutputPath(p);
            var rawRel = ((p.relPath || "").trim() || (config.globalRelPath || "").trim());
            var fileOnly = path.basename(fullOut);
            previewEl.textContent = rawRel ? (rawRel.replace(/[\\/]+$/, "") + "\\" + fileOnly) : fileOnly;
          }
          if (previewBar) previewBar.classList.add("visible");
        });
        btn.addEventListener("mouseleave", function () {
          if (window._previewHideTimer) clearTimeout(window._previewHideTimer);
          window._previewHideTimer = setTimeout(function () {
            if (previewBar) previewBar.classList.remove("visible");
          }, 60);
        });

        btn.addEventListener("click", function () {
          runExport(p);
        });

        btn.addEventListener("contextmenu", function (e) {
          e.preventDefault();
          e.stopPropagation();
          showPresetContextMenu(e.clientX, e.clientY, p);
        });

        item.appendChild(pinBtn);
        item.appendChild(btn);
        container.appendChild(item);
      });
    });
  }

  function _renderManageTab() {
    var catDrop = document.getElementById("categoryDropdown");
    if (catDrop) {
      var cats = {};
      getHostFilteredPresets("").forEach(function (p) {
        var c = (p.category || "").trim();
        if (c && c !== "Default") cats[c] = true;
      });
      catDrop.innerHTML = "";
      Object.keys(cats).sort().forEach(function (c) {
        var item = document.createElement("button");
        item.type = "button";
        item.className = "dropdown-item";
        item.textContent = c;
        item.onmousedown = function (e) {
          e.preventDefault();
          document.getElementById("presetCategory").value = c;
          catDrop.classList.add("hidden");
        };
        catDrop.appendChild(item);
      });
    }
    var container = document.getElementById("managePresetList");
    var searchEl = document.getElementById("manageSearch");
    var query = searchEl ? searchEl.value.trim().toLowerCase() : "";
    container.innerHTML = "";

    var filtered = getHostFilteredPresets(query);
    if (!filtered.length) {
      container.innerHTML = query
        ? '<div style="color:#999;font-size:11px;">Tidak ada preset yang cocok.</div>'
        : '<div style="color:#999;font-size:11px;">Belum ada preset tersimpan.</div>';
      return;
    }

    var groups = {};
    var pinnedList = filtered.filter(function (p) { return !!p.pinned; });
    if (pinnedList.length) {
      groups["★ Favorit"] = pinnedList;
    }
    filtered.forEach(function (p) {
      if (p.pinned) return;
      var cat = (p.category || "").trim() || "Umum";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(p);
    });

    config.collapsedManageCats = config.collapsedManageCats || {};

    Object.keys(groups).forEach(function (catName) {
      var list = groups[catName].slice().sort(function (a, b) {
        return (a.name || "").localeCompare(b.name || "");
      });
      var isCollapsed = (config.collapsedManageCats[catName] !== false) && !query;

      var header = document.createElement("div");
      header.className = "cat-header";
      header.innerHTML =
        "<span>" + escapeHtml(catName) + " (" + list.length + ")</span>" +
        "<span>" + (isCollapsed ? "▸" : "▾") + "</span>";
      header.addEventListener("click", function () {
        config.collapsedManageCats[catName] = config.collapsedManageCats[catName] === false ? true : false;
        saveConfig();
        renderPresetList("manage");
      });
      container.appendChild(header);

      if (isCollapsed) return;

      list.forEach(function (p) {
        var extClean = (p.ext || ".mp4").replace(".", "").toLowerCase();
        var item = document.createElement("div");
        item.className = "preset-item";

        var pinBtn = document.createElement("button");
        pinBtn.className = "pin-btn" + (p.pinned ? " pinned" : "");
        pinBtn.title = p.pinned ? "Lepas Pin" : "Pin ke Favorit";
        pinBtn.textContent = "★";
        pinBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          p.pinned = !p.pinned;
          saveConfig();
          renderPresetList("manage");
          renderPresetList("export");
        });

        var info = document.createElement("div");
        info.className = "preset-btn is-static";
        applyPresetColor(info, p);
        info.innerHTML =
          '<div><div class="preset-name"><span class="ext-badge ext-' +
          escapeHtml(extClean) + '">' + escapeHtml(extClean) + "</span>" +
          escapeHtml(p.name) +
          "</div></div>";

        var actions = document.createElement("div");
        actions.className = "preset-actions";

        var btnEdit = document.createElement("button");
        btnEdit.className = "btn-small";
        btnEdit.textContent = "✎";
        btnEdit.title = "Edit";
        btnEdit.addEventListener("click", function () {
          startEditPreset(p);
        });

        var btnDel = document.createElement("button");
        btnDel.className = "btn-small danger";
        btnDel.textContent = "✕";
        btnDel.title = "Delete";
        btnDel.addEventListener("click", function () {
          if (p.eprPath && p.eprPath.indexOf(presetsDir) === 0 && fs.existsSync(p.eprPath)) {
            try { fs.unlinkSync(p.eprPath); } catch (e) { }
          }
          config.presets = config.presets.filter(function (x) {
            return x.id !== p.id;
          });
          saveConfig();
          renderPresetList("manage");
          renderPresetList("export");
        });

        if (!p.isBuiltIn) {
          actions.appendChild(btnEdit);
          actions.appendChild(btnDel);
        }
        item.appendChild(pinBtn);
        item.appendChild(info);
        item.appendChild(actions);
        container.appendChild(item);
      });
    });
  }

  var COLOR_GROUPS = [
    { name: "Biru", shades: ["#16263a", "#1e3754", "#294a70"] },
    { name: "Teal", shades: ["#142c2c", "#1c3f3f", "#265454"] },
    { name: "Hijau", shades: ["#182c1d", "#223f29", "#2d5437"] },
    { name: "Oranye", shades: ["#332214", "#48301b", "#5e3f23"] },
    { name: "Ungu", shades: ["#271d36", "#37294d", "#493666"] }
  ];

  function renderColorPicker(selectedColor) {
    var wrap = document.getElementById("presetColorPicker");
    if (!wrap) return;
    wrap.innerHTML = "";
    document.getElementById("presetColor").value = selectedColor || "";

    var defBtn = document.createElement("button");
    defBtn.type = "button";
    defBtn.className = "btn-small";
    defBtn.textContent = "Default";
    defBtn.style.padding = "2px 6px";
    defBtn.style.fontSize = "10px";
    if (!selectedColor) defBtn.style.borderColor = "#1473e6";
    defBtn.onclick = function () { renderColorPicker(""); };
    wrap.appendChild(defBtn);

    COLOR_GROUPS.forEach(function (grp) {
      var groupEl = document.createElement("div");
      groupEl.title = grp.name;
      groupEl.style.display = "flex";
      groupEl.style.gap = "2px";
      groupEl.style.padding = "2px";
      groupEl.style.borderRadius = "4px";
      groupEl.style.background = "#141414";
      groupEl.style.border = "1px solid #333";
      grp.shades.forEach(function (hex) {
        var sw = document.createElement("button");
        sw.type = "button";
        sw.style.width = "14px";
        sw.style.height = "14px";
        sw.style.borderRadius = "2px";
        sw.style.backgroundColor = hex;
        sw.style.border = selectedColor === hex ? "2px solid #fff" : "1px solid rgba(255,255,255,0.15)";
        sw.onclick = function () { renderColorPicker(hex); };
        groupEl.appendChild(sw);
      });
      wrap.appendChild(groupEl);
    });
  }

  function startEditPreset(p) {
    var latest = (config.presets || []).find(function (x) { return x.id === p.id; }) || p;
    document.getElementById("formTitle").textContent = "Edit Preset";
    document.getElementById("editPresetId").value = latest.id;
    document.getElementById("presetName").value = latest.name || "";
    document.getElementById("presetCategory").value = latest.category || "";
    document.getElementById("presetEpr").value = latest.eprPath || "";
    document.getElementById("presetExt").value = latest.ext || ".mp4";
    document.getElementById("presetTemplate").value = latest.template || "{seq}";
    document.getElementById("presetRelPath").value = latest.relPath || "";
    if (typeof syncCompactTokenEditorFromInput === "function") {
      syncCompactTokenEditorFromInput("presetTemplate");
      syncCompactTokenEditorFromInput("presetRelPath");
    }
    var omSel = document.getElementById("presetAeOutputModule");
    if (omSel) omSel.value = latest.aeOutputModule || "";
    document.getElementById("btnCancelEdit").classList.remove("hidden");
    try {
      if (typeof renderColorPicker === "function") {
        renderColorPicker(latest.color || "");
      }
    } catch (e) { }
  }

  function resetPresetForm() {
    document.getElementById("formTitle").textContent = "Tambah Preset Baru";
    document.getElementById("editPresetId").value = "";
    document.getElementById("presetName").value = "";
    document.getElementById("presetCategory").value = "";
    renderColorPicker("");
    document.getElementById("presetEpr").value = "";
    document.getElementById("presetExt").value = ".mp4";
    document.getElementById("presetTemplate").value = "{seq}";
    document.getElementById("presetRelPath").value = "";
    if (typeof syncCompactTokenEditorFromInput === "function") {
      syncCompactTokenEditorFromInput("presetTemplate");
      syncCompactTokenEditorFromInput("presetRelPath");
    }
    var omSelReset = document.getElementById("presetAeOutputModule");
    if (omSelReset) omSelReset.value = "";
    document.getElementById("btnCancelEdit").classList.add("hidden");
  }

  function dispatchBackupStateEvent(state) {
    try {
      if (typeof CSEvent === "function" && window.StanserBackupEngine) {
        var ev = new CSEvent(window.StanserBackupEngine.EVENT_STATE_CHANGED, "APPLICATION");
        ev.data = state;
        cs.dispatchEvent(ev);
      }
    } catch (e) { }
  }

  var cpWinHelper = null;
  try { cpWinHelper = require("child_process"); } catch (eCpWh) { }
  var winHelperCompileInFlight = false;

  function getWinHelperPaths() {
    var appData = (typeof process !== "undefined" && process.env && process.env.APPDATA)
      ? process.env.APPDATA
      : path.join(os.homedir(), "AppData", "Roaming");
    var dataDir = path.join(appData, "QuickExportManager");
    var exePath = path.join(dataDir, "qem_win_helper_v4.exe");
    var extRoot = "";
    try {
      if (cs && typeof cs.getSystemPath === "function" && typeof SystemPath !== "undefined") {
        extRoot = String(cs.getSystemPath(SystemPath.EXTENSION) || "");
      }
    } catch (eExt) { }
    extRoot = extRoot.replace(/^file:\/\//i, "").replace(/^\/([A-Za-z]:)/, "$1");
    var csPath = extRoot ? path.join(extRoot, "native", "qem_win_helper.cs") : "";
    return { dataDir: dataDir, exePath: exePath, csPath: csPath };
  }

  function findCscExe() {
    var winDir = (typeof process !== "undefined" && process.env && (process.env.SystemRoot || process.env.WINDIR)) || "C:\\Windows";
    var cands = [
      path.join(winDir, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe"),
      path.join(winDir, "Microsoft.NET", "Framework", "v4.0.30319", "csc.exe")
    ];
    for (var i = 0; i < cands.length; i++) {
      try { if (fs.existsSync(cands[i])) return cands[i]; } catch (e) { }
    }
    return "";
  }

  function ensureWinHelperCompiled(onDone) {
    if (!cpWinHelper || typeof process === "undefined" || process.platform !== "win32") {
      if (typeof onDone === "function") onDone("");
      return;
    }
    var p = getWinHelperPaths();
    var needsBuild = false;
    try {
      if (!fs.existsSync(p.exePath)) {
        needsBuild = true;
      } else if (p.csPath && fs.existsSync(p.csPath)) {
        if (fs.statSync(p.csPath).mtimeMs > fs.statSync(p.exePath).mtimeMs + 1000) {
          needsBuild = true;
        }
      }
    } catch (eStat) { needsBuild = true; }

    if (!needsBuild) {
      if (typeof onDone === "function") onDone(p.exePath);
      return;
    }
    if (winHelperCompileInFlight || !p.csPath || !fs.existsSync(p.csPath)) {
      if (typeof onDone === "function") onDone(fs.existsSync(p.exePath) ? p.exePath : "");
      return;
    }
    var csc = findCscExe();
    if (!csc) {
      if (typeof onDone === "function") onDone("");
      return;
    }
    try { if (!fs.existsSync(p.dataDir)) fs.mkdirSync(p.dataDir, { recursive: true }); } catch (eMk) { }
    winHelperCompileInFlight = true;
    cpWinHelper.execFile(
      csc,
      ["/nologo", "/optimize", "/target:exe", "/out:" + p.exePath, p.csPath],
      { windowsHide: true, timeout: 6000 },
      function (err, stdout, stderr) {
        winHelperCompileInFlight = false;
        var ok = false;
        try { ok = fs.existsSync(p.exePath); } catch (eEx) { }
        if (!ok && window.StanserBackupEngine) {
          window.StanserBackupEngine.appendDebugLog(
            "PANEL",
            "CSC_COMPILE_FAILED err=" + (err ? err.message : "") + " out=" + String(stdout || "").trim() + " stderr=" + String(stderr || "").trim()
          );
        }
        if (typeof onDone === "function") onDone(ok ? p.exePath : "");
      }
    );
  }

  // Pre-warm native Win32 helper binary on panel load so first Backup click is instant
  setTimeout(function () { ensureWinHelperCompiled(); }, 300);

  function armPreOpenCenterWatcher(engine, onReady) {
    var dispatched = false;
    function fireReady() {
      if (dispatched) return;
      dispatched = true;
      onReady();
    }

    if (!cpWinHelper || typeof process === "undefined" || process.platform !== "win32") {
      fireReady();
      return;
    }

    ensureWinHelperCompiled(function (exePath) {
      if (!exePath) {
        fireReady();
        return;
      }
      var hostHint = isAE ? "AEFT" : "PPRO";
      var failSafe = setTimeout(fireReady, 260);
      try {
        var child = cpWinHelper.spawn(exePath, ["watch-center", hostHint, "1800"], {
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"]
        });
        var stdoutBuf = "";
        child.stdout.on("data", function (chunk) {
          stdoutBuf += String(chunk || "");
          if (!dispatched && stdoutBuf.indexOf("READY") >= 0) {
            clearTimeout(failSafe);
            fireReady();
          }
        });
        child.on("close", function () {
          clearTimeout(failSafe);
          fireReady();
          var cleaned = stdoutBuf.replace(/\r?\n/g, " ").trim();
          if (engine && cleaned) {
            engine.appendDebugLog("PANEL", "PRE_OPEN_WATCHER: " + cleaned);
          }
        });
        child.on("error", function () {
          clearTimeout(failSafe);
          fireReady();
        });
      } catch (eSpawn) {
        clearTimeout(failSafe);
        fireReady();
      }
    });
  }

  function openBackupProgressWindow(files, mode, options) {
    var opts = options || {};
    var fileList = Array.isArray(files) ? files : (files ? [files] : []);
    var rawMode = String(mode || "move").toLowerCase();
    var backupMode = rawMode === "copy" ? "copy" : (rawMode === "movetorecyclebin" ? "movetorecyclebin" : "move");
    var engine = window.StanserBackupEngine;

    if (!engine) {
      var missingErr = new Error("Backup engine tidak termuat (backup_engine.js).");
      showStatus(missingErr.message, "error");
      if (typeof opts.onComplete === "function") opts.onComplete(missingErr, null);
      return;
    }

    var hostLabel = isAE ? "After Effects" : "Premiere Pro";
    engine.appendDebugLog("PANEL", "openBackupProgressWindow called | host=" + hostLabel + " | mode=" + backupMode + " | files=" + fileList.length);

    // Start resilient Node.js backup job in main panel first so state file is ready immediately
    // and closing the separate progress window can never interrupt or corrupt the backup.
    engine.startJob({
      files: fileList,
      mode: backupMode,
      hostLabel: hostLabel,
      onUpdate: function (state) {
        dispatchBackupStateEvent(state);
      },
      onComplete: function (summary) {
        dispatchBackupStateEvent(summary);
        if (typeof opts.onComplete === "function") {
          opts.onComplete(null, summary);
        }
      }
    });

    // Arm Win32 pre-creation cloak & dead-center watcher BEFORE opening the CEP panel
    // so the panel NEVER flashes at top-left or its previous dragged position.
    armPreOpenCenterWatcher(engine, function () {
      try {
        cs.requestOpenExtension("com.anmax.quickexportmanager.backup", "");
        engine.appendDebugLog("PANEL", "requestOpenExtension dispatched for com.anmax.quickexportmanager.backup");
      } catch (openErr) {
        var errText = openErr && openErr.message ? openErr.message : String(openErr);
        engine.appendDebugLog("PANEL", "requestOpenExtension FAILED: " + errText);
        showStatus("Jendela Backup gagal dibuka (" + errText + "). Backup tetap dijalankan di latar belakang.", "error");
      }
    });
  }

  function backupExistingFile(filePath, onComplete) {
    openBackupProgressWindow([filePath], "move", {
      onComplete: function (err, summary) {
        if (typeof onComplete === "function") {
          onComplete(err, summary);
        }
      }
    });
  }

  function triggerProjectBackup() {
    cs.evalScript("QE_getContext()", function (res) {
      var c = {};
      try {
        c = JSON.parse(res || "{}");
      } catch (eParse) {
        if (window.StanserBackupEngine) {
          window.StanserBackupEngine.appendDebugLog("PANEL", "triggerProjectBackup parse error: " + String(res));
        }
        showStatus("Gagal membaca status project dari " + (isAE ? "After Effects" : "Premiere Pro") + ".", "error");
        return;
      }

      var projPath = (c && c.projectPath) ? String(c.projectPath).trim() : "";
      if (projPath.indexOf("\\\\?\\UNC\\") === 0) {
        projPath = "\\\\" + projPath.slice(8);
      } else if (projPath.indexOf("\\\\?\\") === 0) {
        projPath = projPath.slice(4);
      }
      if (!projPath && isAE && c && c.projectDir && c.projectName && c.projectName !== "Untitled") {
        var guessAep = path.join(c.projectDir, c.projectName + ".aep");
        var guessAepx = path.join(c.projectDir, c.projectName + ".aepx");
        if (fs.existsSync(guessAep)) projPath = guessAep;
        else if (fs.existsSync(guessAepx)) projPath = guessAepx;
      }

      if (!projPath) {
        showStatus("Project " + (isAE ? "After Effects" : "Premiere Pro") + " belum disimpan. Simpan project terlebih dahulu.", "error");
        return;
      }

      openBackupProgressWindow([projPath], "copy");
    });
  }

  function initJsxBackupBridge() {
    if (!isAE) return;
    var engine = window.StanserBackupEngine;
    if (!engine) return;
    var reqDir = engine.getJsxRequestDir();
    var resDir = engine.getJsxResultDir();
    try {
      if (!fs.existsSync(reqDir)) fs.mkdirSync(reqDir, { recursive: true });
      if (!fs.existsSync(resDir)) fs.mkdirSync(resDir, { recursive: true });
    } catch (eDir) {
      engine.appendDebugLog("JSX_BRIDGE", "Failed to create IPC dirs: " + (eDir && eDir.message ? eDir.message : String(eDir)));
      return;
    }

    // Clean stale IPC files older than 1 hour
    try {
      var cutoff = Date.now() - 3600000;
      [reqDir, resDir].forEach(function (d) {
        fs.readdirSync(d).forEach(function (name) {
          var fp = path.join(d, name);
          try {
            if (fs.statSync(fp).mtimeMs < cutoff) fs.unlinkSync(fp);
          } catch (eC) { }
        });
      });
    } catch (eClean) { }

    var claimed = {};

    function writeJsxResult(requestId, payload) {
      var target = path.join(resDir, requestId + ".json");
      var tmp = target + ".tmp";
      var raw = JSON.stringify(payload, null, 2);
      try {
        if (!fs.existsSync(resDir)) fs.mkdirSync(resDir, { recursive: true });
        fs.writeFileSync(tmp, raw, "utf8");
        try {
          fs.renameSync(tmp, target);
        } catch (eRen) {
          fs.writeFileSync(target, raw, "utf8");
          try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (eRm) { }
        }
        var safeBkId = String(requestId || "").replace(/[^a-zA-Z0-9_\-\.]/g, "");
        if (cs && safeBkId) {
          cs.evalScript("if (typeof $.global.__stanserCepBackupResolve === 'function') { $.global.__stanserCepBackupResolve('" + safeBkId + "'); } else if (typeof $.global.__stanserCepBackupPoll === 'function') { $.global.__stanserCepBackupPoll('" + safeBkId + "'); }");
        }
      } catch (eW) {
        engine.appendDebugLog("JSX_BRIDGE", "writeJsxResult failed (" + requestId + "): " + (eW && eW.message ? eW.message : String(eW)));
      }
    }

    function processPendingRequests() {
      var entries = [];
      try {
        if (!fs.existsSync(reqDir)) return;
        entries = fs.readdirSync(reqDir);
      } catch (eRead) {
        return;
      }

      for (var i = 0; i < entries.length; i++) {
        var fname = entries[i];
        if (!/\.json$/i.test(fname)) continue;
        if (claimed[fname]) continue;
        claimed[fname] = true;

        var fullReqPath = path.join(reqDir, fname);
        var reqObj = null;
        try {
          if (!fs.existsSync(fullReqPath)) {
            delete claimed[fname];
            continue;
          }
          reqObj = JSON.parse(fs.readFileSync(fullReqPath, "utf8"));
          try { fs.unlinkSync(fullReqPath); } catch (eUnlink) { }
        } catch (eParse) {
          engine.appendDebugLog("JSX_BRIDGE", "Invalid request JSON (" + fname + "): " + (eParse && eParse.message ? eParse.message : String(eParse)));
          try { if (fs.existsSync(fullReqPath)) fs.unlinkSync(fullReqPath); } catch (eUnlink2) { }
          delete claimed[fname];
          continue;
        }

        (function (req, keyName) {
          var requestId = String(req.requestId || keyName.replace(/\.json$/i, ""));
          var files = Array.isArray(req.files) ? req.files : [];
          var mode = String(req.mode || "move");
          engine.appendDebugLog("JSX_BRIDGE", "Picked up JSX request: " + requestId + " | mode=" + mode + " | files=" + files.length);

          openBackupProgressWindow(files, mode, {
            onComplete: function (err, summary) {
              var completedFiles = [];
              var failedFiles = [];
              var items = (summary && Array.isArray(summary.items)) ? summary.items : [];
              for (var k = 0; k < items.length; k++) {
                var it = items[k];
                if (it.status === "ok") {
                  completedFiles.push({
                    file_path: it.sourcePath,
                    dest_path: it.destPath || "",
                    status: mode === "movetorecyclebin" ? "RECYCLED" : "COMPLETED",
                    message: ""
                  });
                } else {
                  failedFiles.push({
                    file_path: it.sourcePath,
                    status: "ERROR",
                    message: it.error || "Gagal memproses file."
                  });
                }
              }
              if (err && !failedFiles.length) {
                failedFiles.push({
                  file_path: files[0] || "",
                  status: "ERROR",
                  message: err.message || String(err)
                });
              }

              writeJsxResult(requestId, {
                requestId: requestId,
                ok: !err && failedFiles.length === 0,
                okCount: completedFiles.length,
                errorCount: failedFiles.length,
                completedFiles: completedFiles,
                failedFiles: failedFiles
              });
              delete claimed[keyName];
            }
          });
        })(reqObj, fname);
      }
    }

    var controlFilePath = path.join(engine.getDefaultStateDir(), "backup_control.json");

    function handleBackupControlCommand(cmd) {
      if (!cmd || typeof cmd !== "object") return;
      var action = String(cmd.action || "");
      var jobId = cmd.jobId ? String(cmd.jobId) : "";
      if (action === "cancelAll") {
        engine.appendDebugLog("CONTROL", "Received cancelAll for jobId=" + (jobId || "*"));
        engine.cancelJob(jobId);
      } else if (action === "cancelItem" && typeof cmd.index === "number") {
        engine.appendDebugLog("CONTROL", "Received cancelItem index=" + cmd.index + " for jobId=" + (jobId || "*"));
        engine.cancelItem(jobId, cmd.index);
      } else if (action === "retryAll") {
        engine.appendDebugLog("CONTROL", "Received retryAll for jobId=" + (jobId || "*"));
        engine.retryAll(jobId, dispatchBackupStateEvent);
      } else if (action === "retryItem" && typeof cmd.index === "number") {
        engine.appendDebugLog("CONTROL", "Received retryItem index=" + cmd.index + " for jobId=" + (jobId || "*"));
        engine.retryItem(jobId, cmd.index, dispatchBackupStateEvent);
      } else if (action === "restoreAll") {
        engine.appendDebugLog("CONTROL", "Received restoreAll for jobId=" + (jobId || "*"));
        engine.restoreAll(jobId, dispatchBackupStateEvent);
      } else if (action === "restoreItem" && typeof cmd.index === "number") {
        engine.appendDebugLog("CONTROL", "Received restoreItem index=" + cmd.index + " for jobId=" + (jobId || "*"));
        engine.restoreItem(jobId, cmd.index, dispatchBackupStateEvent);
      }
    }

    function pollControlFile() {
      try {
        if (!fs.existsSync(controlFilePath)) return;
        var raw = fs.readFileSync(controlFilePath, "utf8");
        try { fs.unlinkSync(controlFilePath); } catch (eRm) { }
        if (!raw || !raw.trim()) return;
        handleBackupControlCommand(JSON.parse(raw));
      } catch (eCtrl) { }
    }

    var _openedConfirmReqIds = {};
    var _notifiedConfirmResIds = {};
    // Bersihkan sisa file request/result lama saat panel baru dibuka agar dialog tidak muncul sendiri
    try {
      var _initReqDir = path.join(os.homedir(), "AppData", "Roaming", "QuickExportManager", "jsx_confirm_requests");
      if (fs.existsSync(_initReqDir)) {
        fs.readdirSync(_initReqDir).forEach(function (f) {
          if (/\.json$/i.test(f)) {
            try { fs.unlinkSync(path.join(_initReqDir, f)); } catch (eRmInit) { }
          }
        });
      }
      var _initResDir = path.join(os.homedir(), "AppData", "Roaming", "QuickExportManager", "jsx_confirm_results");
      if (fs.existsSync(_initResDir)) {
        fs.readdirSync(_initResDir).forEach(function (f) {
          if (/\.json$/i.test(f)) {
            _notifiedConfirmResIds[f] = true;
          }
        });
      }
    } catch (eCleanInit) { }
    function appendConfirmDebugLog(msg) {
      try {
        var logPath = path.join(os.homedir(), "AppData", "Roaming", "QuickExportManager", "confirm_debug_log.txt");
        fs.appendFileSync(logPath, "[" + new Date().toISOString() + "] [PANEL] " + msg + "\r\n", "utf8");
      } catch (eLog) { }
    }
    function notifyExtendScriptConfirmDone(reqId) {
      var safeId = String(reqId || "").replace(/[^a-zA-Z0-9_\-\.]/g, "");
      if (!safeId || !cs) return;
      _notifiedConfirmResIds[safeId + ".json"] = true;
      try {
        var resFile = path.join(os.homedir(), "AppData", "Roaming", "QuickExportManager", "jsx_confirm_results", safeId + ".json");
        if (fs.existsSync(resFile)) {
          var parsedRes = JSON.parse(fs.readFileSync(resFile, "utf8"));
          if (parsedRes && parsedRes.action === "render") {
            var dirToSave = parsedRes.confirmedFinalDir || parsedRes.confirmedOutputFolderPath || "";
            if (dirToSave) {
              dirToSave = String(dirToSave).replace(/^\/([a-zA-Z])\//, function (_, d) { return d.toUpperCase() + ":/"; }).replace(/\//g, "\\");
              config.lastOutputDir = dirToSave;
              saveConfig(true);
            }
          }
        }
      } catch (eLastDir) { }
      cs.evalScript("if (typeof $.global.__stanserCepConfirmResolve === 'function') { $.global.__stanserCepConfirmResolve('" + safeId + "'); } else if (typeof $.global.__stanserCepConfirmPoll === 'function') { $.global.__stanserCepConfirmPoll('" + safeId + "'); }");
    }
    function pollConfirmRequests() {
      try {
        var reqDir = path.join(os.homedir(), "AppData", "Roaming", "QuickExportManager", "jsx_confirm_requests");
        if (fs.existsSync(reqDir)) {
          var files = fs.readdirSync(reqDir).filter(function (f) { return /\.json$/i.test(f); });
          if (files.length > 0) {
            var latest = files[files.length - 1];
            if (!_openedConfirmReqIds[latest]) {
              _openedConfirmReqIds[latest] = true;
              appendConfirmDebugLog("Found request: " + latest + " -> calling requestOpenExtension(com.anmax.quickexportmanager.confirm)");
              try {
                cs.requestOpenExtension("com.anmax.quickexportmanager.confirm", "");
                appendConfirmDebugLog("requestOpenExtension returned without throwing.");
              } catch (eReq) {
                appendConfirmDebugLog("requestOpenExtension ERROR: " + (eReq && eReq.message ? eReq.message : String(eReq)));
              }
            }
          }
        }
        var cResDir = path.join(os.homedir(), "AppData", "Roaming", "QuickExportManager", "jsx_confirm_results");
        if (fs.existsSync(cResDir)) {
          var resFiles = fs.readdirSync(cResDir).filter(function (f) { return /\.json$/i.test(f); });
          resFiles.forEach(function (rf) {
            if (!_notifiedConfirmResIds[rf]) {
              _notifiedConfirmResIds[rf] = true;
              notifyExtendScriptConfirmDone(rf.replace(/\.json$/i, ""));
            }
          });
        }
      } catch (ePollConf) {
        appendConfirmDebugLog("pollConfirmRequests ERROR: " + String(ePollConf));
      }
    }
    var _aeBridgeWatchers = [];
    function watchDirEventDriven(dirPath, onChange) {
      try {
        if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
        var w = fs.watch(dirPath, function () { onChange(); });
        _aeBridgeWatchers.push(w);
      } catch (eWatch) { }
    }
    watchDirEventDriven(path.join(os.homedir(), "AppData", "Roaming", "QuickExportManager", "jsx_confirm_requests"), pollConfirmRequests);
    watchDirEventDriven(path.join(os.homedir(), "AppData", "Roaming", "QuickExportManager", "jsx_confirm_results"), pollConfirmRequests);
    watchDirEventDriven(reqDir, processPendingRequests);
    watchDirEventDriven(engine.getDefaultStateDir(), pollControlFile);
    window.addEventListener("beforeunload", function () {
      _aeBridgeWatchers.forEach(function (w) { try { w.close(); } catch (e) { } });
      _aeBridgeWatchers = [];
    });

    if (typeof cs.addEventListener === "function") {
      cs.addEventListener("com.anmax.quickexportmanager.jsx.confirm_request", function (ev) {
        appendConfirmDebugLog("Event jsx.confirm_request received: " + (ev && ev.data ? ev.data : ""));
        pollConfirmRequests();
      });
      cs.addEventListener("com.anmax.quickexportmanager.confirm_done", function (ev) {
        var doneId = ev && ev.data ? String(ev.data).trim() : "";
        if (doneId) notifyExtendScriptConfirmDone(doneId);
      });
      cs.addEventListener(engine.EVENT_JSX_BACKUP_REQUEST, function () {
        processPendingRequests();
      });
      if (engine.EVENT_BACKUP_CONTROL) {
        cs.addEventListener(engine.EVENT_BACKUP_CONTROL, function (ev) {
          try {
            var payload = ev && ev.data ? (typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data) : null;
            handleBackupControlCommand(payload);
          } catch (eParse) { }
        });
      }
    }
    processPendingRequests();
    engine.appendDebugLog("JSX_BRIDGE", "JSX backup bridge active (dir=" + reqDir + ")");
  }

  initJsxBackupBridge();

  function getNextVersionInfo(outPath) {
    var dir = path.dirname(outPath);
    var ext = path.extname(outPath);
    var base = path.basename(outPath, ext);
    var v = 1;
    var candidate = outPath;
    while (fs.existsSync(candidate)) {
      var tag = "_v" + (v < 10 ? "0" + v : v);
      candidate = path.join(dir, base + tag + ext);
      v++;
    }
    var finalTag = "_v" + ((v - 1) < 10 ? "0" + (v - 1) : (v - 1));
    return { path: candidate, tag: finalTag };
  }

  function executeSingleExport(preset, seqOverride, onDone, skipFolderWarn) {
    refreshContext(function () {
      if (isAE && !ctx.projectDir) {
        showStatus("Project After Effects belum disimpan. Silakan Save (.aep) terlebih dahulu sebelum export.", "error");
        if (typeof onDone === "function") onDone(false);
        return;
      }
      if (!seqOverride && !ctx.hasSequence) {
        showStatus("Tidak ada " + termSeqLower + " aktif untuk di-export.", "error");
        if (onDone) onDone(false);
        return;
      }

      var prevSeqName = ctx.sequenceName;
      if (seqOverride && seqOverride.name) {
        ctx.sequenceName = seqOverride.name;
      }
      var outPath = buildOutputPath(preset);
      ctx.sequenceName = prevSeqName;

      function dispatchExport(finalOutPath, forceOverwrite) {
        var payload = isAE ? {
          eprPath: preset.eprPath,
          outputPath: finalOutPath,
          mode: config.mode === "premiere" ? "direct" : "ame",
          range: parseInt(config.aeWorkArea !== undefined ? config.aeWorkArea : 0, 10) === 2 ? "workarea" : "comp",
          conflict: forceOverwrite ? "overwrite" : config.conflict,
          sequenceId: seqOverride ? seqOverride.id : "",
          sequenceName: seqOverride ? seqOverride.name : "",
          aeOutputModule: preset.aeOutputModule || "",
          expectedExt: preset.ext || ""
        } : {
          eprPath: preset.eprPath,
          outputPath: finalOutPath,
          mode: config.mode,
          workArea: parseInt(config.workArea, 10),
          overwrite: forceOverwrite,
          sequenceNodeId: seqOverride ? seqOverride.nodeId : ""
        };

        if (!onDone) {
          var startMsg = isAE
            ? (config.mode === "premiere" ? "Menambahkan ke AE Render Queue..." : "Menambahkan ke antrean Media Encoder...")
            : "Memulai export...";
          showStatus(startMsg, "success");
        }
        var script =
          "QE_exportSequence(" + JSON.stringify(JSON.stringify(payload)) + ")";
        cs.evalScript(script, function (res) {
          var ok = false;
          try {
            var r = JSON.parse(res);
            ok = !!r.ok;
            if (r.ok && r.outputPath) {
              config.lastOutputDir = path.dirname(r.outputPath);
              saveConfig(true);
            }
            if (!onDone) {
              if (r.ok) {
                var label =
                  r.mode === "ame"
                    ? "Terkirim ke Media Encoder: "
                    : (isAE ? "Ditambahkan ke AE Render Queue: " : "Export selesai: ");
                var tmplNote = (isAE && r.usedTemplate) ? (" [" + r.usedTemplate + "]") : "";
                showStatus(label + path.basename(r.outputPath) + tmplNote, "success");
              } else {
                showStatus(r.error || "Export gagal.", "error");
              }
            }
          } catch (e) {
            if (!onDone) showStatus("Error membaca respon " + (isAE ? "After Effects" : "Premiere") + ": " + res, "error");
          }
          if (onDone) onDone(ok);
        });
      }

      function checkConflictAndDispatch() {
        if (config.conflict === "ask" && fs.existsSync(outPath)) {
          var verInfo = getNextVersionInfo(outPath);
          var cModal = document.getElementById("conflictModal");
          document.getElementById("conflictFileName").textContent =
            "File \"" + path.basename(outPath) + "\" sudah ada di folder tujuan.";
          document.getElementById("btnConflictNew").textContent = "New (" + verInfo.tag + ")";
          document.getElementById("btnConflictBackup").classList.toggle("hidden", config.showConflictBackup === false);
          document.getElementById("btnConflictNew").classList.toggle("hidden", config.showConflictNew === false);
          document.getElementById("btnConflictReplace").classList.toggle("hidden", config.showConflictReplace === false);
          cModal.classList.remove("hidden");

          document.getElementById("btnConflictCancel").onclick = function () {
            cModal.classList.add("hidden");
            if (!onDone) showStatus(isAE ? "Antrean dibatalkan." : "Export dibatalkan.", "error");
            if (onDone) onDone(false, true);
          };
          document.getElementById("btnConflictBackup").onclick = function () {
            cModal.classList.add("hidden");
            if (!onDone) showStatus("Mem-backup file lama sebelum export...", "success");
            backupExistingFile(outPath, function (err, summary) {
              if (err || !summary || summary.errorCount > 0 || summary.okCount === 0) {
                var itemErr = (summary && Array.isArray(summary.items) && summary.items[0] && summary.items[0].error) || "";
                var msg = (err && err.message) || itemErr || "Proses backup file lama gagal.";
                if (!onDone) showStatus("Gagal backup file lama: " + msg, "error");
                if (onDone) onDone(false);
                return;
              }
              dispatchExport(outPath, true);
            });
          };
          document.getElementById("btnConflictNew").onclick = function () {
            cModal.classList.add("hidden");
            dispatchExport(verInfo.path, false);
          };
          document.getElementById("btnConflictReplace").onclick = function () {
            cModal.classList.add("hidden");
            dispatchExport(outPath, true);
          };
          return;
        }

        dispatchExport(outPath, config.conflict === "overwrite");
      }

      var activeRel = ((preset.relPath || "").trim() || (config.globalRelPath || "").trim());
      var outDir = path.dirname(outPath);
      if (!skipFolderWarn && config.warnFolderMismatch !== false && activeRel.indexOf("..") !== -1 && !fs.existsSync(outDir)) {
        var upCount = (activeRel.match(/\.\./g) || []).length;
        var fModal = document.getElementById("folderMismatchModal");
        var visEl = document.getElementById("folderMismatchVisual");
        var cleanTarget = activeRel.replace(/^(\.\.[\\/])+/, "");
        var curProj = ctx.projectPath || ctx.projectDir || "Project belum disimpan";
        var existingPart = outDir;
        while (existingPart && !fs.existsSync(existingPart)) {
          var parentDir = path.dirname(existingPart);
          if (parentDir === existingPart) break;
          existingPart = parentDir;
        }
        var missingPart = outDir.indexOf(existingPart) === 0 ? outDir.slice(existingPart.length) : "";
        var pathHtml =
          '<span style="color:#fff;">' + escapeHtml(existingPart) + '</span>' +
          (missingPart ? '<span style="color:#ff8a8a; font-weight:600;">' + escapeHtml(missingPart) + '</span>' : '');
        visEl.innerHTML =
          '<div style="background:#181818; border:1px solid #2e2e2e; border-radius:5px; padding:8px;">' +
          '<div style="font-size:10px; color:#888; text-transform:uppercase; margin-bottom:4px;">Aturan Preset</div>' +
          '<div style="display:flex; align-items:center; flex-wrap:wrap; gap:5px; font-size:11px; color:#ddd;">' +
          '<span>Lokasi ' + termProjExt + '</span>' +
          '<span style="color:#666;">→</span>' +
          '<span style="background:#26384d; color:#8ab4f8; padding:2px 6px; border-radius:3px; font-size:10px; font-weight:600;">▲ Naik ' + upCount + ' folder</span>' +
          '<span style="color:#666;">→</span>' +
          '<span style="color:#fff; font-weight:600;">📁 ' + escapeHtml(cleanTarget || ".") + '</span>' +
          '</div>' +
          '</div>' +
          '<div style="background:#181818; border:1px solid #4a3b18; border-left:3px solid #f2c94c; border-radius:5px; padding:8px;">' +
          '<div style="font-size:10px; color:#f2c94c; text-transform:uppercase; font-weight:600; margin-bottom:5px;">Project Saat Ini</div>' +
          '<div style="font-size:10px; color:#999; margin-bottom:4px; word-break:break-word;">📄 ' + escapeHtml(curProj) + '</div>' +
          '<div style="display:flex; align-items:center; flex-wrap:wrap; gap:5px; font-size:11px; word-break:break-word;">' +
          '<span>📁 ' + pathHtml + '</span>' +
          '<span style="background:#4a2323; color:#ff8a8a; padding:1px 6px; border-radius:3px; font-size:9px; font-weight:600; white-space:nowrap;">Folder Belum Ada</span>' +
          '</div>' +
          '</div>';
        fModal.classList.remove("hidden");

        document.getElementById("btnFolderCancel").onclick = function () {
          fModal.classList.add("hidden");
          if (!onDone) showStatus(isAE ? "Antrean dibatalkan." : "Export dibatalkan.", "error");
          if (onDone) onDone(false, true);
        };
        document.getElementById("btnFolderProceed").onclick = function () {
          fModal.classList.add("hidden");
          if (onDone && typeof onDone.onFolderApproved === "function") {
            onDone.onFolderApproved();
          }
          checkConflictAndDispatch();
        };
        return;
      }

      checkConflictAndDispatch();
    });
  }

  function splitRelPathForAEConfirm(rawRelPath, projDir) {
    var raw = String(rawRelPath || "").trim().replace(/\\/g, "/");
    if (!raw) return { baseAbsPath: "", subfolderChain: [] };
    var segs = raw.split("/");
    var baseSegs = [];
    var chain = [];
    var hitToken = false;
    var projClean = sanitizeName((ctx.projectName || "Project").replace(/\.(prproj|aepx?)$/i, ""));
    var seqClean = sanitizeName(ctx.sequenceName || termSeq);

    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (!s) continue;
      var hasTok = /\{(?:date|time|prev_time|sc|seq|proj)\}/i.test(s);
      if (!hitToken && !hasTok) {
        baseSegs.push(s);
      } else {
        hitToken = true;
        var low = s.toLowerCase();
        if (low === "{date}") chain.push({ mode: 9, custom: "" });
        else if (low === "{time}") chain.push({ mode: 10, custom: "" });
        else if (low === "{prev_time}") chain.push({ mode: 2, custom: "" });
        else if (low === "{sc}") chain.push({ mode: 3, custom: "" });
        else if (low === "{proj}") chain.push({ mode: 7, custom: projClean });
        else if (low === "{seq}") chain.push({ mode: 7, custom: seqClean });
        else chain.push({ mode: 7, custom: formatTokens(s, "") });
      }
    }
    var baseRel = baseSegs.join("/");
    var baseAbs = "";
    if (baseRel && projDir) {
      baseAbs = path.resolve(projDir, baseRel).replace(/\\/g, "/");
    } else if (baseRel) {
      baseAbs = baseRel;
    }
    return { baseAbsPath: baseAbs, subfolderChain: chain };
  }

  function runExport(preset) {
    if (isAE) {
      var aeRange = parseInt(config.aeWorkArea !== undefined ? config.aeWorkArea : 0, 10) === 2 ? "workarea" : "comp";
      var aeConflict = config.conflict || "ask";
      if (preset.stanserScript) {
        runStanserAEScript(preset.stanserScript, "", {
          range: aeRange,
          conflict: aeConflict,
          dateFormat: config.dateFormat || "YYMMDD",
          timeFormat: config.timeFormat || "HH.mm"
        });
        return;
      }
      if (!preset.aeOutputModule) {
        showStatus("Output Module Template AE belum dipilih pada preset ini.", "error");
        return;
      }
      refreshContext(function () {
        var effectiveRel = (preset.relPath || "").trim() || (config.globalRelPath || "").trim();
        var splitInfo = splitRelPathForAEConfirm(effectiveRel, ctx.projectDir || "");
        runStanserAEScript("RenderPass/_modular/renderpass_output.jsx", "", {
          presetId: preset.id || "",
          presetName: preset.name || "Default",
          outputModule: preset.aeOutputModule,
          overrideBaseAbsPath: splitInfo.baseAbsPath,
          overrideSubfolderChain: splitInfo.subfolderChain,
          template: preset.template || "{seq}",
          globalPrefix: config.globalPrefix || "",
          globalSuffix: config.globalSuffix || "",
          dateFormat: config.dateFormat || "YYMMDD",
          timeFormat: config.timeFormat || "HH.mm",
          range: aeRange,
          conflict: aeConflict
        });
      });
      return;
    }
    if (!isAE && !fs.existsSync(preset.eprPath)) {
      showStatus("File .epr tidak ditemukan: " + preset.eprPath, "error");
      return;
    }

    showStatus("Memeriksa " + termSeqLower + "...", "success");
    cs.evalScript("QE_getSelectedSequences()", function (selRes) {
      var selected = [];
      try { selected = JSON.parse(selRes || "[]"); } catch (e) { selected = []; }

      if (selected.length > 1) {
        var modal = document.getElementById("multiSeqModal");
        var listEl = document.getElementById("multiSeqList");
        var subEl = document.getElementById("multiSeqSubtitle");
        var progWrap = document.getElementById("multiSeqProgressWrap");
        var progBar = document.getElementById("multiSeqProgressBar");
        var btnCancel = document.getElementById("btnMultiSeqCancel");
        var btnActive = document.getElementById("btnMultiSeqActive");
        var btnAll = document.getElementById("btnMultiSeqAll");

        document.getElementById("multiSeqTitle").textContent = isAE
          ? ("Antrekan " + selected.length + " " + termSeq + " Terpilih?")
          : ("Export " + selected.length + " " + termSeq + " Terpilih?");
        subEl.textContent = "Terdeteksi beberapa " + termSeqLower + " terpilih di Project Panel:";
        progWrap.classList.add("hidden");
        progBar.style.width = "0%";
        listEl.innerHTML = selected.map(function (s, idx) {
          return "<div>" + (idx + 1) + ". " + escapeHtml(s.name) + "</div>";
        }).join("");
        btnCancel.classList.remove("hidden");
        btnActive.classList.remove("hidden");
        btnAll.classList.remove("hidden");
        btnAll.textContent = (isAE ? "Queue All (" : "Export All (") + selected.length + ")";
        modal.classList.remove("hidden");

        btnCancel.onclick = function () {
          modal.classList.add("hidden");
        };
        btnActive.onclick = function () {
          modal.classList.add("hidden");
          executeSingleExport(preset, null);
        };
        btnAll.onclick = function () {
          var batchCanceled = false;
          var folderApproved = false;
          var states = selected.map(function () { return "pending"; });
          var idx = 0;
          var okCount = 0;

          function renderBatchList() {
            listEl.innerHTML = selected.map(function (s, i) {
              var st = states[i];
              var icon = "○ ";
              var color = "#888";
              if (st === "running") { icon = "⏳ "; color = "#8ab4f8"; }
              else if (st === "done") { icon = "✓ "; color = "#6fcf97"; }
              else if (st === "failed") { icon = "✗ "; color = "#ff8a8a"; }
              else if (st === "canceled") { icon = "⊘ "; color = "#f2c94c"; }
              return '<div style="color:' + color + ';">' + icon + escapeHtml(s.name) + "</div>";
            }).join("");
          }

          document.getElementById("multiSeqTitle").textContent = (isAE ? "Batch Queue (" : "Batch Export (") + selected.length + " " + termSeq + ")";
          subEl.textContent = "Sedang memproses...";
          progWrap.classList.remove("hidden");
          progBar.style.width = "0%";
          btnActive.classList.add("hidden");
          btnAll.classList.add("hidden");
          btnCancel.classList.remove("hidden");
          btnCancel.textContent = "Cancel";
          btnCancel.onclick = function () {
            batchCanceled = true;
            subEl.textContent = isAE ? "Membatalkan setelah antrean ini..." : ("Membatalkan setelah " + termSeqLower + " ini selesai...");
          };

          function playDoneSound(hasError) {
            if (config.playBatchSound === false) return;
            try {
              var execFile = require("child_process").execFile;
              var snd = hasError ? "Exclamation" : "Asterisk";
              execFile("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", "[System.Media.SystemSounds]::" + snd + ".Play()"]);
            } catch (e) { }
          }

          function next() {
            if (batchCanceled) {
              for (var k = idx; k < selected.length; k++) {
                states[k] = "canceled";
              }
              renderBatchList();
              progBar.style.width = "100%";
              document.getElementById("multiSeqTitle").textContent = (isAE ? "Batch Queue Canceled (" : "Batch Export Canceled (") + okCount + "/" + selected.length + ")";
              subEl.textContent = "Proses dibatalkan oleh user.";
              btnCancel.classList.add("hidden");
              btnAll.classList.remove("hidden");
              btnAll.textContent = "OK";
              btnAll.onclick = function () { modal.classList.add("hidden"); };
              playDoneSound(true);
              return;
            }
            if (idx >= selected.length) {
              progBar.style.width = "100%";
              if (isAE) {
                var aeTargetName = config.mode === "premiere" ? "AE Render Queue" : "Media Encoder";
                document.getElementById("multiSeqTitle").textContent = "Ditambahkan ke Antrean (" + okCount + "/" + selected.length + ")";
                subEl.textContent = okCount === selected.length
                  ? ("Semua " + termSeqLower + " berhasil ditambahkan ke " + aeTargetName + ".")
                  : "Selesai menambahkan antrean dengan beberapa catatan.";
              } else {
                document.getElementById("multiSeqTitle").textContent = "Batch Export Selesai (" + okCount + "/" + selected.length + ")";
                subEl.textContent = okCount === selected.length ? "Semua " + termSeqLower + " berhasil diproses." : "Selesai dengan beberapa catatan.";
              }
              btnCancel.classList.add("hidden");
              btnAll.classList.remove("hidden");
              btnAll.textContent = "OK";
              btnAll.onclick = function () { modal.classList.add("hidden"); };
              playDoneSound(okCount < selected.length);
              return;
            }

            var curIdx = idx++;
            var seq = selected[curIdx];
            states[curIdx] = "running";
            renderBatchList();
            progBar.style.width = Math.round((curIdx / selected.length) * 100) + "%";

            var cb = function (ok, userCanceled) {
              if (userCanceled) {
                states[curIdx] = "canceled";
                batchCanceled = true;
                renderBatchList();
                next();
                return;
              }
              states[curIdx] = ok ? "done" : "failed";
              if (ok) okCount++;
              renderBatchList();
              progBar.style.width = Math.round(((curIdx + 1) / selected.length) * 100) + "%";

              if (!ok && !isAE && config.mode === "premiere" && !batchCanceled && idx < selected.length) {
                subEl.textContent = "Render berhenti/dibatalkan pada \"" + seq.name + "\". Pilih tindakan:";
                btnCancel.classList.remove("hidden");
                btnCancel.textContent = "Stop All";
                btnActive.classList.remove("hidden");
                btnActive.textContent = "Retry";
                btnAll.classList.remove("hidden");
                btnAll.textContent = "Continue";

                btnCancel.onclick = function () {
                  btnActive.classList.add("hidden");
                  btnAll.classList.add("hidden");
                  batchCanceled = true;
                  next();
                };
                btnActive.onclick = function () {
                  btnActive.classList.add("hidden");
                  btnAll.classList.add("hidden");
                  btnCancel.textContent = "Cancel";
                  btnCancel.onclick = function () {
                    batchCanceled = true;
                    subEl.textContent = isAE ? "Membatalkan setelah antrean ini..." : ("Membatalkan setelah " + termSeqLower + " ini selesai...");
                  };
                  subEl.textContent = "Mengulang \"" + seq.name + "\"...";
                  idx = curIdx;
                  next();
                };
                btnAll.onclick = function () {
                  btnActive.classList.add("hidden");
                  btnAll.classList.add("hidden");
                  btnCancel.textContent = "Cancel";
                  btnCancel.onclick = function () {
                    batchCanceled = true;
                    subEl.textContent = isAE ? "Membatalkan setelah antrean ini..." : ("Membatalkan setelah " + termSeqLower + " ini selesai...");
                  };
                  subEl.textContent = "Melanjutkan antrean...";
                  next();
                };
                return;
              }

              next();
            };
            cb.onFolderApproved = function () { folderApproved = true; };
            executeSingleExport(preset, seq, cb, folderApproved);
          }
          next();
        };
        return;
      }

      executeSingleExport(preset, null);
    });
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function initUI() {
    // Tabs
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.querySelectorAll(".tab-btn").forEach(function (b) {
          b.classList.remove("active");
        });
        btn.classList.add("active");
        var target = btn.getAttribute("data-tab");
        ["export", "presets", "settings", "ae-render", "ae-tools"].forEach(function (t) {
          var el = document.getElementById("tab-" + t);
          if (!el) return;
          if (t === target) el.classList.remove("hidden");
          else el.classList.add("hidden");
        });
        updateAEGlobalBarVisibility(target);
      });
    });

    // Mode toggle
    document.querySelectorAll("#modeToggle .toggle-btn").forEach(function (btn) {
      if (btn.getAttribute("data-val") === config.mode) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
      btn.addEventListener("click", function () {
        document
          .querySelectorAll("#modeToggle .toggle-btn")
          .forEach(function (b) {
            b.classList.remove("active");
          });
        btn.classList.add("active");
        config.mode = btn.getAttribute("data-val");
        saveConfig();
      });
    });

    // Selects
    var advBtn = document.getElementById("btnToggleAdv");
    var advBox = document.getElementById("advOptions");
    advBtn.addEventListener("click", function () {
      var isHidden = advBox.classList.toggle("hidden");
      advBtn.style.color = isHidden ? "" : "#1473e6";
    });

    var workSel = document.getElementById("workAreaSelect");
    if (isAE) {
      var aeWa = config.aeWorkArea !== undefined ? config.aeWorkArea : 0;
      workSel.value = String(aeWa === 1 ? 0 : aeWa);
    } else {
      workSel.value = String(config.workArea !== undefined ? config.workArea : 1);
    }
    workSel.addEventListener("change", function () {
      if (isAE) config.aeWorkArea = parseInt(workSel.value, 10);
      else config.workArea = parseInt(workSel.value, 10);
      saveConfig();
    });

    var confSel = document.getElementById("conflictSelect");
    confSel.value = config.conflict || "increment";
    confSel.addEventListener("change", function () {
      config.conflict = confSel.value;
      saveConfig();
    });

    // Global settings
    document.getElementById("globalRelPath").value = config.globalRelPath || "";
    document.getElementById("globalPrefix").value = config.globalPrefix || "";
    document.getElementById("globalSuffix").value = config.globalSuffix || "";
    document.getElementById("globalDateFormat").value = config.dateFormat || "YYMMDD";
    document.getElementById("globalTimeFormat").value = config.timeFormat || "HH.mm";
    document.getElementById("syncFolderPath").value = loadSyncFolder();

    document.getElementById("btnBrowseSyncFolder").addEventListener("click", function () {
      var execFile = require("child_process").execFile;
      var psScript =
        "Add-Type -AssemblyName System.Windows.Forms; " +
        "$d = New-Object System.Windows.Forms.OpenFileDialog; " +
        "$d.Title = 'Pilih Sync Folder (lalu klik Open)'; " +
        "$d.ValidateNames = $false; $d.CheckFileExists = $false; $d.CheckPathExists = $true; " +
        "$d.FileName = 'Pilih Folder Ini'; " +
        "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output ([System.IO.Path]::GetDirectoryName($d.FileName)) }";
      execFile("powershell.exe", ["-NoProfile", "-STA", "-WindowStyle", "Hidden", "-Command", psScript], function (err, stdout) {
        if (!err && stdout && stdout.trim()) {
          document.getElementById("syncFolderPath").value = stdout.trim();
        }
      });
    });

    function syncGlobalInputsFromConfig() {
      document.getElementById("globalRelPath").value = config.globalRelPath || "";
      document.getElementById("globalPrefix").value = config.globalPrefix || "";
      document.getElementById("globalSuffix").value = config.globalSuffix || "";
      document.getElementById("globalDateFormat").value = config.dateFormat || "YYMMDD";
      document.getElementById("globalTimeFormat").value = config.timeFormat || "HH.mm";
      if (typeof syncCompactTokenEditorFromInput === "function") {
        syncCompactTokenEditorFromInput("globalRelPath");
        syncCompactTokenEditorFromInput("globalPrefix");
        syncCompactTokenEditorFromInput("globalSuffix");
      }
    }

    document.getElementById("btnSaveGlobal").addEventListener("click", function () {
      var sf = document.getElementById("syncFolderPath").value.trim();
      var prevSf = loadSyncFolder();
      saveSyncFolder(sf);

      if (sf && sf !== prevSf && pullFromSyncFolder()) {
        syncGlobalInputsFromConfig();
        renderPresetList("manage");
        renderPresetList("export");
        showStatus("Tersinkron dari Sync Folder!", "success");
        return;
      }

      config.globalRelPath = document.getElementById("globalRelPath").value.trim();
      config.globalPrefix = document.getElementById("globalPrefix").value;
      config.globalSuffix = document.getElementById("globalSuffix").value;
      config.dateFormat = document.getElementById("globalDateFormat").value.trim() || "YYMMDD";
      config.timeFormat = document.getElementById("globalTimeFormat").value.trim() || "HH.mm";
      saveConfig();
      renderPresetList("export");
      showStatus("Global setup tersimpan!", "success");
    });

    document.getElementById("btnSyncNow").addEventListener("click", function () {
      var sf = document.getElementById("syncFolderPath").value.trim();
      saveSyncFolder(sf);
      if (!sf) {
        showStatus("Pilih Sync Folder terlebih dahulu.", "error");
        return;
      }
      if (pullFromSyncFolder()) {
        syncGlobalInputsFromConfig();
        renderPresetList("manage");
        renderPresetList("export");
        showStatus("Data terbaru berhasil ditarik dari Sync Folder!", "success");
      } else {
        showStatus("Sudah versi terbaru (tidak ada perubahan baru).", "success");
      }
    });

    // Browse Folder helper (Modern Windows Explorer via PowerShell OpenFileDialog)
    function browseFolderToInput(inputId) {
      showStatus("Please wait...", "success");
      var execFile = require("child_process").execFile;
      var startDir = ctx.projectDir || os.homedir();
      var psScript =
        "Add-Type -AssemblyName System.Windows.Forms; " +
        "$d = New-Object System.Windows.Forms.OpenFileDialog; " +
        "$d.Title = 'Pilih Folder Output (lalu klik Open)'; " +
        "$d.InitialDirectory = '" + startDir.replace(/'/g, "''") + "'; " +
        "$d.ValidateNames = $false; " +
        "$d.CheckFileExists = $false; " +
        "$d.CheckPathExists = $true; " +
        "$d.FileName = 'Pilih Folder Ini'; " +
        "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output ([System.IO.Path]::GetDirectoryName($d.FileName)) }";

      execFile(
        "powershell.exe",
        ["-NoProfile", "-STA", "-WindowStyle", "Hidden", "-Command", psScript],
        function (err, stdout) {
          if (err || !stdout) return;
          var folderPath = stdout.trim();
          if (!folderPath) return;
          var val = folderPath;
          if (ctx.projectDir) {
            var rel = path.relative(ctx.projectDir, folderPath);
            val = rel === "" ? "." : rel;
          }
          document.getElementById(inputId).value = val;
          if (typeof syncCompactTokenEditorFromInput === "function") {
            syncCompactTokenEditorFromInput(inputId);
          }
        }
      );
    }

    document.getElementById("btnBrowsePresetFolder").addEventListener("click", function () {
      browseFolderToInput("presetRelPath");
    });

    document.getElementById("btnBrowseGlobalFolder").addEventListener("click", function () {
      browseFolderToInput("globalRelPath");
    });

    var aeOmInput = document.getElementById("presetAeOutputModule");
    var aeOmDrop = document.getElementById("aeOmDropdown");
    function getAeOmCategory(name) {
      var u = String(name || "").toUpperCase();
      if (u.indexOf("H.264") !== -1 || u.indexOf("H264") !== -1 || u.indexOf("MP4") !== -1) return "H.264 / MP4";
      if (u.indexOf("HIGH QUALITY") !== -1 || u.indexOf("PRORES") !== -1 || u.indexOf("422") !== -1 || u.indexOf("4444") !== -1 || u.indexOf("MOV") !== -1) return "QuickTime / ProRes";
      if (u.indexOf("PNG") !== -1 || u.indexOf("JPEG") !== -1 || u.indexOf("TIFF") !== -1 || u.indexOf("PHOTOSHOP") !== -1 || u.indexOf("SEQUENCE") !== -1) return "Image Sequence";
      if (u.indexOf("AIFF") !== -1 || u.indexOf("WAV") !== -1 || u.indexOf("MP3") !== -1) return "Audio";
      if (u.indexOf("AVI") !== -1 || u.indexOf("LOSSLESS") !== -1) return "AVI / Lossless";
      return "Lainnya";
    }
    function applyAeOmSelection(val) {
      if (!val) return;
      if (aeOmInput) aeOmInput.value = val;
      if (!document.getElementById("presetName").value) {
        document.getElementById("presetName").value = val;
      }
      var upper = val.toUpperCase();
      var extSel = document.getElementById("presetExt");
      if (upper.indexOf("H.264") !== -1 || upper.indexOf("H264") !== -1 || upper.indexOf("MP4") !== -1) extSel.value = ".mp4";
      else if (upper.indexOf("PNG") !== -1) extSel.value = ".png";
      else if (upper.indexOf("JPEG") !== -1 || upper.indexOf("JPG") !== -1) extSel.value = ".jpg";
      else if (upper.indexOf("PSD") !== -1 || upper.indexOf("PHOTOSHOP") !== -1) extSel.value = ".psd";
      else if (upper.indexOf("TIFF") !== -1 || upper.indexOf("TIF") !== -1) extSel.value = ".tif";
      else if (upper.indexOf("AVI") !== -1 || upper.indexOf("LOSSLESS") !== -1) extSel.value = ".avi";
      else if (upper.indexOf("WAV") !== -1 || upper.indexOf("AIFF") !== -1) extSel.value = ".wav";
      else if (upper.indexOf("MP3") !== -1) extSel.value = ".mp3";
      else extSel.value = ".mov";
    }
    function renderAeOmDropdown(query) {
      if (!aeOmDrop) return;
      var norm = function (s) { return String(s || "").toLowerCase().replace(/[\s.\-_]+/g, ""); };
      var q = (query || "").trim().toLowerCase();
      var qNorm = norm(q);
      aeOmDrop.innerHTML = "";

      var makeBtn = document.createElement("button");
      makeBtn.type = "button";
      makeBtn.className = "dropdown-item";
      makeBtn.style.cssText = "color:#8ab4f8; font-weight:600; border-bottom:1px solid #3a3a3a;";
      makeBtn.textContent = "+ Make Preset Format Render...";
      makeBtn.onmousedown = function (e) {
        e.preventDefault();
        aeOmDrop.classList.add("hidden");
        cs.evalScript("QE_openOutputModuleTemplates()", function () {
          refreshAETemplates(true);
        });
      };
      aeOmDrop.appendChild(makeBtn);

      var items = _aeOutputModules.map(function (name) {
        return { name: name, category: getAeOmCategory(name) };
      }).filter(function (item) {
        if (!q) return true;
        return (
          item.name.toLowerCase().indexOf(q) !== -1 ||
          item.category.toLowerCase().indexOf(q) !== -1 ||
          norm(item.name).indexOf(qNorm) !== -1 ||
          norm(item.category).indexOf(qNorm) !== -1
        );
      });
      items.sort(function (a, b) {
        var c = a.category.localeCompare(b.category);
        return c !== 0 ? c : a.name.localeCompare(b.name);
      });

      if (!items.length) {
        var emptyEl = document.createElement("div");
        emptyEl.style.cssText = "padding:6px 10px; font-size:11px; color:#888;";
        emptyEl.textContent = "Tidak ada template yang cocok.";
        aeOmDrop.appendChild(emptyEl);
        return;
      }

      var lastCat = "";
      items.forEach(function (item) {
        if (item.category !== lastCat) {
          lastCat = item.category;
          var hdr = document.createElement("div");
          hdr.style.cssText = "padding:4px 10px; font-size:10px; font-weight:700; color:#8ab4f8; background:#222; text-transform:uppercase;";
          hdr.textContent = lastCat;
          aeOmDrop.appendChild(hdr);
        }
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dropdown-item";
        btn.textContent = item.name;
        btn.onmousedown = function (e) {
          e.preventDefault();
          applyAeOmSelection(item.name);
          aeOmDrop.classList.add("hidden");
        };
        aeOmDrop.appendChild(btn);
      });
    }
    if (aeOmInput && aeOmDrop) {
      aeOmInput.addEventListener("focus", function () {
        var q = _aeOutputModules.indexOf(aeOmInput.value.trim()) !== -1 ? "" : aeOmInput.value;
        renderAeOmDropdown(q);
        aeOmDrop.classList.remove("hidden");
      });
      aeOmInput.addEventListener("input", function () {
        renderAeOmDropdown(aeOmInput.value);
        aeOmDrop.classList.remove("hidden");
      });
      aeOmInput.addEventListener("blur", function () {
        setTimeout(function () { aeOmDrop.classList.add("hidden"); }, 150);
      });
    }

    function applyEprSelection(eprPath) {
      if (!eprPath) return;
      document.getElementById("presetEpr").value = eprPath;
      var base = path.basename(eprPath, ".epr");
      if (!document.getElementById("presetName").value) {
        document.getElementById("presetName").value = base;
      }
      var upper = base.toUpperCase();
      var extSel = document.getElementById("presetExt");
      if (upper.indexOf("MOV") !== -1 || upper.indexOf("PRORES") !== -1) extSel.value = ".mov";
      else if (upper.indexOf("MXF") !== -1) extSel.value = ".mxf";
      else if (upper.indexOf("WAV") !== -1) extSel.value = ".wav";
      else if (upper.indexOf("MP3") !== -1) extSel.value = ".mp3";
      else if (upper.indexOf("AVI") !== -1) extSel.value = ".avi";
      else extSel.value = ".mp4";
    }

    var _cachedEprList = null;
    function scanUserEprPresets() {
      if (_cachedEprList) return _cachedEprList;
      var results = [];
      var seen = {};
      var docsAdobe = path.join(os.homedir(), "Documents", "Adobe");
      ["Adobe Media Encoder", "Premiere Pro"].forEach(function (appFolder) {
        var appRoot = path.join(docsAdobe, appFolder);
        if (!fs.existsSync(appRoot)) return;
        try {
          fs.readdirSync(appRoot).forEach(function (ver) {
            var pRoot = path.join(appRoot, ver, "Presets");
            if (!fs.existsSync(pRoot)) return;
            function walk(dir, catName) {
              try {
                fs.readdirSync(dir).forEach(function (entry) {
                  if (entry === "StanserExportManager" || entry === "." || entry === "..") return;
                  var full = path.join(dir, entry);
                  try {
                    var st = fs.statSync(full);
                    if (st.isDirectory()) {
                      walk(full, entry);
                    } else if (entry.toLowerCase().endsWith(".epr")) {
                      var name = path.basename(entry, ".epr");
                      var key = catName + "::" + name;
                      if (!seen[key]) {
                        seen[key] = true;
                        results.push({ name: name, category: catName || "User Presets", path: full });
                      }
                    }
                  } catch (e) { }
                });
              } catch (e) { }
            }
            walk(pRoot, "User Presets");
          });
        } catch (e) { }
      });
      var progAdobe = path.join(process.env.ProgramFiles || "C:\\Program Files", "Adobe");
      if (fs.existsSync(progAdobe)) {
        try {
          fs.readdirSync(progAdobe).forEach(function (appDir) {
            if (/^Adobe (Media Encoder|Premiere Pro)/i.test(appDir)) {
              var sysPresets = path.join(progAdobe, appDir, "MediaIO", "systempresets");
              if (fs.existsSync(sysPresets)) {
                function decodeSysCat(folderName) {
                  var m = /^[0-9A-Fa-f]{8}_([0-9A-Fa-f]{8})$/.exec(folderName);
                  if (!m) return folderName;
                  var hex = m[1], ascii = "";
                  for (var hi = 0; hi < 8; hi += 2) {
                    ascii += String.fromCharCode(parseInt(hex.substr(hi, 2), 16));
                  }
                  ascii = ascii.trim();
                  var map = { AVIV: "AVI", H264: "H.264", MooV: "QuickTime", WAVE: "WAV", HEVC: "HEVC (H.265)", DNxH: "DNxHD / DNxHR" };
                  return map[ascii] || ascii || folderName;
                }
                (function walkSys(dir, catName) {
                  try {
                    fs.readdirSync(dir).forEach(function (entry) {
                      if (entry === "." || entry === "..") return;
                      var full = path.join(dir, entry);
                      try {
                        var st = fs.statSync(full);
                        if (st.isDirectory()) {
                          walkSys(full, decodeSysCat(entry));
                        } else if (entry.toLowerCase().endsWith(".epr")) {
                          var name = path.basename(entry, ".epr");
                          var key = catName + "::" + name;
                          if (!seen[key]) {
                            seen[key] = true;
                            results.push({ name: name, category: catName || "System Presets", path: full });
                          }
                        }
                      } catch (e) { }
                    });
                  } catch (e) { }
                })(sysPresets, "System Presets");
              }
            }
          });
        } catch (e) { }
      }
      results.sort(function (a, b) {
        if (a.category === "User Presets" && b.category !== "User Presets") return -1;
        if (b.category === "User Presets" && a.category !== "User Presets") return 1;
        var c = a.category.localeCompare(b.category);
        return c !== 0 ? c : a.name.localeCompare(b.name);
      });
      _cachedEprList = results;
      return results;
    }

    var eprSearchEl = document.getElementById("presetEpr");
    var eprDropEl = document.getElementById("eprPickerDropdown");
    function renderEprPickerDropdown(query) {
      if (!eprDropEl) return;
      var norm = function (s) { return String(s || "").toLowerCase().replace(/[\s.\-_]+/g, ""); };
      var q = (query || "").trim().toLowerCase();
      var qNorm = norm(q);
      var list = scanUserEprPresets().filter(function (item) {
        if (!q) return true;
        return (
          item.name.toLowerCase().indexOf(q) !== -1 ||
          item.category.toLowerCase().indexOf(q) !== -1 ||
          norm(item.name).indexOf(qNorm) !== -1 ||
          norm(item.category).indexOf(qNorm) !== -1
        );
      });
      eprDropEl.innerHTML = "";

      var makeEprBtn = document.createElement("button");
      makeEprBtn.type = "button";
      makeEprBtn.className = "dropdown-item";
      makeEprBtn.style.cssText = "color:#8ab4f8; font-weight:600; border-bottom:1px solid #3a3a3a;";
      makeEprBtn.textContent = "+ Make Preset Format Render (via Media Encoder)...";
      makeEprBtn.onmousedown = function (e) {
        e.preventDefault();
        eprDropEl.classList.add("hidden");
        _cachedEprList = null;
        showStatus("Membuka Adobe Media Encoder...", "success");
        cs.evalScript("QE_launchMediaEncoder()");
      };
      eprDropEl.appendChild(makeEprBtn);

      if (!list.length) {
        var emptyEpr = document.createElement("div");
        emptyEpr.style.cssText = "padding:6px 10px; font-size:11px; color:#888;";
        emptyEpr.textContent = "Tidak ada preset .epr ditemukan.";
        eprDropEl.appendChild(emptyEpr);
        return;
      }
      var lastCat = "";
      list.forEach(function (item) {
        if (item.category !== lastCat) {
          lastCat = item.category;
          var hdr = document.createElement("div");
          hdr.style.cssText = "padding:4px 10px; font-size:10px; font-weight:700; color:#8ab4f8; background:#222; text-transform:uppercase;";
          hdr.textContent = lastCat;
          eprDropEl.appendChild(hdr);
        }
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dropdown-item";
        btn.textContent = item.name;
        btn.onmousedown = function (e) {
          e.preventDefault();
          applyEprSelection(item.path);
          eprDropEl.classList.add("hidden");
        };
        eprDropEl.appendChild(btn);
      });
    }
    if (eprSearchEl && eprDropEl) {
      eprSearchEl.addEventListener("focus", function () {
        var q = fs.existsSync(eprSearchEl.value.trim()) ? "" : eprSearchEl.value;
        renderEprPickerDropdown(q);
        eprDropEl.classList.remove("hidden");
      });
      eprSearchEl.addEventListener("input", function () {
        renderEprPickerDropdown(eprSearchEl.value);
        eprDropEl.classList.remove("hidden");
      });
      eprSearchEl.addEventListener("blur", function () {
        setTimeout(function () { eprDropEl.classList.add("hidden"); }, 150);
      });
    }

    // Browse EPR
    document.getElementById("btnBrowseEpr").addEventListener("click", function () {
      cs.evalScript("QE_browseEpr()", function (eprPath) {
        applyEprSelection(eprPath);
      });
    });

    // Save Preset
    renderColorPicker("");

    var catInput = document.getElementById("presetCategory");
    var catDropEl = document.getElementById("categoryDropdown");
    if (catInput && catDropEl) {
      catInput.addEventListener("focus", function () {
        if (catDropEl.children.length > 0) catDropEl.classList.remove("hidden");
      });
      catInput.addEventListener("blur", function () {
        setTimeout(function () { catDropEl.classList.add("hidden"); }, 150);
      });
    }

    document.getElementById("btnSavePreset").addEventListener("click", function () {
      var id = document.getElementById("editPresetId").value;
      var name = document.getElementById("presetName").value.trim();
      var category = document.getElementById("presetCategory").value.trim();
      var eprPath = document.getElementById("presetEpr").value.trim();
      var ext = document.getElementById("presetExt").value;
      var template = document.getElementById("presetTemplate").value.trim() || "{seq}";
      var relPath = document.getElementById("presetRelPath").value.trim();
      var color = document.getElementById("presetColor").value || "";
      var aeOutputModule = isAE && document.getElementById("presetAeOutputModule") ? document.getElementById("presetAeOutputModule").value : "";

      if (isAE) {
        if (!name || !aeOutputModule) {
          showStatus("Nama tombol dan Output Module Template wajib dipilih.", "error");
          return;
        }
      } else if (!name || !eprPath) {
        showStatus("Nama tombol dan file .epr wajib diisi.", "error");
        return;
      }

      var presetId = id || "p_" + Date.now();
      if (eprPath.indexOf(presetsDir) !== 0 && fs.existsSync(eprPath)) {
        try {
          if (!fs.existsSync(presetsDir)) {
            fs.mkdirSync(presetsDir, { recursive: true });
          }
          if (id) {
            var oldPreset = config.presets.find(function (x) { return x.id === id; });
            if (oldPreset && oldPreset.eprPath && oldPreset.eprPath.indexOf(presetsDir) === 0 && fs.existsSync(oldPreset.eprPath)) {
              try { fs.unlinkSync(oldPreset.eprPath); } catch (e) { }
            }
          }
          var destEpr = path.join(presetsDir, presetId + "_" + path.basename(eprPath));
          fs.copyFileSync(eprPath, destEpr);
          eprPath = destEpr;
        } catch (err) {
          showStatus("Gagal menyalin .epr ke penyimpanan internal: " + err.message, "error");
        }
      }

      if (id) {
        config.presets = config.presets.map(function (p) {
          return p.id === id
            ? { id: id, name: name, category: category, color: color, pinned: !!p.pinned, eprPath: eprPath, ext: ext, template: template, relPath: relPath, aeOutputModule: aeOutputModule }
            : p;
        });
      } else {
        config.presets.push({
          id: presetId,
          name: name,
          category: category,
          color: color,
          pinned: false,
          eprPath: eprPath,
          ext: ext,
          template: template,
          relPath: relPath,
          aeOutputModule: aeOutputModule
        });
      }

      saveConfig();
      resetPresetForm();
      renderPresetList("manage");
      renderPresetList("export");
      showStatus("Preset berhasil disimpan!", "success");
    });

    document.getElementById("btnCancelEdit").addEventListener("click", resetPresetForm);

    // Token pills & hover tooltips
    var tokenTooltipEl = document.createElement("div");
    tokenTooltipEl.id = "tokenTooltip";
    tokenTooltipEl.className = "token-tooltip";
    document.body.appendChild(tokenTooltipEl);
    var tokenTooltipTimer = null;

    function getTokenTooltipData(token) {
      var seqLabel = isAE ? "Nama Composition" : "Nama Sequence";
      var seqDesc = isAE
        ? "Otomatis diisi nama Composition yang sedang di-export."
        : "Otomatis diisi nama Sequence yang sedang di-export.";
      var map = {
        "{seq}": {
          title: "{seq} — " + seqLabel,
          points: [
            seqDesc,
            'Contoh hasil: <span class="token-tooltip-example">Video_Iklan_Final</span>',
            "Klik tombol ini untuk memasukkannya ke kolom."
          ]
        },
        "{proj}": {
          title: "{proj} — Nama File Project",
          points: [
            "Otomatis diisi nama file project Anda (tanpa ekstensi).",
            'Contoh hasil: <span class="token-tooltip-example">Project_Client_A</span>',
            "Klik tombol ini untuk memasukkannya ke kolom."
          ]
        },
        "{preset}": {
          title: "{preset} — Nama Preset",
          points: [
            "Otomatis diisi nama preset yang Anda pilih saat export.",
            'Contoh hasil: <span class="token-tooltip-example">MP4_1080p</span>',
            "Klik tombol ini untuk memasukkannya ke kolom."
          ]
        },
        "{date}": {
          title: "{date} — Tanggal Hari Ini",
          points: [
            "Otomatis diisi tanggal saat Anda menekan Export.",
            'Contoh hasil: <span class="token-tooltip-example">261219</span> (format bisa diatur di Global Preset)',
            "Klik tombol ini untuk memasukkannya ke kolom."
          ]
        },
        "{time}": {
          title: "{time} — Jam Sekarang",
          points: [
            "Otomatis diisi jam dan menit saat Anda menekan Export.",
            'Contoh hasil: <span class="token-tooltip-example">19.45</span> (format bisa diatur di Global Preset)',
            "Klik tombol ini untuk memasukkannya ke kolom."
          ]
        }
      };
      return map[token] || null;
    }

    function showTokenTooltip(pill) {
      var token = pill.getAttribute("data-token");
      var data = getTokenTooltipData(token);
      if (!data) return;

      var itemsHtml = data.points.map(function (pt) {
        return "<li>" + pt + "</li>";
      }).join("");

      tokenTooltipEl.innerHTML =
        '<div class="token-tooltip-title">' + data.title + "</div>" +
        '<ul class="token-tooltip-list">' + itemsHtml + "</ul>";

      var rect = pill.getBoundingClientRect();
      var tipRect = tokenTooltipEl.getBoundingClientRect();
      var margin = 8;

      var left = rect.left + (rect.width / 2) - (tipRect.width / 2);
      left = Math.max(margin, Math.min(left, window.innerWidth - tipRect.width - margin));

      var top = rect.top - tipRect.height - 8;
      if (top < margin) {
        top = rect.bottom + 8;
      }

      tokenTooltipEl.style.left = Math.round(left) + "px";
      tokenTooltipEl.style.top = Math.round(top) + "px";
      tokenTooltipEl.classList.add("visible");
    }

    function hideTokenTooltip() {
      if (tokenTooltipTimer) {
        clearTimeout(tokenTooltipTimer);
        tokenTooltipTimer = null;
      }
      tokenTooltipEl.classList.remove("visible");
    }

    // === COMPACT DRAG & DROP TOKEN EDITORS (Edit Preset & Global Preset) ===
    var _compactEditors = {};
    var _compactDragData = null;

    function getCompactTokenLabel(tok) {
      var low = String(tok || "").toLowerCase();
      if (low === "{seq}") return isAE ? "Comp" : "Sequence";
      if (low === "{proj}") return "Project";
      if (low === "{preset}") return "Preset";
      if (low === "{date}") return "Tanggal";
      if (low === "{time}") return "Jam";
      if (low === "{prev_time}") return "Jam Sebelumnya";
      if (low === "{sc}") return "SC";
      return tok;
    }

    function createCompactTokenEditor(opts) {
      var inputEl = document.getElementById(opts.inputId);
      var wrapEl = document.getElementById(opts.wrapId);
      var editorEl = document.getElementById(opts.editorId);
      var clearBtn = document.getElementById(opts.clearBtnId);
      var paletteEl = document.getElementById(opts.paletteId);
      if (!inputEl || !wrapEl || !editorEl || !paletteEl) return null;

      var sepChar = opts.sep || "_";
      var isFolder = (sepChar === "/");
      var keepDefaultSeq = !!opts.keepDefaultSeq;

      function updateClearBtn() {
        if (!clearBtn) return;
        var val = (inputEl.value || "").trim();
        var hasContent = keepDefaultSeq ? (val !== "" && val.toLowerCase() !== "{seq}") : !!val;
        clearBtn.classList.toggle("hidden", !hasContent);
      }

      function serializeEditorToInput() {
        var out = "";
        for (var i = 0; i < editorEl.childNodes.length; i++) {
          var n = editorEl.childNodes[i];
          if (n.nodeType === 3) {
            out += String(n.nodeValue || "").replace(/\u200B/g, "");
          } else if (n.nodeType === 1 && n.classList) {
            if (n.classList.contains("mini-inline-chip")) {
              out += n.getAttribute("data-token") || "";
            } else if (!n.classList.contains("mini-drop-placeholder")) {
              out += String(n.textContent || "").replace(/\u200B/g, "");
            }
          }
        }
        out = out.replace(/\r?\n/g, "");
        inputEl.value = out;
        updateClearBtn();
      }

      function createChipNode(tok) {
        var chip = document.createElement("span");
        chip.className = "mini-inline-chip";
        chip.contentEditable = "false";
        chip.draggable = true;
        chip.setAttribute("data-token", tok);
        chip.textContent = getCompactTokenLabel(tok);
        chip.title = "Seret untuk geser posisi, atau tarik keluar untuk hapus";

        chip.addEventListener("dragstart", function (ev) {
          _compactDragData = { source: "inline", editorId: opts.editorId, el: chip, token: tok, droppedInside: false };
          try { ev.dataTransfer.setData("text/plain", tok); } catch (e) { }
          ev.dataTransfer.effectAllowed = "move";
          setTimeout(function () {
            if (_compactDragData && _compactDragData.el === chip) {
              chip.classList.add("is-drag-source");
            }
          }, 0);
        });
        chip.addEventListener("dragend", function () {
          chip.classList.remove("is-drag-source");
          if (_compactDragData && _compactDragData.source === "inline" && _compactDragData.el === chip && !_compactDragData.droppedInside) {
            if (keepDefaultSeq && tok.toLowerCase() === "{seq}") {
              _compactDragData = null;
              clearMiniGaps();
              return;
            }
            var prev = chip.previousSibling;
            var next = chip.nextSibling;
            if (chip.parentNode) chip.parentNode.removeChild(chip);
            if (prev && prev.nodeType === 3 && prev.nodeValue.slice(-1) === sepChar) {
              prev.nodeValue = prev.nodeValue.slice(0, -1);
            } else if (next && next.nodeType === 3 && next.nodeValue.charAt(0) === sepChar) {
              next.nodeValue = next.nodeValue.slice(1);
            }
            editorEl.normalize();
            serializeEditorToInput();
          }
          _compactDragData = null;
          clearMiniGaps();
        });
        return chip;
      }

      function renderFromInput() {
        var raw = String(inputEl.value || "");
        editorEl.innerHTML = "";
        var parts = raw.split(/(\{(?:seq|proj|preset|date|time|prev_time|sc)\})/gi);
        parts.forEach(function (part) {
          if (!part) return;
          if (/^\{(?:seq|proj|preset|date|time|prev_time|sc)\}$/i.test(part)) {
            editorEl.appendChild(createChipNode(part.toLowerCase()));
          } else {
            editorEl.appendChild(document.createTextNode(part));
          }
        });
        editorEl.normalize();
        updateClearBtn();
      }

      function renderPalette() {
        paletteEl.innerHTML = "";
        var toks = opts.getTokens();
        toks.forEach(function (tok) {
          var card = document.createElement("span");
          card.className = "mini-token-card";
          card.draggable = true;
          card.setAttribute("data-token", tok);
          card.textContent = getCompactTokenLabel(tok);
          card.title = "Seret ke kolom di atas, atau klik untuk menambahkan";

          card.addEventListener("dragstart", function (ev) {
            _compactDragData = { source: "palette", editorId: opts.editorId, token: tok };
            try { ev.dataTransfer.setData("text/plain", tok); } catch (e) { }
            ev.dataTransfer.effectAllowed = "copy";
          });
          card.addEventListener("dragend", function () {
            _compactDragData = null;
            clearMiniGaps();
          });
          card.addEventListener("click", function () {
            appendTokenWithSep(tok);
          });
          paletteEl.appendChild(card);
        });
      }

      function appendTokenWithSep(tok) {
        var cur = inputEl.value || "";
        if (cur && cur.slice(-1) !== sepChar && cur.slice(-1) !== "\\" && cur.slice(-1) !== "/") {
          editorEl.appendChild(document.createTextNode(sepChar));
        }
        editorEl.appendChild(createChipNode(tok));
        editorEl.normalize();
        serializeEditorToInput();
      }

      function clearMiniGaps() {
        wrapEl.classList.remove("is-drag-over");
        editorEl.querySelectorAll(".mini-drop-placeholder").forEach(function (g) {
          if (g.parentNode) g.parentNode.removeChild(g);
        });
      }

      function collapseMiniGaps() {
        editorEl.querySelectorAll(".mini-drop-placeholder.is-open").forEach(function (oldG) {
          oldG.classList.remove("is-open");
          setTimeout(function () {
            if (oldG && oldG.parentNode && !oldG.classList.contains("is-open")) {
              oldG.parentNode.removeChild(oldG);
            }
          }, 200);
        });
      }

      function getMiniSlots() {
        var slots = [];
        for (var i = 0; i < editorEl.childNodes.length; i++) {
          var ch = editorEl.childNodes[i];
          if (ch.nodeType === 1 && ch.classList && ch.classList.contains("mini-drop-placeholder")) continue;
          if (ch.nodeType === 1 && ch.classList && ch.classList.contains("mini-inline-chip")) {
            var rc = ch.getBoundingClientRect();
            slots.push({ type: "before", ref: ch, x: rc.left });
            slots.push({ type: "after", ref: ch, x: rc.right });
          } else if (ch.nodeType === 3) {
            var txt = ch.nodeValue || "";
            if (!txt) continue;
            try {
              var r0 = document.createRange();
              r0.setStart(ch, 0); r0.collapse(true);
              slots.push({ type: "before", ref: ch, x: r0.getBoundingClientRect().left });
              var r1 = document.createRange();
              r1.setStart(ch, txt.length); r1.collapse(true);
              slots.push({ type: "after", ref: ch, x: r1.getBoundingClientRect().left });
            } catch (eR) { }
          }
        }
        return slots;
      }

      var lastX = -999;
      editorEl.addEventListener("dragover", function (ev) {
        if (!_compactDragData) return;
        ev.preventDefault();
        wrapEl.classList.add("is-drag-over");
        if (Math.abs(ev.clientX - lastX) < 4) return;
        lastX = ev.clientX;

        var slots = getMiniSlots();
        var activeGap = editorEl.querySelector(".mini-drop-placeholder.is-open");
        if (!slots.length) {
          if (!activeGap) {
            var eg = document.createElement("span");
            eg.className = "mini-drop-placeholder";
            eg.contentEditable = "false";
            eg._slotKey = "empty";
            editorEl.appendChild(eg);
            void eg.offsetWidth;
            eg.classList.add("is-open");
          }
          return;
        }
        var best = slots[0];
        var bestIdx = 0;
        var minD = Math.abs(ev.clientX - best.x);
        for (var si = 1; si < slots.length; si++) {
          var d = Math.abs(ev.clientX - slots[si].x);
          if (d < minD) { minD = d; best = slots[si]; bestIdx = si; }
        }
        var key = best.type + ":" + bestIdx;
        if (activeGap && activeGap._slotKey === key) return;

        collapseMiniGaps();
        var ng = document.createElement("span");
        ng.className = "mini-drop-placeholder";
        ng.contentEditable = "false";
        ng._slotKey = key;
        try {
          if (best.type === "before") {
            best.ref.parentNode.insertBefore(ng, best.ref);
          } else {
            best.ref.parentNode.insertBefore(ng, best.ref.nextSibling);
          }
          void ng.offsetWidth;
          ng.classList.add("is-open");
        } catch (eIns) { }
      });

      editorEl.addEventListener("dragleave", function (ev) {
        if (!wrapEl.contains(ev.relatedTarget)) {
          lastX = -999;
          wrapEl.classList.remove("is-drag-over");
          collapseMiniGaps();
        }
      });

      editorEl.addEventListener("drop", function (ev) {
        if (!_compactDragData) return;
        ev.preventDefault();
        lastX = -999;
        wrapEl.classList.remove("is-drag-over");
        var dd = _compactDragData;
        dd.droppedInside = true;

        var gap = editorEl.querySelector(".mini-drop-placeholder.is-open") || editorEl.querySelector(".mini-drop-placeholder");
        editorEl.querySelectorAll(".mini-drop-placeholder").forEach(function (p) {
          if (p !== gap && p.parentNode) p.parentNode.removeChild(p);
        });

        if (dd.source === "inline" && dd.el && dd.el.parentNode) {
          var oldPrev = dd.el.previousSibling;
          if (oldPrev && oldPrev.nodeType === 3 && oldPrev.nodeValue.slice(-1) === sepChar) {
            oldPrev.nodeValue = oldPrev.nodeValue.slice(0, -1);
          }
          dd.el.parentNode.removeChild(dd.el);
        }

        var newChip = createChipNode(dd.token);
        if (gap && gap.parentNode) {
          gap.parentNode.insertBefore(newChip, gap);
          gap.parentNode.removeChild(gap);
        } else {
          editorEl.appendChild(newChip);
        }

        // Insert smart separator around dropped chip
        var pNode = newChip.previousSibling;
        if (pNode) {
          var pTxt = pNode.nodeType === 3 ? pNode.nodeValue : (pNode.textContent || "");
          var lastC = pTxt.slice(-1);
          if (pTxt && lastC !== sepChar && (!isFolder || (lastC !== "/" && lastC !== "\\"))) {
            newChip.parentNode.insertBefore(document.createTextNode(sepChar), newChip);
          }
        }
        var nNode = newChip.nextSibling;
        if (nNode) {
          var nTxt = nNode.nodeType === 3 ? nNode.nodeValue : (nNode.textContent || "");
          var firstC = nTxt.charAt(0);
          if (nTxt && firstC !== sepChar && (!isFolder || (firstC !== "/" && firstC !== "\\"))) {
            newChip.parentNode.insertBefore(document.createTextNode(sepChar), newChip.nextSibling);
          }
        }

        editorEl.normalize();
        serializeEditorToInput();
        _compactDragData = null;
      });

      editorEl.addEventListener("input", function () {
        serializeEditorToInput();
      });

      editorEl.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") {
          ev.preventDefault();
          editorEl.blur();
        }
      });

      if (clearBtn) {
        clearBtn.addEventListener("click", function () {
          inputEl.value = keepDefaultSeq ? "{seq}" : "";
          renderFromInput();
        });
      }

      renderPalette();
      renderFromInput();

      var inst = {
        syncFromInput: renderFromInput,
        refreshForHost: function () {
          renderPalette();
          renderFromInput();
        }
      };
      _compactEditors[opts.inputId] = inst;
      return inst;
    }

    syncCompactTokenEditorFromInput = function (inputId) {
      if (_compactEditors[inputId]) _compactEditors[inputId].syncFromInput();
    };

    refreshCompactTokenEditorsForHost = function () {
      Object.keys(_compactEditors).forEach(function (k) {
        _compactEditors[k].refreshForHost();
      });
    };

    createCompactTokenEditor({
      inputId: "presetTemplate",
      wrapId: "presetTemplateEditorWrap",
      editorId: "presetTemplateEditor",
      clearBtnId: "presetTemplateClearBtn",
      paletteId: "presetTemplatePalette",
      sep: "_",
      keepDefaultSeq: true,
      getTokens: function () { return ["{seq}", "{proj}", "{preset}", "{date}", "{time}", "{sc}"]; }
    });
    createCompactTokenEditor({
      inputId: "presetRelPath",
      wrapId: "presetRelPathEditorWrap",
      editorId: "presetRelPathEditor",
      clearBtnId: "presetRelPathClearBtn",
      paletteId: "presetRelPathPalette",
      sep: "/",
      getTokens: function () {
        return isAE
          ? ["{date}", "{time}", "{prev_time}", "{sc}", "{seq}", "{proj}"]
          : ["{date}", "{time}", "{sc}", "{seq}", "{proj}"];
      }
    });
    createCompactTokenEditor({
      inputId: "globalRelPath",
      wrapId: "globalRelPathEditorWrap",
      editorId: "globalRelPathEditor",
      clearBtnId: "globalRelPathClearBtn",
      paletteId: "globalRelPathPalette",
      sep: "/",
      getTokens: function () {
        return isAE
          ? ["{date}", "{time}", "{prev_time}", "{sc}", "{seq}", "{proj}"]
          : ["{date}", "{time}", "{sc}", "{seq}", "{proj}"];
      }
    });
    createCompactTokenEditor({
      inputId: "globalPrefix",
      wrapId: "globalPrefixEditorWrap",
      editorId: "globalPrefixEditor",
      clearBtnId: "globalPrefixClearBtn",
      paletteId: "globalPrefixPalette",
      sep: "_",
      getTokens: function () { return ["{date}", "{time}", "{sc}", "{proj}", "{seq}"]; }
    });
    createCompactTokenEditor({
      inputId: "globalSuffix",
      wrapId: "globalSuffixEditorWrap",
      editorId: "globalSuffixEditor",
      clearBtnId: "globalSuffixClearBtn",
      paletteId: "globalSuffixPalette",
      sep: "_",
      getTokens: function () { return ["{date}", "{time}", "{sc}", "{proj}", "{seq}"]; }
    });

    document.getElementById("btnOpenLastFolder").addEventListener("click", function () {
      var dir = config.lastOutputDir;
      if (!dir || !fs.existsSync(dir)) {
        showStatus("Belum ada folder output terakhir.", "error");
        return;
      }
      try {
        var execFile = require("child_process").execFile;
        var folderTitle = path.basename(dir).replace(/'/g, "''");
        var psCmd = "Start-Process -FilePath '" + dir.replace(/'/g, "''") + "'; Start-Sleep -Milliseconds 350; (New-Object -ComObject WScript.Shell).AppActivate('" + folderTitle + "') | Out-Null";
        execFile("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psCmd]);
      } catch (e) {
        showStatus("Gagal membuka folder: " + e.message, "error");
      }
    });

    document.getElementById("btnRefresh").addEventListener("click", refreshContext);
    document.getElementById("exportSearch").addEventListener("input", function () { renderPresetList("export"); });
    document.getElementById("manageSearch").addEventListener("input", function () { renderPresetList("manage"); });

    // Header Dropdown Menu
    var btnMenu = document.getElementById("btnMenu");
    var dropdown = document.getElementById("headerDropdown");
    btnMenu.addEventListener("click", function (e) {
      e.stopPropagation();
      dropdown.classList.toggle("hidden");
    });
    document.addEventListener("click", function () {
      dropdown.classList.add("hidden");
      var ctxMenu = document.getElementById("presetContextMenu");
      if (ctxMenu) ctxMenu.classList.add("hidden");
    });

    var btnHeaderBackup = document.getElementById("btnAeBackup");
    if (btnHeaderBackup) {
      btnHeaderBackup.addEventListener("click", function () {
        triggerProjectBackup();
      });
    }
    var btnBackupProjMenu = document.getElementById("btnBackupProjectMenu");
    if (btnBackupProjMenu) {
      btnBackupProjMenu.addEventListener("click", function () {
        dropdown.classList.add("hidden");
        triggerProjectBackup();
      });
    }
    document.getElementById("btnExportPkg").addEventListener("click", function () {
      dropdown.classList.add("hidden");
      openExportModal();
    });
    document.getElementById("btnImportBundle").addEventListener("click", function () {
      dropdown.classList.add("hidden");
      importBundle();
    });
    document.getElementById("btnCheckUpdate").addEventListener("click", function () {
      dropdown.classList.add("hidden");
      if (config.autoCheckUpdate === false || config.pinnedVersion) {
        config.autoCheckUpdate = true;
        delete config.pinnedVersion;
        saveConfig();
        var autoChk = document.getElementById("setAutoUpdate");
        if (autoChk) autoChk.checked = true;
      }
      checkForUpdates(true);
    });
    var btnVerHist = document.getElementById("btnOpenVersionHistory");
    if (btnVerHist) {
      btnVerHist.addEventListener("click", function () {
        dropdown.classList.add("hidden");
        openVersionHistoryModal();
      });
    }
    document.getElementById("btnDeactivateLic").addEventListener("click", function () {
      dropdown.classList.add("hidden");
      deactivateLicense();
    });

    var serialVisible = false;
    function maskSerial(key) {
      if (!key) return "";
      if (key.length <= 4) return "••••";
      return "••••-••••-" + key.slice(-4);
    }
    function getLicenseMeta() {
      try {
        if (fs.existsSync(licensePath)) {
          return JSON.parse(fs.readFileSync(licensePath, "utf8"));
        }
      } catch (e) { }
      return {};
    }

    function closeSettingsView() {
      document.getElementById("tab-settings-view").classList.add("hidden");
      document.querySelector(".header").classList.remove("hidden");
      var activeTabBtn = document.querySelector(".tab-btn.active");
      if (activeTabBtn) activeTabBtn.click();
    }

    document.getElementById("btnOpenSettings").addEventListener("click", function () {
      document.getElementById("headerDropdown").classList.add("hidden");
      var lic = getLicenseMeta();
      var userName = lic.user || lic.name || lic.email || os.userInfo().username || "User";
      var rawKey = lic.serial || lic.key || lic.licenseKey || "";
      serialVisible = false;
      document.getElementById("setUserName").textContent = userName;
      document.getElementById("setSerialKey").textContent = maskSerial(rawKey);
      document.getElementById("btnToggleSerial").onclick = function () {
        serialVisible = !serialVisible;
        document.getElementById("setSerialKey").textContent = serialVisible ? rawKey : maskSerial(rawKey);
      };
      document.getElementById("setShowBackup").checked = config.showConflictBackup !== false;
      document.getElementById("setShowNew").checked = config.showConflictNew !== false;
      document.getElementById("setShowReplace").checked = config.showConflictReplace !== false;
      document.getElementById("setPlaySound").checked = config.playBatchSound !== false;
      document.getElementById("setWarnFolder").checked = config.warnFolderMismatch !== false;
      document.getElementById("setAutoUpdate").checked = config.autoCheckUpdate !== false;

      document.querySelector(".header").classList.add("hidden");
      document.getElementById("tab-export").classList.add("hidden");
      document.getElementById("tab-presets").classList.add("hidden");
      document.getElementById("tab-settings").classList.add("hidden");
      var aeRenderTab = document.getElementById("tab-ae-render");
      if (aeRenderTab) aeRenderTab.classList.add("hidden");
      var aeToolsTab = document.getElementById("tab-ae-tools");
      if (aeToolsTab) aeToolsTab.classList.add("hidden");
      var aeGBar = document.getElementById("aeGlobalBar");
      if (aeGBar) aeGBar.classList.add("hidden");
      document.getElementById("tab-settings-view").classList.remove("hidden");
    });

    document.getElementById("btnSettingsClose").addEventListener("click", closeSettingsView);
    document.getElementById("btnSettingsCancel").addEventListener("click", closeSettingsView);

    document.getElementById("btnSettingsSave").addEventListener("click", function () {
      var b = document.getElementById("setShowBackup").checked;
      var n = document.getElementById("setShowNew").checked;
      var r = document.getElementById("setShowReplace").checked;
      if (!b && !n && !r) {
        showStatus("Minimal 1 tombol konflik harus aktif.", "error");
        return;
      }
      config.showConflictBackup = b;
      config.showConflictNew = n;
      config.showConflictReplace = r;
      config.playBatchSound = document.getElementById("setPlaySound").checked;
      config.warnFolderMismatch = document.getElementById("setWarnFolder").checked;
      config.autoCheckUpdate = document.getElementById("setAutoUpdate").checked;
      saveConfig();
      closeSettingsView();
      showStatus("Settings tersimpan!", "success");
    });

    pullFromSyncFolder();
    renderPresetList("manage");
    refreshContext();

    window.addEventListener("focus", refreshContext);
    checkLicense();
    if (config.autoCheckUpdate !== false) {
      checkForUpdates();
    }
  }

  var LICENSE_URL = "https://script.google.com/macros/s/AKfycbztf69rS6LKZitu5-rA1I5P0c7-RW2KDpKuLIkm6jOGpVJuG8Ku91sISeWnXE68GYksaw/exec";
  var licensePath = path.join(configDir, "license.key");

  function deactivateLicense() {
    try {
      if (fs.existsSync(licensePath)) {
        var lic = JSON.parse(fs.readFileSync(licensePath, "utf8"));
        var url =
          LICENSE_URL +
          "?action=deactivate&serial=" + encodeURIComponent(lic.serial || "") +
          "&device=" + encodeURIComponent(os.hostname());
        var execFile = require("child_process").execFile;
        execFile("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", "Invoke-RestMethod -Uri '" + url.replace(/'/g, "''") + "'"], function () { });
        fs.unlinkSync(licensePath);
      }
    } catch (e) { }
    checkLicense();
  }

  function showPresetContextMenu(x, y, preset) {
    var menu = document.getElementById("presetContextMenu");
    menu.style.left = Math.min(x, window.innerWidth - 160) + "px";
    menu.style.top = Math.min(y, window.innerHeight - 110) + "px";
    menu.classList.remove("hidden");

    document.getElementById("ctxEditPreset").classList.toggle("hidden", !!preset.isBuiltIn);
    document.getElementById("ctxDeletePreset").classList.toggle("hidden", !!preset.isBuiltIn);

    document.getElementById("ctxEditPreset").onclick = function () {
      menu.classList.add("hidden");
      document.querySelector('.tab-btn[data-tab="presets"]').click();
      startEditPreset(preset);
      window.scrollTo(0, 0);
    };

    document.getElementById("ctxDuplicatePreset").onclick = function () {
      menu.classList.add("hidden");
      var newId = "p_" + Date.now();
      var existingNames = (config.presets || []).map(function (x) { return x.name; });
      var baseName = preset.name + " (Copy)";
      var newName = baseName;
      var c = 2;
      while (existingNames.indexOf(newName) !== -1) {
        newName = preset.name + " (Copy " + c + ")";
        c++;
      }

      var newEprPath = preset.eprPath || "";
      if (newEprPath && fs.existsSync(newEprPath)) {
        try {
          if (!fs.existsSync(presetsDir)) fs.mkdirSync(presetsDir, { recursive: true });
          var origBase = path.basename(newEprPath).replace(/^p_\d+_/, "");
          var destEpr = path.join(presetsDir, newId + "_" + origBase);
          fs.copyFileSync(newEprPath, destEpr);
          newEprPath = destEpr;
        } catch (err) { }
      }

      var dup = Object.assign({}, preset, {
        id: newId,
        name: newName,
        pinned: false,
        isBuiltIn: false,
        eprPath: newEprPath
      });
      delete dup.stanserScript;
      config.presets.push(dup);
      saveConfig();
      renderPresetList("export");
      renderPresetList("manage");
      showStatus("Preset diduplikasi: " + newName, "success");
    };

    document.getElementById("ctxTogglePin").onclick = function () {
      menu.classList.add("hidden");
      preset.pinned = !preset.pinned;
      saveConfig();
      renderPresetList("export");
      renderPresetList("manage");
    };

    document.getElementById("ctxDeletePreset").onclick = function () {
      menu.classList.add("hidden");
      if (preset.eprPath && preset.eprPath.indexOf(presetsDir) === 0 && fs.existsSync(preset.eprPath)) {
        try { fs.unlinkSync(preset.eprPath); } catch (e) { }
      }
      if (!config.deletedIds) config.deletedIds = [];
      if (preset.id && config.deletedIds.indexOf(preset.id) === -1) {
        config.deletedIds.push(preset.id);
      }
      config.presets = config.presets.filter(function (x) { return x.id !== preset.id; });
      saveConfig();
      renderPresetList("export");
      renderPresetList("manage");
    };
  }

  function checkLicense() {
    var modal = document.getElementById("licenseModal");
    try {
      if (fs.existsSync(licensePath)) {
        var lic = JSON.parse(fs.readFileSync(licensePath, "utf8"));
        if (lic && lic.serial && lic.device === os.hostname()) {
          var slotsEl = document.getElementById("licSlotsInfo");
          if (slotsEl && lic.used && lic.max) {
            slotsEl.textContent = "Slots: " + lic.used + "/" + lic.max + " PCs";
          }
          modal.classList.add("hidden");
          return;
        }
      }
    } catch (e) { }

    modal.classList.remove("hidden");
    var btn = document.getElementById("btnActivate");
    var errEl = document.getElementById("licError");

    btn.onclick = function () {
      var user = document.getElementById("licUser").value.trim();
      var serial = document.getElementById("licSerial").value.trim();
      if (!user || !serial) {
        errEl.textContent = "Nama dan Serial Number wajib diisi.";
        errEl.style.display = "block";
        return;
      }
      btn.disabled = true;
      btn.textContent = "Memeriksa...";
      errEl.style.display = "none";

      var device = os.hostname();
      var infoStr = "v" + CURRENT_VERSION + " | " + os.platform() + " " + os.release();
      var url =
        LICENSE_URL +
        "?serial=" + encodeURIComponent(serial) +
        "&user=" + encodeURIComponent(user) +
        "&device=" + encodeURIComponent(device) +
        "&info=" + encodeURIComponent(infoStr);

      var execFile = require("child_process").execFile;
      var psCmd = "(Invoke-RestMethod -Uri '" + url.replace(/'/g, "''") + "') | ConvertTo-Json -Compress";
      execFile("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psCmd], function (err, stdout) {
        btn.disabled = false;
        btn.textContent = "Aktivasi";
        if (err || !stdout) {
          errEl.textContent = "Gagal terhubung ke server aktivasi.";
          errEl.style.display = "block";
          return;
        }
        try {
          var res = JSON.parse(stdout.trim());
          if (res.ok) {
            if (!fs.existsSync(configDir)) fs.mkdirSync(configDir, { recursive: true });
            var licObj = { serial: serial, user: user, device: device, used: res.used || 1, max: res.max || 1 };
            fs.writeFileSync(licensePath, JSON.stringify(licObj), "utf8");
            var slotsEl = document.getElementById("licSlotsInfo");
            if (slotsEl) slotsEl.textContent = "Slots: " + licObj.used + "/" + licObj.max + " PCs";
            modal.classList.add("hidden");
            showStatus("Lisensi aktif! (" + licObj.used + "/" + licObj.max + " PCs)", "success");
          } else {
            errEl.textContent = res.msg || "Serial tidak valid.";
            errEl.style.display = "block";
          }
        } catch (e) {
          errEl.textContent = "Respon server tidak valid.";
          errEl.style.display = "block";
        }
      });
    };
  }

  var CURRENT_VERSION = "1.1.1";
  var UPDATE_REPO_BASE = "https://github.com/dirgha14/k9x4m2-pkg/releases";
  var VERSION_URL = UPDATE_REPO_BASE + "/latest/download/version.json";

  function _decodeArchiveKey() {
    var parts = ["Zm", "Al", "Qp", "14", "r", "S3", "4n", "$+", "Rp", "Mr"];
    return parts.reverse().join("");
  }

  function compareVersions(a, b) {
    var pa = String(a || "0").split(".").map(Number);
    var pb = String(b || "0").split(".").map(Number);
    for (var i = 0; i < 3; i++) {
      var na = pa[i] || 0;
      var nb = pb[i] || 0;
      if (na > nb) return 1;
      if (na < nb) return -1;
    }
    return 0;
  }

  function fetchVersionJson(onSuccess, onError) {
    var url = VERSION_URL + "?t=" + Date.now();
    var cp = require("child_process");

    function parseAndDeliver(rawText) {
      try {
        var info = JSON.parse(String(rawText || "").replace(/^\uFEFF/, "").trim());
        if (info && info.version && info.asset && info.sha256) {
          onSuccess(info);
          return true;
        }
      } catch (e) { }
      return false;
    }

    function tryPowerShell() {
      var psCmd =
        "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; " +
        "(Invoke-WebRequest -Uri '" + url.replace(/'/g, "''") + "' -UseBasicParsing -TimeoutSec 15).Content";
      cp.execFile("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psCmd], function (err, stdout) {
        if (!err && parseAndDeliver(stdout)) return;
        if (onError) onError();
      });
    }

    // Prioritaskan curl.exe bawaan Windows (di luar blokir firewall Adobe CEP & mendukung redirect -L)
    try {
      cp.execFile("curl.exe", ["-s", "-L", "--max-time", "15", url], function (err, stdout) {
        if (!err && parseAndDeliver(stdout)) return;
        tryPowerShell();
      });
    } catch (e) {
      tryPowerShell();
    }
  }

  function checkForUpdates(manual) {
    try {
      if (manual) showStatus("Memeriksa update...", "success");
      fetchVersionJson(function (info) {
        if (compareVersions(info.version, CURRENT_VERSION) > 0) {
          var assetUrl = info.tag
            ? (UPDATE_REPO_BASE + "/download/" + encodeURIComponent(info.tag) + "/" + encodeURIComponent(info.asset))
            : (UPDATE_REPO_BASE + "/latest/download/" + encodeURIComponent(info.asset));
          runOnlineUpdate(assetUrl, info.version, info.sha256, { isRollback: false });
        } else if (manual) {
          showStatus("Sudah menggunakan versi terbaru (v" + CURRENT_VERSION + ").", "success");
        }
      }, function () {
        if (manual) showStatus("Tidak dapat terhubung ke server update. Pastikan koneksi internet aktif.", "error");
      });
    } catch (e) { }
  }

  function openVersionHistoryModal() {
    var modal = document.getElementById("versionHistoryModal");
    var listEl = document.getElementById("versionHistoryList");
    var btnClose = document.getElementById("btnVersionHistoryClose");
    if (!modal || !listEl) return;

    btnClose.onclick = function () { modal.classList.add("hidden"); };
    listEl.innerHTML = '<div style="font-size:11px; color:#aaa; padding:8px 0;">Memuat daftar versi...</div>';
    modal.classList.remove("hidden");

    fetchVersionJson(function (info) {
      var items = Array.isArray(info.history) && info.history.length
        ? info.history.slice(0, 14)
        : [{ version: info.version, tag: info.tag || ("v" + info.version), asset: info.asset, sha256: info.sha256 }];

      listEl.innerHTML = "";
      items.forEach(function (item, idx) {
        var isCurrent = compareVersions(item.version, CURRENT_VERSION) === 0;
        var isLatest = idx === 0;
        var isOlder = compareVersions(item.version, CURRENT_VERSION) < 0;

        var row = document.createElement("div");
        row.style.cssText = "display:flex; align-items:center; justify-content:space-between; padding:6px 8px; background:#232323; border:1px solid #383838; border-radius:5px; gap:8px;";

        var left = document.createElement("div");
        left.style.cssText = "display:flex; align-items:center; gap:6px; font-size:11px; color:#eee;";
        var badgeHtml = "";
        if (isCurrent) badgeHtml += '<span style="font-size:9px; padding:1px 5px; border-radius:3px; background:#1f6f43; color:#d4ffe6;">Terpasang</span>';
        if (isLatest) badgeHtml += '<span style="font-size:9px; padding:1px 5px; border-radius:3px; background:#1473e6; color:#fff;">Terbaru</span>';
        left.innerHTML = "<b>v" + escapeHtml(item.version) + "</b>" + badgeHtml;

        var btn = document.createElement("button");
        btn.className = "btn-small";
        btn.textContent = isCurrent ? "Pasang Ulang" : (isOlder ? "Rollback" : "Update");
        btn.onclick = function () {
          modal.classList.add("hidden");
          var dlUrl = UPDATE_REPO_BASE + "/download/" + encodeURIComponent(item.tag || ("v" + item.version)) + "/" + encodeURIComponent(item.asset);
          runOnlineUpdate(dlUrl, item.version, item.sha256, { isRollback: isOlder });
        };

        row.appendChild(left);
        row.appendChild(btn);
        listEl.appendChild(row);
      });
    }, function () {
      listEl.innerHTML = '<div style="font-size:11px; color:#ff8a8a; padding:8px 0;">Gagal memuat daftar versi. Pastikan koneksi internet aktif.</div>';
    });
  }

  function find7zExecutable() {
    var extRoot = path.join(
      process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "Adobe", "CEP", "extensions", "QuickExportManager"
    );
    var candidates = [
      path.join(extRoot, "native", "7z.exe"),
      "C:\\Program Files\\7-Zip\\7z.exe",
      "C:\\Program Files (x86)\\7-Zip\\7z.exe"
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (fs.existsSync(candidates[i])) return candidates[i];
    }
    return "7z";
  }

  function runOnlineUpdate(assetUrl, newVersion, expectedSha256, opts) {
    opts = opts || {};
    var cp = require("child_process");
    var crypto = require("crypto");
    var stamp = Date.now();
    var tempArchive = path.join(os.tmpdir(), "sp_upd_" + stamp + ".7z");
    var tempDir = path.join(os.tmpdir(), "sp_upd_dir_" + stamp);
    var tempScript = path.join(os.tmpdir(), "sp_upd_apply_" + stamp + ".ps1");
    var extDst = path.join(
      process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "Adobe", "CEP", "extensions", "QuickExportManager"
    );
    var appDataDir = path.join(
      process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "QuickExportManager"
    );
    var verLabel = newVersion ? " v" + newVersion : "";

    function cleanupTemp() {
      try { fs.rmSync(tempArchive, { force: true }); } catch (e) { }
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) { }
      try { fs.rmSync(tempScript, { force: true }); } catch (e) { }
    }

    showStatus((opts.isRollback ? "Mengunduh versi" : "Mengunduh update") + verLabel + "...", "success");

    function afterDownload() {
      try {
        if (!fs.existsSync(tempArchive) || fs.statSync(tempArchive).size < 1024) {
          cleanupTemp();
          showStatus("Unduhan" + verLabel + " tidak valid. Instalasi dibatalkan dengan aman.", "error");
          return;
        }
        // 1. Verifikasi hash SHA-256
        var fileBuf = fs.readFileSync(tempArchive);
        var actualHash = crypto.createHash("sha256").update(fileBuf).digest("hex").toLowerCase();
        var wantHash = String(expectedSha256 || "").trim().toLowerCase();
        if (!wantHash || actualHash !== wantHash) {
          cleanupTemp();
          showStatus("Verifikasi keamanan (SHA-256) gagal! Update" + verLabel + " dibatalkan.", "error");
          return;
        }

        // 2. Ekstrak arsip .7z terenkripsi
        showStatus("Membuka & memverifikasi paket" + verLabel + "...", "success");
        var exe7z = find7zExecutable();
        cp.execFile(exe7z, ["x", tempArchive, "-o" + tempDir, "-p" + _decodeArchiveKey(), "-y"], function (exErr) {
          if (exErr) {
            cleanupTemp();
            showStatus("Gagal membuka paket" + verLabel + ". Instalasi tidak diubah.", "error");
            return;
          }

          var extractedExt = path.join(tempDir, "extension");
          if (!fs.existsSync(path.join(extractedExt, "CSXS", "manifest.xml")) ||
            !fs.existsSync(path.join(extractedExt, "js", "app.js"))) {
            cleanupTemp();
            showStatus("Isi paket" + verLabel + " tidak lengkap. Instalasi dibatalkan.", "error");
            return;
          }

          // Jika pengguna sengaja rollback, jeda auto-update otomatis
          if (opts.isRollback) {
            config.autoCheckUpdate = false;
            config.pinnedVersion = newVersion;
            saveConfig();
            var autoChk = document.getElementById("setAutoUpdate");
            if (autoChk) autoChk.checked = false;
          } else {
            if (config.pinnedVersion) {
              delete config.pinnedVersion;
              config.autoCheckUpdate = true;
              saveConfig();
            }
          }

          // 3. Jadwalkan pemasangan aman menunggu Premiere Pro & After Effects ditutup
          var psLines = [
            "$ErrorActionPreference = 'SilentlyContinue'",
            "$maxWait = 1800",
            "$waited = 0",
            "while ($waited -lt $maxWait) {",
            "  $p1 = Get-Process -Name 'Adobe Premiere Pro' -ErrorAction SilentlyContinue",
            "  $p2 = Get-Process -Name 'AfterFX' -ErrorAction SilentlyContinue",
            "  if (-not $p1 -and -not $p2) { break }",
            "  Start-Sleep -Seconds 1",
            "  $waited++",
            "}",
            "Start-Sleep -Milliseconds 800",
            "$src = '" + extractedExt.replace(/'/g, "''") + "'",
            "$dst = '" + extDst.replace(/'/g, "''") + "'",
            "New-Item -ItemType Directory -Path $dst -Force | Out-Null",
            "Copy-Item -Path (Join-Path $src '*') -Destination $dst -Recurse -Force",
            "$csc = Join-Path $env:SystemRoot 'Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe'",
            "if (-not (Test-Path $csc)) { $csc = Join-Path $env:SystemRoot 'Microsoft.NET\\Framework\\v4.0.30319\\csc.exe' }",
            "$csSrc = Join-Path $dst 'native\\qem_win_helper.cs'",
            "$helperOut = '" + path.join(appDataDir, "qem_win_helper_v4.exe").replace(/'/g, "''") + "'",
            "if ((Test-Path $csc) -and (Test-Path $csSrc)) { & $csc /nologo /optimize /target:exe /out:$helperOut $csSrc | Out-Null }",
            "Remove-Item -Path '" + tempArchive.replace(/'/g, "''") + "' -Force -ErrorAction SilentlyContinue",
            "Remove-Item -Path '" + tempDir.replace(/'/g, "''") + "' -Recurse -Force -ErrorAction SilentlyContinue",
            "Remove-Item -Path '" + tempScript.replace(/'/g, "''") + "' -Force -ErrorAction SilentlyContinue"
          ];
          fs.writeFileSync(tempScript, psLines.join("\r\n"), "utf8");

          // Luncurkan lewat WMI Win32_Process agar 100% lepas dari process tree Adobe CEP
          var launchCmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + tempScript + '"';
          var wmiCmd = '([wmiclass]"Win32_Process").Create(\'' + launchCmd.replace(/'/g, "''") + '\') | Out-Null';
          cp.execFile("powershell.exe", ["-NoProfile", "-Command", wmiCmd], function (wErr) {
            if (wErr) {
              try {
                var child = cp.spawn("powershell.exe", [
                  "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", tempScript
                ], { detached: true, stdio: "ignore" });
                child.unref();
              } catch (e) { }
            }
          });

          // Tampilkan overlay mandatory hitam pekat (90% opacity) meminta restart Adobe
          var overlay = document.getElementById("restartRequiredOverlay");
          var ovTitle = document.getElementById("restartOverlayTitle");
          var ovDesc = document.getElementById("restartOverlayDesc");
          if (overlay) {
            if (ovTitle) ovTitle.textContent = (opts.isRollback ? "Rollback" : "Update") + verLabel + " Siap Dipasang";
            if (ovDesc) {
              ovDesc.innerHTML =
                "Paket <b>Stanser Panel" + escapeHtml(verLabel) + "</b> sudah lolos verifikasi keamanan." +
                (opts.isRollback ? "<br/><i>(Auto-update dijeda otomatis)</i>" : "") +
                "<br/><br/>Tutup total <b>Adobe Premiere Pro &amp; After Effects</b> sekarang, tunggu 2 detik, lalu buka ulang untuk menyelesaikan pemasangan otomatis.";
            }
            overlay.classList.remove("hidden");
          }
          showStatus("Paket" + verLabel + " siap! Tutup Premiere Pro & After Effects untuk menyelesaikan pemasangan.", "success");
        });
      } catch (e) {
        cleanupTemp();
        showStatus("Gagal memproses update" + verLabel + ": " + e.message, "error");
      }
    }

    // Unduh via curl.exe -s -L (anti-blokir firewall), fallback ke PowerShell
    cp.execFile("curl.exe", ["-s", "-L", "--max-time", "120", "-o", tempArchive, assetUrl], function (dlErr) {
      if (!dlErr && fs.existsSync(tempArchive) && fs.statSync(tempArchive).size > 1024) {
        afterDownload();
      } else {
        var psDl =
          "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; " +
          "Invoke-WebRequest -Uri '" + assetUrl.replace(/'/g, "''") + "' -OutFile '" + tempArchive.replace(/'/g, "''") + "' -UseBasicParsing";
        cp.execFile("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psDl], function (psErr) {
          if (psErr) {
            cleanupTemp();
            showStatus("Gagal mengunduh" + verLabel + ". Periksa koneksi internet.", "error");
          } else {
            afterDownload();
          }
        });
      }
    });
  }

  try {
    var _justUpdated = localStorage.getItem("sem_just_updated_ver");
    if (_justUpdated) {
      localStorage.removeItem("sem_just_updated_ver");
      setTimeout(function () {
        showStatus("Berhasil update ke v" + _justUpdated + "!", "success");
      }, 300);
    }
  } catch (e) { }

  function openPackageModal(opts) {
    var modal = document.getElementById("packageModal");
    document.getElementById("modalTitle").textContent = opts.title;
    document.getElementById("modalGlobalLabel").textContent = opts.globalLabel;
    document.getElementById("btnModalConfirm").textContent = opts.confirmText;

    var globalWrap = document.getElementById("modalGlobalWrap");
    var globalChk = document.getElementById("modalIncludeGlobal");
    if (opts.hasGlobal) {
      globalWrap.classList.remove("hidden");
      globalChk.checked = true;
    } else {
      globalWrap.classList.add("hidden");
      globalChk.checked = false;
    }

    var listEl = document.getElementById("modalPresetList");
    var searchEl = document.getElementById("modalSearch");
    searchEl.value = "";
    listEl.innerHTML = "";
    opts.presets.forEach(function (p, idx) {
      var lbl = document.createElement("label");
      lbl.className = "check-item";
      lbl.setAttribute("data-name", (p.name || "").toLowerCase());
      var hostTag = p.aeOutputModule ? "[AE] " : "[PR] ";
      lbl.innerHTML =
        '<input type="checkbox" class="modal-preset-chk" data-idx="' + idx + '" checked />' +
        "<span>" + escapeHtml(hostTag + p.name) + "</span>";
      listEl.appendChild(lbl);
    });

    searchEl.oninput = function () {
      var q = searchEl.value.trim().toLowerCase();
      listEl.querySelectorAll(".check-item").forEach(function (lbl) {
        var name = lbl.getAttribute("data-name") || "";
        if (!q || name.indexOf(q) !== -1) lbl.classList.remove("hidden");
        else lbl.classList.add("hidden");
      });
    };

    var selAll = document.getElementById("modalSelectAll");
    selAll.checked = true;
    selAll.onchange = function () {
      listEl.querySelectorAll(".check-item:not(.hidden) .modal-preset-chk").forEach(function (c) {
        c.checked = selAll.checked;
      });
    };

    var btnCancel = document.getElementById("btnModalCancel");
    var btnConfirm = document.getElementById("btnModalConfirm");

    btnCancel.onclick = function () {
      modal.classList.add("hidden");
      if (opts.onCancel) opts.onCancel();
    };

    btnConfirm.onclick = function () {
      var selected = [];
      listEl.querySelectorAll(".modal-preset-chk").forEach(function (c) {
        if (c.checked) {
          selected.push(opts.presets[parseInt(c.getAttribute("data-idx"), 10)]);
        }
      });
      var includeGlobal = globalChk.checked;
      modal.classList.add("hidden");
      opts.onConfirm(selected, includeGlobal);
    };

    modal.classList.remove("hidden");
  }

  function openExportModal() {
    if (!config.presets.length) {
      showStatus("Belum ada preset untuk di-export.", "error");
      return;
    }
    openPackageModal({
      title: "Export Package (.zip)",
      presets: config.presets,
      hasGlobal: true,
      globalLabel: "Sertakan Global Setup",
      confirmText: "Export (.zip)",
      onConfirm: function (selectedPresets, includeGlobal) {
        if (!selectedPresets.length && !includeGlobal) {
          showStatus("Pilih minimal 1 preset atau Global Setup.", "error");
          return;
        }
        runExportBundle(selectedPresets, includeGlobal);
      }
    });
  }

  function runExportBundle(selectedPresets, includeGlobal) {
    var execFile = require("child_process").execFile;
    var defaultName = includeGlobal ? "Stanser_All_Backup.zip" : "Stanser_Presets_Backup.zip";
    var psSave =
      "Add-Type -AssemblyName System.Windows.Forms; " +
      "$d = New-Object System.Windows.Forms.SaveFileDialog; " +
      "$d.Filter = 'ZIP Package (*.zip)|*.zip'; " +
      "$d.FileName = '" + defaultName + "'; " +
      "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.FileName }";

    execFile("powershell.exe", ["-NoProfile", "-STA", "-WindowStyle", "Hidden", "-Command", psSave], function (err, stdout) {
      if (err || !stdout) return;
      var zipDest = stdout.trim();
      if (!zipDest) return;

      var tempDir = path.join(os.tmpdir(), "stanser_exp_" + Date.now());
      var tempPresetsDir = path.join(tempDir, "presets");
      try {
        fs.mkdirSync(tempPresetsDir, { recursive: true });
        var bundledPresets = selectedPresets.map(function (p) {
          var copy = Object.assign({}, p);
          if (p.eprPath && fs.existsSync(p.eprPath)) {
            var eprName = path.basename(p.eprPath);
            fs.copyFileSync(p.eprPath, path.join(tempPresetsDir, eprName));
            copy.eprFileName = eprName;
          }
          delete copy.eprPath;
          return copy;
        });

        var bundleData = {
          includeGlobal: includeGlobal,
          presets: bundledPresets
        };
        if (includeGlobal) {
          bundleData.global = {
            globalRelPath: config.globalRelPath,
            globalPrefix: config.globalPrefix,
            globalSuffix: config.globalSuffix,
            dateFormat: config.dateFormat,
            timeFormat: config.timeFormat
          };
        }

        fs.writeFileSync(path.join(tempDir, "bundle.json"), JSON.stringify(bundleData, null, 2), "utf8");

        var psZip =
          "Compress-Archive -Path '" + tempDir.replace(/'/g, "''") + "\\*' -DestinationPath '" + zipDest.replace(/'/g, "''") + "' -Force";
        execFile("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psZip], function (zErr) {
          try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) { }
          if (zErr) {
            showStatus("Gagal membuat file .zip: " + zErr.message, "error");
          } else {
            showStatus("Berhasil export paket: " + path.basename(zipDest), "success");
          }
        });
      } catch (e) {
        showStatus("Error export paket: " + e.message, "error");
      }
    });
  }

  function importBundle() {
    var execFile = require("child_process").execFile;
    var psOpen =
      "Add-Type -AssemblyName System.Windows.Forms; " +
      "$d = New-Object System.Windows.Forms.OpenFileDialog; " +
      "$d.Filter = 'ZIP Package (*.zip)|*.zip'; " +
      "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.FileName }";

    execFile("powershell.exe", ["-NoProfile", "-STA", "-WindowStyle", "Hidden", "-Command", psOpen], function (err, stdout) {
      if (err || !stdout) return;
      var zipSrc = stdout.trim();
      if (!zipSrc) return;

      var tempDir = path.join(os.tmpdir(), "stanser_imp_" + Date.now());
      var psUnzip =
        "Expand-Archive -Path '" + zipSrc.replace(/'/g, "''") + "' -DestinationPath '" + tempDir.replace(/'/g, "''") + "' -Force";

      execFile("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psUnzip], function (uErr) {
        if (uErr) {
          showStatus("Gagal membuka file .zip: " + uErr.message, "error");
          return;
        }
        try {
          var bundlePath = path.join(tempDir, "bundle.json");
          if (!fs.existsSync(bundlePath)) {
            showStatus("File .zip tidak valid (bundle.json tidak ditemukan).", "error");
            return;
          }
          var bundle = JSON.parse(fs.readFileSync(bundlePath, "utf8"));
          var bundlePresets = bundle.presets || [];
          var hasGlobal = !!(bundle.includeGlobal && bundle.global);

          openPackageModal({
            title: "Import Package (.zip)",
            presets: bundlePresets,
            hasGlobal: hasGlobal,
            globalLabel: "Timpa Global Setup",
            confirmText: "Import",
            onCancel: function () {
              try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) { }
            },
            onConfirm: function (selectedPresets, applyGlobal) {
              try {
                if (!fs.existsSync(presetsDir)) {
                  fs.mkdirSync(presetsDir, { recursive: true });
                }

                var importedPresets = selectedPresets.map(function (p) {
                  var newId = "p_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
                  var newEprPath = "";
                  if (p.eprFileName) {
                    var srcEpr = path.join(tempDir, "presets", p.eprFileName);
                    if (fs.existsSync(srcEpr)) {
                      newEprPath = path.join(presetsDir, newId + "_" + p.eprFileName);
                      fs.copyFileSync(srcEpr, newEprPath);
                    }
                  }
                  return {
                    id: newId,
                    name: p.name,
                    category: p.category || "",
                    color: p.color || "",
                    pinned: !!p.pinned,
                    eprPath: newEprPath,
                    aeOutputModule: p.aeOutputModule || "",
                    ext: p.ext || ".mp4",
                    template: p.template || "{seq}",
                    relPath: p.relPath || ""
                  };
                });

                config.presets = config.presets.concat(importedPresets);

                if (applyGlobal && hasGlobal) {
                  config.globalRelPath = bundle.global.globalRelPath || "";
                  config.globalPrefix = bundle.global.globalPrefix || "";
                  config.globalSuffix = bundle.global.globalSuffix || "";
                  config.dateFormat = bundle.global.dateFormat || "YYMMDD";
                  config.timeFormat = bundle.global.timeFormat || "HH.mm";
                  document.getElementById("globalRelPath").value = config.globalRelPath;
                  document.getElementById("globalPrefix").value = config.globalPrefix;
                  document.getElementById("globalSuffix").value = config.globalSuffix;
                  document.getElementById("globalDateFormat").value = config.dateFormat;
                  document.getElementById("globalTimeFormat").value = config.timeFormat;
                }

                saveConfig();
                renderPresetList("manage");
                renderPresetList("export");
                showStatus("Berhasil import " + importedPresets.length + " preset!", "success");
              } catch (e) {
                showStatus("Error import paket: " + e.message, "error");
              } finally {
                try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) { }
              }
            }
          });
        } catch (e) {
          showStatus("Error membaca paket: " + e.message, "error");
          try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (err) { }
        }
      });
    });
  }

  function updateAEGlobalBarVisibility(activeTab) {
    var bar = document.getElementById("aeGlobalBar");
    if (!bar) return;
    if (!isAE) {
      bar.classList.add("hidden");
      return;
    }
    var tabName = activeTab;
    if (!tabName) {
      var activeBtn = document.querySelector(".tab-btn.active");
      tabName = activeBtn ? activeBtn.getAttribute("data-tab") : "export";
    }
    var showBar = (tabName === "ae-render" || tabName === "ae-tools");
    bar.classList.toggle("hidden", !showBar);
  }

  function getStanserAERootDir() {
    var extHtml = decodeURIComponent(window.location.pathname).replace(/^\/([A-Za-z]:)/, "$1");
    return path.join(path.dirname(extHtml), "jsx", "stanser_ae");
  }

  function escapeExtendScriptStr(str) {
    return String(str || "")
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\r/g, "\\r")
      .replace(/\n/g, "\\n");
  }

  function dispatchStanserAEScript(relPath, aspectRatioLabel, targetScope, presetOverride) {
    var ratioArg = aspectRatioLabel ? ('"' + escapeExtendScriptStr(aspectRatioLabel) + '"') : '""';
    var renderMode = (typeof config !== "undefined" && config && config.mode === "premiere") ? "direct" : "ame";
    var scopeArg = (targetScope === "all") ? '"all"' : '"active"';
    var ovArg = presetOverride ? ('"' + escapeExtendScriptStr(JSON.stringify(presetOverride)) + '"') : '""';
    var cmd = 'STANSER_AE_runScript("' + escapeExtendScriptStr(relPath) + '", ' + ratioArg + ', "' + renderMode + '", ' + scopeArg + ', ' + ovArg + ')';
    cs.evalScript(cmd, function (res) {
      var resStr = String(res || "");
      if (resStr.indexOf("ERR:") === 0) {
        showStatus(resStr.substring(4), "error");
      } else if (resStr.indexOf("OK:AME:") === 0) {
        var cnt = resStr.substring("OK:AME:".length);
        showStatus("Terkirim ke Media Encoder (" + cnt + " item).", "success");
      }
    });
  }

  function runStanserAEScript(relPath, aspectRatioLabel, presetOverride) {
    if (!isAE || !relPath) return;
    cs.evalScript("QE_getSelectedSequences()", function (selRes) {
      var selected = [];
      try { selected = JSON.parse(selRes || "[]"); } catch (e) { selected = []; }

      if (selected.length > 1) {
        var modal = document.getElementById("multiSeqModal");
        var listEl = document.getElementById("multiSeqList");
        var subEl = document.getElementById("multiSeqSubtitle");
        var progWrap = document.getElementById("multiSeqProgressWrap");
        var progBar = document.getElementById("multiSeqProgressBar");
        var btnCancel = document.getElementById("btnMultiSeqCancel");
        var btnActive = document.getElementById("btnMultiSeqActive");
        var btnAll = document.getElementById("btnMultiSeqAll");

        document.getElementById("multiSeqTitle").textContent = "Antrekan " + selected.length + " " + termSeq + " Terpilih?";
        subEl.textContent = "Terdeteksi beberapa " + termSeqLower + " terpilih di Project Panel:";
        progWrap.classList.add("hidden");
        progBar.style.width = "0%";
        listEl.innerHTML = selected.map(function (s, idx) {
          return "<div>" + (idx + 1) + ". " + escapeHtml(s.name) + "</div>";
        }).join("");
        btnCancel.classList.remove("hidden");
        btnActive.classList.remove("hidden");
        btnAll.classList.remove("hidden");
        btnAll.textContent = "Queue All (" + selected.length + ")";
        modal.classList.remove("hidden");

        btnCancel.onclick = function () {
          modal.classList.add("hidden");
        };
        btnActive.onclick = function () {
          modal.classList.add("hidden");
          dispatchStanserAEScript(relPath, aspectRatioLabel, "active", presetOverride);
        };
        btnAll.onclick = function () {
          modal.classList.add("hidden");
          dispatchStanserAEScript(relPath, aspectRatioLabel, "all", presetOverride);
        };
        return;
      }

      dispatchStanserAEScript(relPath, aspectRatioLabel, "active", presetOverride);
    });
  }

  function getStanserAEConfigFiles() {
    var docsDir = path.join(os.homedir(), "Documents", "StanserAPP", "ae_script");
    return {
      dir: docsDir,
      jsonPath: path.join(docsDir, "stanser_panel_config.json"),
      namaPath: path.join(docsDir, "nama_saya.txt")
    };
  }

  function writeStanserAEConfigDirect(key, val) {
    try {
      var files = getStanserAEConfigFiles();
      if (!fs.existsSync(files.dir)) fs.mkdirSync(files.dir, { recursive: true });
      var cfg = { mode: "online_editor", nama: "" };
      if (fs.existsSync(files.jsonPath)) {
        try {
          var parsed = JSON.parse(fs.readFileSync(files.jsonPath, "utf8"));
          if (parsed && typeof parsed === "object") {
            if (parsed.mode === "motion_graphics") cfg.mode = "motion_graphics";
            if (parsed.nama) cfg.nama = String(parsed.nama);
          }
        } catch (eRead) { }
      }
      cfg[key] = String(val || "");
      fs.writeFileSync(files.jsonPath, JSON.stringify(cfg, null, 2), "utf8");
      if (key === "nama") {
        fs.writeFileSync(files.namaPath, String(val || ""), "utf8");
      }
    } catch (e) { }
  }

  function loadStanserAEConfig() {
    if (!isAE) return;
    var modeSel = document.getElementById("aeWorkMode");
    var nameInput = document.getElementById("aeUserName");
    try {
      var files = getStanserAEConfigFiles();
      var loadedMode = "online_editor";
      var loadedNama = "";
      if (fs.existsSync(files.jsonPath)) {
        var parsed = JSON.parse(fs.readFileSync(files.jsonPath, "utf8"));
        if (parsed && parsed.mode === "motion_graphics") loadedMode = "motion_graphics";
        if (parsed && parsed.nama) loadedNama = String(parsed.nama);
      }
      if (!loadedNama && fs.existsSync(files.namaPath)) {
        loadedNama = fs.readFileSync(files.namaPath, "utf8").trim();
      }
      if (modeSel) modeSel.value = loadedMode;
      if (nameInput) nameInput.value = loadedNama;
    } catch (e) { }
    cs.evalScript("typeof STANSER_AE_getConfig === 'function' ? STANSER_AE_getConfig() : ''", function (res) {
      if (!res) return;
      try {
        var cfg = JSON.parse(res);
        if (modeSel && cfg.mode) modeSel.value = cfg.mode;
        if (nameInput && cfg.nama !== undefined && !nameInput.value) nameInput.value = cfg.nama;
      } catch (e) { }
    });
  }

  function populateAEDropdowns() {
    var rootDir = getStanserAERootDir();
    document.querySelectorAll("select[data-ae-folder]").forEach(function (sel) {
      var folderName = sel.getAttribute("data-ae-folder");
      var defaultLabel = sel.options[0] ? sel.options[0].textContent : folderName;
      sel.innerHTML = "";
      var defOpt = document.createElement("option");
      defOpt.value = "";
      defOpt.textContent = defaultLabel;
      sel.appendChild(defOpt);

      var dirPath = path.join(rootDir, folderName);
      try {
        if (fs.existsSync(dirPath)) {
          var files = fs.readdirSync(dirPath).filter(function (f) {
            return /\.jsx$/i.test(f);
          }).sort();
          files.forEach(function (f) {
            var opt = document.createElement("option");
            opt.value = folderName + "/" + f;
            opt.textContent = f.replace(/\.jsx$/i, "");
            sel.appendChild(opt);
          });
        }
      } catch (e) { }

      if (!sel.dataset.aeBound) {
        sel.dataset.aeBound = "1";
        sel.addEventListener("change", function () {
          var val = sel.value;
          if (val) runStanserAEScript(val);
          sel.selectedIndex = 0;
        });
      }
    });
  }

  function initAEAllScriptsPicker() {
    var searchEl = document.getElementById("aeAllScriptsSearch");
    var dropdownEl = document.getElementById("aeAllScriptsDropdown");
    if (!searchEl || !dropdownEl || searchEl.dataset.aeBound) return;
    searchEl.dataset.aeBound = "1";

    var allFiles = [];
    try {
      var dirPath = path.join(getStanserAERootDir(), "All_Scripts");
      if (fs.existsSync(dirPath)) {
        allFiles = fs.readdirSync(dirPath).filter(function (f) {
          return /\.jsx$/i.test(f);
        }).sort();
      }
    } catch (e) { }

    function renderDropdown(query) {
      var q = String(query || "").trim().toLowerCase();
      var matches = allFiles.filter(function (f) {
        return !q || f.toLowerCase().indexOf(q) !== -1;
      });
      dropdownEl.innerHTML = "";
      if (!matches.length) {
        var emptyEl = document.createElement("div");
        emptyEl.style.cssText = "padding:8px 12px; font-size:11px; color:#888;";
        emptyEl.textContent = "Script tidak ditemukan.";
        dropdownEl.appendChild(emptyEl);
      } else {
        matches.forEach(function (f) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "dropdown-item";
          btn.textContent = f.replace(/\.jsx$/i, "");
          btn.addEventListener("mousedown", function (ev) {
            ev.preventDefault();
            dropdownEl.classList.add("hidden");
            runStanserAEScript("All_Scripts/" + f);
          });
          dropdownEl.appendChild(btn);
        });
      }
      dropdownEl.classList.remove("hidden");
    }

    searchEl.addEventListener("focus", function () { renderDropdown(searchEl.value); });
    searchEl.addEventListener("input", function () { renderDropdown(searchEl.value); });
    searchEl.addEventListener("blur", function () {
      setTimeout(function () { dropdownEl.classList.add("hidden"); }, 150);
    });
  }

  function initStanserAEUI() {
    document.querySelectorAll(".ae-subtab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.querySelectorAll(".ae-subtab-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        var sub = btn.getAttribute("data-subtab");
        ["main", "ai", "moveit", "manage"].forEach(function (s) {
          var panel = document.getElementById("ae-sub-" + s);
          if (!panel) return;
          panel.classList.toggle("hidden", s !== sub);
        });
      });
    });

    document.querySelectorAll("[data-ae-script]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.id === "btnAeBackup") {
          triggerProjectBackup();
          return;
        }
        var rel = btn.getAttribute("data-ae-script");
        var ratio = btn.getAttribute("data-ae-ratio") || "";
        runStanserAEScript(rel, ratio);
      });
    });

    var modeSel = document.getElementById("aeWorkMode");
    if (modeSel) {
      modeSel.addEventListener("change", function () {
        writeStanserAEConfigDirect("mode", modeSel.value);
        cs.evalScript('if (typeof STANSER_AE_setConfig === "function") STANSER_AE_setConfig("mode", "' + escapeExtendScriptStr(modeSel.value) + '")');
      });
    }

    var nameInput = document.getElementById("aeUserName");
    var badge = document.getElementById("aeNameSavedBadge");
    var nameTimer = null;
    function saveNamaNow() {
      if (!nameInput) return;
      writeStanserAEConfigDirect("nama", nameInput.value);
      cs.evalScript('if (typeof STANSER_AE_setConfig === "function") STANSER_AE_setConfig("nama", "' + escapeExtendScriptStr(nameInput.value) + '")', function () {
        if (badge) {
          badge.classList.remove("hidden");
          setTimeout(function () { badge.classList.add("hidden"); }, 1500);
        }
      });
    }
    if (nameInput) {
      nameInput.addEventListener("input", function () {
        if (nameTimer) clearTimeout(nameTimer);
        nameTimer = setTimeout(saveNamaNow, 250);
      });
      nameInput.addEventListener("change", saveNamaNow);
      nameInput.addEventListener("blur", saveNamaNow);
    }

    populateAEDropdowns();
    initAEAllScriptsPicker();
    updateAEGlobalBarVisibility();
  }

  function initTabsHoverScroll() {
    var wrap = document.getElementById("tabsScrollWrap");
    var tabsEl = document.getElementById("mainTabsBar");
    var fadeLeft = document.getElementById("tabsFadeLeft");
    var fadeRight = document.getElementById("tabsFadeRight");
    if (!wrap || !tabsEl || !fadeLeft || !fadeRight) return;

    function updateFades() {
      var maxScroll = tabsEl.scrollWidth - tabsEl.clientWidth;
      fadeLeft.classList.toggle("visible", tabsEl.scrollLeft > 2);
      fadeRight.classList.toggle("visible", maxScroll > 2 && tabsEl.scrollLeft < maxScroll - 2);
    }

    var scrollDir = 0;
    var rafId = null;

    function stepScroll() {
      if (scrollDir === 0) {
        rafId = null;
        return;
      }
      tabsEl.scrollLeft += scrollDir * 3.5;
      updateFades();
      rafId = requestAnimationFrame(stepScroll);
    }

    wrap.addEventListener("mousemove", function (e) {
      var rect = wrap.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var maxScroll = tabsEl.scrollWidth - tabsEl.clientWidth;
      if (maxScroll <= 2) {
        scrollDir = 0;
        return;
      }
      if (x > rect.width - 34 && tabsEl.scrollLeft < maxScroll - 1) {
        scrollDir = 1;
        if (!rafId) rafId = requestAnimationFrame(stepScroll);
      } else if (x < 34 && tabsEl.scrollLeft > 1) {
        scrollDir = -1;
        if (!rafId) rafId = requestAnimationFrame(stepScroll);
      } else {
        scrollDir = 0;
      }
    });

    wrap.addEventListener("mouseleave", function () {
      scrollDir = 0;
    });

    tabsEl.addEventListener("scroll", updateFades);
    window.addEventListener("resize", updateFades);
    setTimeout(updateFades, 120);
  }

  var btnUninstallExt = document.getElementById("btnUninstallExt");
  var uninstallModal = document.getElementById("uninstallModal");
  var uninstallStep1 = document.getElementById("uninstallStep1");
  var uninstallStep2 = document.getElementById("uninstallStep2");
  var uninstallRemoveData = document.getElementById("uninstallRemoveData");
  var uninstallDataNotice = document.getElementById("uninstallDataNotice");
  var btnUninstallCancel = document.getElementById("btnUninstallCancel");
  var btnUninstallNext = document.getElementById("btnUninstallNext");
  var btnUninstallConfirm = document.getElementById("btnUninstallConfirm");

  if (btnUninstallExt && uninstallModal) {
    btnUninstallExt.addEventListener("click", function () {
      document.getElementById("headerDropdown").classList.add("hidden");
      uninstallRemoveData.checked = false;
      uninstallStep1.classList.remove("hidden");
      uninstallStep2.classList.add("hidden");
      btnUninstallNext.classList.remove("hidden");
      btnUninstallConfirm.classList.add("hidden");
      uninstallModal.classList.remove("hidden");
    });

    btnUninstallCancel.addEventListener("click", function () {
      uninstallModal.classList.add("hidden");
    });

    btnUninstallNext.addEventListener("click", function () {
      uninstallStep1.classList.add("hidden");
      uninstallStep2.classList.remove("hidden");
      btnUninstallNext.classList.add("hidden");
      btnUninstallConfirm.classList.remove("hidden");
      uninstallDataNotice.textContent = uninstallRemoveData.checked
        ? "Data preset dan pengaturan juga akan ikut dihapus."
        : "Data preset dan pengaturan Anda tetap disimpan aman.";
    });

    btnUninstallConfirm.addEventListener("click", function () {
      var extDir = path.join(
        process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
        "Adobe", "CEP", "extensions", "QuickExportManager"
      );
      var removeData = uninstallRemoveData.checked;
      var extEsc = extDir.replace(/'/g, "''");
      var cfgEsc = configDir.replace(/'/g, "''");
      var psLines = [
        "$Host.UI.RawUI.WindowTitle = 'Uninstall Stanser Panel'",
        "Write-Host '============================================' -ForegroundColor Cyan",
        "Write-Host '  Uninstall Stanser Panel' -ForegroundColor Cyan",
        "Write-Host '============================================' -ForegroundColor Cyan",
        "Write-Host ''",
        "Write-Host 'Menunggu Adobe Premiere Pro / After Effects ditutup...' -ForegroundColor Yellow",
        "Write-Host 'Silakan tutup aplikasi Adobe sekarang.' -ForegroundColor Gray",
        "while ((Get-Process -Name 'Adobe Premiere Pro' -ErrorAction SilentlyContinue) -or (Get-Process -Name 'AfterFX' -ErrorAction SilentlyContinue)) {",
        "  Start-Sleep -Seconds 1",
        "}",
        "Start-Sleep -Milliseconds 800",
        "if (Test-Path '" + extEsc + "') { Remove-Item -LiteralPath '" + extEsc + "' -Recurse -Force -ErrorAction SilentlyContinue }",
        (removeData ? "if (Test-Path '" + cfgEsc + "') { Remove-Item -LiteralPath '" + cfgEsc + "' -Recurse -Force -ErrorAction SilentlyContinue }" : ""),
        "Write-Host ''",
        "if (!(Test-Path '" + extEsc + "')) {",
        "  Write-Host '[SELESAI] Stanser Panel berhasil di-uninstall.' -ForegroundColor Green",
        "} else {",
        "  Write-Host '[PERINGATAN] Beberapa file masih terkunci. Coba hapus manual: " + extEsc + "' -ForegroundColor Red",
        "}",
        "Write-Host ''",
        "Read-Host 'Tekan Enter untuk menutup jendela ini'"
      ].filter(Boolean).join("\r\n");

      try {
        var psScriptPath = path.join(os.tmpdir(), "stanser_uninstall.ps1");
        fs.writeFileSync(psScriptPath, psLines, "utf8");
        var childProc = require("child_process");
        childProc.spawn("cmd.exe", ["/c", "start", "", "powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", psScriptPath], {
          detached: true,
          stdio: "ignore"
        }).unref();
        uninstallModal.classList.add("hidden");
        showStatus("Jendela Uninstall terbuka. Silakan tutup Premiere Pro / After Effects.", "success");
      } catch (err) {
        uninstallModal.classList.add("hidden");
        showStatus("Gagal uninstall otomatis: " + err.message, "error");
      }
    });
  }

  initUI();
  initStanserAEUI();
  initTabsHoverScroll();
})();



