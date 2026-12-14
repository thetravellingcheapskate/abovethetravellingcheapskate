// The Travelling Cheapskate: shared page scripts (mobile menu, footer year, raffle ribbon, private message form).
(function () {
  "use strict";

  // Mobile menu
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // Footer year
  document.querySelectorAll("[data-year]").forEach(function (node) {
    node.textContent = String(new Date().getFullYear());
  });

  // Home page: point to a $ZOMB raffle that's open right now, if there is one (data from zomb/raffles.json).
  var ribbon = document.querySelector("[data-raffle-ribbon]");
  if (ribbon && window.fetch) {
    fetch("zomb/raffles.json", { cache: "no-cache" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) {
        if (!data || !Array.isArray(data.raffles)) return;
        var now = Date.now();
        var open = data.raffles
          .filter(function (r) { return r.rulesReviewed && !r.entries && Date.parse(r.opens) <= now && now < Date.parse(r.closes); })
          .sort(function (a, b) { return Date.parse(a.closes) - Date.parse(b.closes); })[0];
        if (!open) return;
        var zone = (data.sponsor && data.sponsor.timeZone) || "America/Chicago";
        var day = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", month: "short", day: "numeric" }).format(new Date(open.closes));
        var tag = document.createElement("span");
        var plant = Boolean(open.plant && open.plant.choices && open.plant.choices.length);
        tag.textContent = plant ? "Free plant giveaway" : "Free $ZOMB raffle";
        ribbon.textContent = "";
        ribbon.appendChild(tag);
        ribbon.appendChild(document.createTextNode(open.title + " · enter by " + day + "\u00a0→"));
        ribbon.href = (plant ? "plant-giveaway.html" : "zomb.html") + "#raffle-" + open.id;
        ribbon.hidden = false;
      })
      .catch(function () { /* no raffles file yet */ });
  }

  // Private message form (contact.html).
  // Messages go to a private Formspree inbox once the form's action has your form ID in it
  // (https://formspree.io/f/YOUR_FORM_ID -> https://formspree.io/f/abcdwxyz). See SETUP-MESSAGES.md.
  var form = document.getElementById("message-form");
  if (!form) return;

  var statusBox = document.getElementById("message-status");
  var button = form.querySelector('button[type="submit"]');
  var endpoint = form.getAttribute("action") || "";
  var inboxConnected = endpoint.indexOf("YOUR_FORM_ID") === -1;

  function show(message, isError) {
    statusBox.hidden = false;
    statusBox.textContent = message;
    statusBox.classList.toggle("is-error", Boolean(isError));
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    var data = new FormData(form);
    if (data.get("_gotcha")) return; // filled in by a spam bot

    if (!inboxConnected) {
      // Inbox not connected yet: open the visitor's email app with the message ready to send.
      var to = form.getAttribute("data-fallback-email");
      var subject = data.get("subject") || "Message from the website";
      var body = (data.get("message") || "") + "\n\n- " + (data.get("name") || "") + " (" + (data.get("email") || "") + ")";
      window.location.href = "mailto:" + to + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      show("Your email app should open with your message ready to send.");
      return;
    }

    button.disabled = true;
    show("Sending your message…");
    fetch(endpoint, { method: "POST", body: data, headers: { Accept: "application/json" } })
      .then(function (response) {
        if (response.ok) {
          form.reset();
          show("Thanks! Your message was delivered privately. I'll get back to you soon.");
          return;
        }
        return response.json().then(function (json) {
          var detail = json && json.errors ? json.errors.map(function (e) { return e.message; }).join(", ") : "";
          throw new Error(detail || "Your message couldn't be sent.");
        });
      })
      .catch(function (error) {
        show((error && error.message) || "Your message couldn't be sent. Please try again, or email us instead.", true);
      })
      .finally(function () {
        button.disabled = false;
      });
  });
})();
