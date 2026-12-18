function doGet(e) {
  var serial = (e.parameter.serial || "").trim();
  var user = (e.parameter.user || "").trim();
  var device = (e.parameter.device || "").trim();
  var info = (e.parameter.info || "").trim();
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var data = sheet.getDataRange().getValues();

  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === serial) {
      var status = String(data[i][1]).trim().toLowerCase();
      var rawDevices = String(data[i][2] || "").trim();
      var rawUsers = String(data[i][3] || "").trim();
      var maxPc = parseInt(data[i][4], 10) || 1;

      var devices = rawDevices ? rawDevices.split(",").map(function(s) { return s.trim(); }).filter(Boolean) : [];
      var users = rawUsers ? rawUsers.split(",").map(function(s) { return s.trim(); }).filter(Boolean) : [];

      if (e.parameter.action === "deactivate") {
        var filteredDev = devices.filter(function(d) { return d !== device; });
        var filteredUsr = users.filter(function(u) { return u.indexOf("(" + device + ")") === -1; });
        sheet.getRange(i + 1, 3).setValue(filteredDev.join(", "));
        sheet.getRange(i + 1, 4).setValue(filteredUsr.join(", "));
        return jsonOut({ ok: true });
      }

      if (status !== "active") {
        return jsonOut({ ok: false, msg: "Serial sudah nonaktif." });
      }

      if (devices.indexOf(device) !== -1) {
        return jsonOut({ ok: true, used: devices.length, max: maxPc });
      }

      if (devices.length < maxPc) {
        devices.push(device);
        if (user) users.push(user + " (" + device + ")");
        sheet.getRange(i + 1, 3).setValue(devices.join(", "));
        sheet.getRange(i + 1, 4).setValue(users.join(", "));
        if (info) sheet.getRange(i + 1, 6).setValue(info);
        return jsonOut({ ok: true, used: devices.length, max: maxPc });
      }

      return jsonOut({ ok: false, msg: "Batas maksimal " + maxPc + " PC sudah tercapai." });
    }
  }
  return jsonOut({ ok: false, msg: "Serial tidak valid." });
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
