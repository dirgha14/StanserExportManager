// Lightweight CSInterface wrapper for Adobe CEP
function CSInterface() {}

CSInterface.prototype.evalScript = function(script, callback) {
    if (window.__adobe_cep__) {
        window.__adobe_cep__.evalScript(script, callback);
    } else if (callback) {
        callback("EvalScript error: __adobe_cep__ not found");
    }
};
