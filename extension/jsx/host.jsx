// QuickExport Manager - ExtendScript Backend (ES3 compatible)

function _qeEscapeJson(str) {
    if (str === null || str === undefined) return "";
    return String(str)
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r")
        .replace(/\t/g, "\\t");
}

function QE_getContext() {
    try {
        var proj = app.project;
        if (!proj) {
            return '{"hasProject":false,"hasSequence":false}';
        }
        var projPath = proj.path ? String(proj.path) : "";
        var projName = proj.name ? String(proj.name) : "";
        var projDir = "";
        if (projPath) {
            var f = new File(projPath);
            if (f.parent) {
                projDir = f.parent.fsName;
            }
        }
        var seq = proj.activeSequence;
        var hasSeq = !!seq;
        var seqName = hasSeq && seq.name ? String(seq.name) : "";

        return '{' +
            '"hasProject":true,' +
            '"projectPath":"' + _qeEscapeJson(projPath) + '",' +
            '"projectDir":"' + _qeEscapeJson(projDir) + '",' +
            '"projectName":"' + _qeEscapeJson(projName) + '",' +
            '"hasSequence":' + (hasSeq ? 'true' : 'false') + ',' +
            '"sequenceName":"' + _qeEscapeJson(seqName) + '"' +
            '}';
    } catch (e) {
        return '{"hasProject":false,"hasSequence":false,"error":"' + _qeEscapeJson(e.toString()) + '"}';
    }
}

function QE_browseEpr() {
    try {
        var f = File.openDialog("Pilih File Preset Export (.epr)", "Preset AME:*.epr", false);
        if (f) {
            return f.fsName;
        }
        return "";
    } catch (e) {
        return "";
    }
}

function QE_browseFolder() {
    try {
        var fld = Folder.selectDialog("Pilih Folder Output");
        if (fld) {
            return fld.fsName;
        }
        return "";
    } catch (e) {
        return "";
    }
}

function _qeEnsureFolder(folderPath) {
    var fld = new Folder(folderPath);
    if (!fld.exists) {
        fld.create();
    }
    return fld.exists;
}

function _qeUniquePath(fullPath) {
    var f = new File(fullPath);
    if (!f.exists) return fullPath;

    var dotIdx = fullPath.lastIndexOf(".");
    var base = dotIdx > 0 ? fullPath.substring(0, dotIdx) : fullPath;
    var ext = dotIdx > 0 ? fullPath.substring(dotIdx) : "";

    for (var i = 1; i <= 999; i++) {
        var num = i < 10 ? "0" + i : "" + i;
        var candidate = base + "_v" + num + ext;
        if (!(new File(candidate)).exists) {
            return candidate;
        }
    }
    return fullPath;
}

function QE_exportSequence(paramsJson) {
    try {
        var params = eval("(" + paramsJson + ")");
        var proj = app.project;
        if (!proj || !proj.activeSequence) {
            return '{"ok":false,"error":"Tidak ada sequence aktif yang terbuka."}';
        }
        var seq = proj.activeSequence;

        var eprFile = new File(params.eprPath);
        if (!eprFile.exists) {
            return '{"ok":false,"error":"File preset .epr tidak ditemukan: ' + _qeEscapeJson(params.eprPath) + '"}';
        }

        var outFile = new File(params.outputPath);
        if (outFile.parent && !outFile.parent.exists) {
            _qeEnsureFolder(outFile.parent.fsName);
        }

        var finalPath = params.outputPath;
        if (!params.overwrite) {
            finalPath = _qeUniquePath(finalPath);
        }

        var workArea = typeof params.workArea === "number" ? params.workArea : 0;
        // Premiere workAreaType: 0 = entire, 1 = in/out, 2 = work area
        if (params.mode === "ame") {
            app.encoder.launchEncoder();
            var jobId = app.encoder.encodeSequence(
                seq,
                finalPath,
                eprFile.fsName,
                workArea,
                0 // removeUponCompletion: 0 = tetap simpan di antrean AME
            );
            if (jobId) {
                return '{"ok":true,"mode":"ame","outputPath":"' + _qeEscapeJson(finalPath) + '"}';
            } else {
                return '{"ok":false,"error":"Gagal mengirim ke antrean Adobe Media Encoder."}';
            }
        } else {
            var res = seq.exportAsMediaDirect(
                finalPath,
                eprFile.fsName,
                workArea
            );
            if (res === 0 || res === true || res === undefined) {
                return '{"ok":true,"mode":"premiere","outputPath":"' + _qeEscapeJson(finalPath) + '"}';
            } else {
                return '{"ok":false,"error":"Export Premiere mengembalikan kode: ' + _qeEscapeJson(res) + '"}';
            }
        }
    } catch (e) {
        return '{"ok":false,"error":"' + _qeEscapeJson(e.toString()) + '"}';
    }
}
