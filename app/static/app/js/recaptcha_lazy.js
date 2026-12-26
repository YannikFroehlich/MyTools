(function () {
    var script = document.currentScript, form = script.closest("form"), details = form.closest("details"), loaded = false;
    function load() {
        if (loaded) return;
        loaded = true;
        var s = document.createElement("script");
        s.src = script.dataset.src;
        s.async = true;
        document.head.appendChild(s);
    }
    form.addEventListener("focusin", load);
    if (details) {
        details.addEventListener("toggle", function () { if (details.open) load(); });
        if (details.open) load();
    }
})();
