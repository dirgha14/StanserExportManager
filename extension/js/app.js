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
  }
  applyHostUI();

  function ensureDefaultAEPresets(outputModules) {
    if (!isAE || !Array.isArray(outputModules) || !outputModules.length) return;
    var changed = false;
    var beforeLen = (config.presets || []).length;
    config.presets = (config.presets || []).filter(function (p) {
      return p.id !== "def_ae_lossless" && p.id !== "def_ae_lossless_with_alpha";
    });
    if (config.presets.length !== beforeLen) changed = true;

    var preferred = ["High Quality", "High Quality with Alpha"];
    var h264Matches = outputModules.filter(function (n) { return /h\.?264/i.test(n); });
    var chosen = preferred.filter(function (n) { return outputModules.indexOf(n) !== -1; }).concat(h264Matches.slice(0, 2));
    if (!chosen.length) chosen = outputModules.filter(function (n) { return !/lossless/i.test(n); }).slice(0, 2);

    chosen.forEach(function (tmplName) {
      var defId = "def_ae_" + tmplName.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      var existing = (config.presets || []).find(function (p) { return p.id === defId; });
      if (!existing) {
        config.presets.push({
          id: defId,
          name: tmplName,
          category: "Default",
          color: "",
          pinned: false,
          isBuiltIn: true,
          eprPath: "",
          aeOutputModule: tmplName,
          ext: /h\.?264/i.test(tmplName) ? ".mp4" : ".mov",
          template: "{seq}",
          relPath: ""
        });
        changed = true;
      } else if (!existing.isBuiltIn || existing.isDefault) {
        existing.isBuiltIn = true;
        delete existing.isDefault;
        changed = true;
      }
    });

    var advancedTargets = [
      { name: "MOV RGBA", ext: ".mov" },
      { name: "MOV 4444", ext: ".mov" },
      { name: "H.264 - Match Render Settings - 40 Mbps", ext: ".mp4" },
      { name: "Still PNG", ext: ".png" },
      { name: "Still PSD", ext: ".psd" }
    ];
    advancedTargets.forEach(function (item) {
      var normTarget = item.name.replace(/\s+/g, " ").trim().toLowerCase();
      var matched = outputModules.find(function (n) {
        return String(n).replace(/\s+/g, " ").trim().toLowerCase() === normTarget;
      });
      if (!matched) return;
      var advId = "def_ae_adv_" + item.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      var existingAdv = (config.presets || []).find(function (p) { return p.id === advId; });
      if (!existingAdv) {
        config.presets.push({
          id: advId,
          name: item.name,
          category: "Advanced",
          color: "",
          pinned: false,
          isBuiltIn: true,
          eprPath: "",
          aeOutputModule: matched,
          ext: item.ext,
          template: "{seq}",
          relPath: ""
        });
        changed = true;
      }
    });
    if (changed) {
      saveConfig(true);
      renderPresetList();
    }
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

  function ensureDefaultPresets() {
    if (!config.presets) config.presets = [];
    var changed = false;

    if (isAE) {
      var beforeLen = config.presets.length;
      config.presets = config.presets.filter(function (p) {
        return p.id !== "def_ae_lossless" && p.id !== "def_ae_lossless_with_alpha";
      });
      if (config.presets.length !== beforeLen) changed = true;

      BUILTIN_AE_PRESETS.forEach(function (bp) {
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
            aeOutputModule: bp.aeOutputModule,
            ext: bp.ext,
            template: bp.template,
            relPath: bp.relPath
          });
          changed = true;
        } else {
          if (!existing.isBuiltIn || existing.category !== bp.category || !existing.aeOutputModule) {
            existing.isBuiltIn = true;
            existing.category = bp.category;
            existing.aeOutputModule = existing.aeOutputModule || bp.aeOutputModule;
            delete existing.isDefault;
            changed = true;
          }
        }
      });
      if (changed) saveConfig(true);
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

    return String(template || "")
      .replace(/\{seq\}/gi, seqClean)
      .replace(/\{proj\}/gi, projClean)
      .replace(/\{preset\}/gi, presetClean)
      .replace(/\{date\}/gi, dateStr)
      .replace(/\{time\}/gi, timeStr);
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

        var pinBtn = document.createElement("button");
        pinBtn.className = "pin-btn" + (p.pinned ? " pinned" : "");
        pinBtn.title = p.pinned ? "Lepas Pin" : "Pin ke Favorit";
        pinBtn.textContent = "★";
        pinBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          p.pinned = !p.pinned;
          saveConfig();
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
          var fullOut = buildOutputPath(p);
          var rawRel = ((p.relPath || "").trim() || (config.globalRelPath || "").trim());
          var fileOnly = path.basename(fullOut);
          previewEl.textContent = rawRel ? (rawRel.replace(/[\\/]+$/, "") + "\\" + fileOnly) : fileOnly;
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
        info.className = "preset-btn";
        applyPresetColor(info, p);
        info.style.cursor = "default";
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
        sw.style.cursor = "pointer";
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
    var omSelReset = document.getElementById("presetAeOutputModule");
    if (omSelReset) omSelReset.value = "";
    document.getElementById("btnCancelEdit").classList.add("hidden");
  }

  function backupExistingFile(filePath) {
    var dir = path.dirname(filePath);
    var ext = path.extname(filePath);
    var base = path.basename(filePath, ext);
    var now = new Date();
    var days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    var dayName = days[now.getDay()];
    var yy = String(now.getFullYear()).slice(-2);
    var mm = pad2(now.getMonth() + 1);
    var dd = pad2(now.getDate());
    var hh = pad2(now.getHours());
    var min = pad2(now.getMinutes());
    var ss = pad2(now.getSeconds());

    var yymmdd = yy + mm + dd;
    var dateFolder = yymmdd + " (" + dayName + ")";
    var timeFolder = hh + "_" + min;
    var suffix = "__BACKUP - " + yymmdd + " (" + hh + "." + min + "." + ss + ")";

    var backupRoot = path.join(dir, "_backup");
    var destDir = path.join(backupRoot, dateFolder, timeFolder);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    var destPath = path.join(destDir, base + suffix + ext);
    var stat = fs.statSync(filePath);
    try {
      fs.renameSync(filePath, destPath);
    } catch (e) {
      fs.copyFileSync(filePath, destPath);
      fs.unlinkSync(filePath);
    }

    var realTimeStr = now.getFullYear() + "-" + mm + "-" + dd + " " + hh + ":" + min + ":" + ss;
    var batchId = "stanser-" + now.getTime();
    var sep = new Array(81).join("=");
    var logText =
      "\n" + sep + "\n" +
      "[BATCH_START]\n" +
      "id=" + batchId + "\n" +
      "timestamp=" + dateFolder + "/" + timeFolder + "\n" +
      "real_time=" + realTimeStr + "\n" +
      "day=" + dayName + "\n" +
      "mode=MOVE\n" +
      sep + "\n\n" +
      "[ITEM]\n" +
      "status=SUCCESS\n" +
      "original_path=" + filePath + "\n" +
      "original_name=" + path.basename(filePath) + "\n" +
      "backup_full_path=" + destPath + "\n" +
      "ref_backup_path=\n" +
      "file_size=" + stat.size + "\n" +
      "mtime=" + Math.floor(stat.mtimeMs / 1000) + "\n\n" +
      "[BATCH_END]\n" +
      "total_items=1\n" +
      "new_count=1\n" +
      "identical_count=0\n" +
      sep + "\n\n";

    fs.appendFileSync(path.join(backupRoot, "history.txt"), logText, "utf8");
    return destPath;
  }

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
          aeOutputModule: preset.aeOutputModule || ""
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
                showStatus(label + path.basename(r.outputPath), "success");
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
            try {
              backupExistingFile(outPath);
              dispatchExport(outPath, true);
            } catch (err) {
              if (!onDone) showStatus("Gagal backup file lama: " + err.message, "error");
              if (onDone) onDone(false);
            }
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

  function runExport(preset) {
    if (!isAE && !fs.existsSync(preset.eprPath)) {
      showStatus("File .epr tidak ditemukan: " + preset.eprPath, "error");
      return;
    }
    if (isAE && !preset.aeOutputModule) {
      showStatus("Output Module Template AE belum dipilih pada preset ini.", "error");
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

    document.querySelectorAll(".token-pill").forEach(function (pill) {
      pill.addEventListener("click", function () {
        hideTokenTooltip();
        var targetId = pill.getAttribute("data-target");
        var token = pill.getAttribute("data-token");
        var input = document.getElementById(targetId);
        input.value = input.value + token;
        input.focus();
      });
      pill.addEventListener("mouseenter", function () {
        hideTokenTooltip();
        tokenTooltipTimer = setTimeout(function () {
          showTokenTooltip(pill);
        }, 500);
      });
      pill.addEventListener("mouseleave", hideTokenTooltip);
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
      checkForUpdates(true);
    });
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

  var CURRENT_VERSION = "1.0.83";
  var VERSION_URL = "https://api.github.com/repos/dirgha14/StanserExportManager/contents/version.json";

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

  function checkForUpdates(manual) {
    try {
      if (manual) showStatus("Memeriksa update...", "success");
      var https = require("https");

      function handleVersionBody(body) {
        try {
          var info = JSON.parse(body.replace(/^\uFEFF/, ""));
          if (info.version && compareVersions(info.version, CURRENT_VERSION) > 0 && info.zipUrl) {
            runOnlineUpdate(info.zipUrl, info.version);
          } else if (manual) {
            showStatus("Sudah menggunakan versi terbaru (v" + CURRENT_VERSION + ").", "success");
          }
        } catch (e) { }
      }

      function fetchViaCurl(url) {
        try {
          var cp = require("child_process");
          cp.execFile("curl.exe", ["-s", "-L", "--max-time", "15", url], function (err, stdout) {
            if (!err && stdout && stdout.trim()) {
              handleVersionBody(stdout);
              return;
            }
            if (manual) showStatus("Tidak dapat terhubung ke server update. Pastikan koneksi internet aktif.", "error");
          });
        } catch (e) {
          if (manual) showStatus("Tidak dapat terhubung ke server update. Pastikan koneksi internet aktif.", "error");
        }
      }

      function fetchViaBrowser(url) {
        if (typeof fetch !== "function") {
          fetchViaCurl(url);
          return;
        }
        fetch(url)
          .then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.text();
          })
          .then(function (text) {
            handleVersionBody(text);
          })
          .catch(function () {
            fetchViaCurl(url);
          });
      }

      function fetchRawFallback() {
        var rawUrl = "https://raw.githubusercontent.com/dirgha14/StanserExportManager/main/version.json?t=" + Date.now();
        https.get(rawUrl, function (r2) {
          if (r2.statusCode !== 200) {
            fetchViaBrowser(rawUrl);
            return;
          }
          var b2 = "";
          r2.on("data", function (c) { b2 += c; });
          r2.on("end", function () { handleVersionBody(b2); });
        }).on("error", function () {
          fetchViaBrowser(rawUrl);
        });
      }

      var opts = {
        hostname: "api.github.com",
        path: "/repos/dirgha14/StanserExportManager/contents/version.json?t=" + Date.now(),
        headers: {
          "User-Agent": "StanserExportManager",
          "Accept": "application/vnd.github.v3.raw"
        }
      };
      https.get(opts, function (res) {
        if (res.statusCode !== 200) {
          fetchRawFallback();
          return;
        }
        var body = "";
        res.on("data", function (chunk) { body += chunk; });
        res.on("end", function () { handleVersionBody(body); });
      }).on("error", function () {
        fetchRawFallback();
      });
    } catch (e) { }
  }

  function runOnlineUpdate(zipUrl, newVersion) {
    var execFile = require("child_process").execFile;
    var tempZip = path.join(os.tmpdir(), "stanser_upd_" + Date.now() + ".zip");
    var tempDir = path.join(os.tmpdir(), "stanser_upd_dir_" + Date.now());
    var extDst = path.join(
      process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "Adobe", "CEP", "extensions", "QuickExportManager"
    );
    var verLabel = newVersion ? " v" + newVersion : "";
    showStatus("Mengunduh & memasang update" + verLabel + "...", "success");
    var psCmd =
      "Invoke-WebRequest -Uri '" + zipUrl.replace(/'/g, "''") + "' -OutFile '" + tempZip.replace(/'/g, "''") + "'; " +
      "Expand-Archive -Path '" + tempZip.replace(/'/g, "''") + "' -DestinationPath '" + tempDir.replace(/'/g, "''") + "' -Force; " +
      "Copy-Item -Path '" + path.join(tempDir, "extension").replace(/'/g, "''") + "\\*' -Destination '" + extDst.replace(/'/g, "''") + "' -Recurse -Force";

    execFile("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psCmd], function (err) {
      try { fs.rmSync(tempZip, { force: true }); } catch (e) { }
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) { }
      if (err) {
        showStatus("Gagal update" + verLabel + ": " + err.message, "error");
      } else {
        try {
          if (newVersion) localStorage.setItem("sem_just_updated_ver", newVersion);
        } catch (e) { }
        location.reload();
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

  function runStanserAEScript(relPath, aspectRatioLabel) {
    if (!isAE || !relPath) return;
    var ratioArg = aspectRatioLabel ? ('"' + escapeExtendScriptStr(aspectRatioLabel) + '"') : '""';
    var cmd = 'STANSER_AE_runScript("' + escapeExtendScriptStr(relPath) + '", ' + ratioArg + ')';
    cs.evalScript(cmd, function (res) {
      if (res && String(res).indexOf("ERR:") === 0) {
        showStatus(String(res).substring(4), "error");
      }
    });
  }

  function loadStanserAEConfig() {
    if (!isAE) return;
    cs.evalScript("typeof STANSER_AE_getConfig === 'function' ? STANSER_AE_getConfig() : ''", function (res) {
      if (!res) return;
      try {
        var cfg = JSON.parse(res);
        var modeSel = document.getElementById("aeWorkMode");
        var nameInput = document.getElementById("aeUserName");
        if (modeSel && cfg.mode) modeSel.value = cfg.mode;
        if (nameInput && cfg.nama !== undefined) nameInput.value = cfg.nama;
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
        var rel = btn.getAttribute("data-ae-script");
        var ratio = btn.getAttribute("data-ae-ratio") || "";
        runStanserAEScript(rel, ratio);
      });
    });

    var modeSel = document.getElementById("aeWorkMode");
    if (modeSel) {
      modeSel.addEventListener("change", function () {
        cs.evalScript('STANSER_AE_setConfig("mode", "' + escapeExtendScriptStr(modeSel.value) + '")');
      });
    }

    var nameInput = document.getElementById("aeUserName");
    var badge = document.getElementById("aeNameSavedBadge");
    var nameTimer = null;
    if (nameInput) {
      nameInput.addEventListener("input", function () {
        if (nameTimer) clearTimeout(nameTimer);
        nameTimer = setTimeout(function () {
          cs.evalScript('STANSER_AE_setConfig("nama", "' + escapeExtendScriptStr(nameInput.value) + '")', function () {
            if (badge) {
              badge.classList.remove("hidden");
              setTimeout(function () { badge.classList.add("hidden"); }, 1500);
            }
          });
        }, 300);
      });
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
        "$Host.UI.RawUI.WindowTitle = 'Uninstall Stanser Export Manager'",
        "Write-Host '============================================' -ForegroundColor Cyan",
        "Write-Host '  Uninstall Stanser Export Manager' -ForegroundColor Cyan",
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
        "  Write-Host '[SELESAI] Stanser Export Manager berhasil di-uninstall.' -ForegroundColor Green",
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



