(function () {
  "use strict";

  var S = window.SkillSwapStorage;
  var DB = window.SkillSwapDB;
  var Nav = window.SkillSwapNav;

  var isActionInFlight = false;

  var dom = {
    activeBookingsQuota: document.getElementById("active-bookings-quota"),
    mySessionsList: document.getElementById("my-sessions-list")
  };

  function renderSessions(state) {
    var appState = state || Nav.getState();
    var activeCount = S.getActiveBookingsForLearner(appState, appState.activeMemberId).length;
    dom.activeBookingsQuota.textContent = "Active Bookings: " + activeCount + " / " + S.MAX_ACTIVE_BOOKINGS;

    var myBookings = appState.bookings
      .filter(function (b) { return b.learnerId === appState.activeMemberId; })
      .slice()
      .sort(function (a, b) {
        var order = { Booked: 0, Completed: 1, Cancelled: 2 };
        var diff = (order[a.status] || 9) - (order[b.status] || 9);
        if (diff !== 0) return diff;
        return a.startTimeMs - b.startTimeMs;
      });

    if (myBookings.length === 0) {
      dom.mySessionsList.innerHTML =
        '<div class="empty-state">' +
        "<strong>No booked sessions yet</strong>" +
        '<p>Visit <a href="index.html">Marketplace</a> to book a peer skill session using your time credits.</p>' +
        "</div>";
      return;
    }

    dom.mySessionsList.innerHTML = myBookings
      .map(function (b) {
        var learner = S.findMember(appState, b.learnerId);
        var mentor = S.findMember(appState, b.mentorId);
        var offer = S.findOffer(appState, b.offerId);
        var category = offer ? offer.category : "Skill";
        var difficulty = offer ? offer.difficulty : "General";
        var endMs = b.startTimeMs + b.duration * S.MINUTE_MS;

        var actionHtml = "";
        if (b.status === "Booked") {
          actionHtml =
            '<button type="button" class="btn btn-danger btn-sm cancel-session-btn" data-booking-id="' +
            S.escapeHtml(b.id) +
            '">Cancel Session</button>';
        } else if (b.status === "Completed") {
          if (b.rating === null) {
            actionHtml =
              '<form class="rating-form" data-booking-id="' + S.escapeHtml(b.id) + '">' +
              '  <label for="rating-' + S.escapeHtml(b.id) + '" class="sr-only">Rate session</label>' +
              '  <select id="rating-' + S.escapeHtml(b.id) + '" class="select-input rating-select">' +
              '    <option value="5">5 - Excellent</option>' +
              '    <option value="4">4 - Good</option>' +
              '    <option value="3">3 - Okay</option>' +
              '    <option value="2">2 - Fair</option>' +
              '    <option value="1">1 - Poor</option>' +
              "  </select>" +
              '  <button type="submit" class="btn btn-primary btn-sm">Submit Rating</button>' +
              "</form>";
          } else {
            actionHtml = '<span class="badge badge-success">Rated: ★ ' + b.rating + "/5</span>";
          }
        } else {
          actionHtml = '<span class="helper-muted">No actions</span>';
        }

        return (
          '<article class="card session-row-card session-card" data-booking-id="' + S.escapeHtml(b.id) + '">' +
          '  <div class="session-card-left">' +
          '    <h3 class="session-title">' + S.escapeHtml(b.skillTitle) + "</h3>" +
          '    <p class="offer-mentor">Mentor: <strong>' + S.escapeHtml(mentor ? mentor.name : "") + "</strong> · Learner: " + S.escapeHtml(learner ? learner.name : "") + "</p>" +
          '    <div class="badge-group">' +
          '      <span class="badge">' + S.escapeHtml(category) + "</span>" +
          '      <span class="badge">' + S.escapeHtml(difficulty) + "</span>" +
          '      <span class="booking-id-tag">' + S.escapeHtml(b.id) + "</span>" +
          "    </div>" +
          "  </div>" +
          '  <div class="session-card-middle">' +
          '    <div class="meta-pair"><span>Date &amp; Time</span><strong>' + S.escapeHtml(S.formatDateTime(b.startTimeMs)) + " – " + S.escapeHtml(S.formatTimeOnly(endMs)) + "</strong></div>" +
          '    <div class="meta-pair"><span>Duration</span><strong>' + b.duration + " min</strong></div>" +
          '    <div class="meta-pair"><span>Cost</span><strong>' + b.creditCost + " credit(s)</strong></div>" +
          '    <div class="meta-pair"><span>Status</span><span class="badge ' + S.statusBadgeClass(b.status) + '">' + S.escapeHtml(b.status) + "</span></div>" +
          "  </div>" +
          '  <div class="session-card-right">' + actionHtml + "</div>" +
          "</article>"
        );
      })
      .join("");
  }

  Nav.init({
    activePage: "sessions",
    onRender: function (state) {
      renderSessions(state);
    }
  });

  renderSessions(Nav.getState());

  dom.mySessionsList.addEventListener("click", function (e) {
    var cancelBtn = e.target.closest(".cancel-session-btn");
    if (!cancelBtn || isActionInFlight) return;

    var appState = Nav.getState();
    var bookingId = cancelBtn.getAttribute("data-booking-id");
    var booking = S.findBooking(appState, bookingId);
    if (!booking) return;

    var previewRefund = S.calculateRefundAmount(booking, Date.now());
    var policyNote =
      previewRefund === booking.creditCost
        ? "At least 2 hours before start time: <strong>100% refund</strong>."
        : "Less than 2 hours before start time: <strong>50% refund (rounded down)</strong>.";

    Nav.openConfirmModal({
      title: "Cancel Session " + booking.id + "?",
      bodyHtml:
        "<p>Are you sure you want to cancel <strong>" + S.escapeHtml(booking.skillTitle) + "</strong>?</p>" +
        "<p>" + policyNote + "</p>" +
        "<p>Estimated refund: <strong>" + previewRefund + " credit(s)</strong></p>",
      confirmLabel: "Confirm Cancellation",
      cancelLabel: "Keep Booking",
      onConfirm: function () {
        if (isActionInFlight) return;
        isActionInFlight = true;
        var currentState = Nav.getState();
        DB.cancelSession(currentState, {
          actorId: currentState.activeMemberId,
          bookingId: bookingId
        })
          .then(function (res) {
            if (res && res.state) {
              Nav.setState(res.state);
            }
            Nav.showFeedback(res && res.ok ? res.message : (res && res.error) || "Cancellation failed.", !!(res && res.ok));
            Nav.renderHeader();
            renderSessions(Nav.getState());
          })
          .finally(function () {
            isActionInFlight = false;
          });
      }
    });
  });

  dom.mySessionsList.addEventListener("submit", function (e) {
    var form = e.target.closest(".rating-form");
    if (!form) return;
    e.preventDefault();
    if (isActionInFlight) return;

    var bookingId = form.getAttribute("data-booking-id");
    var select = form.querySelector("select");
    var submitBtn = form.querySelector('button[type="submit"]');
    isActionInFlight = true;
    if (submitBtn) submitBtn.disabled = true;

    var appState = Nav.getState();
    DB.submitRating(appState, {
      learnerId: appState.activeMemberId,
      bookingId: bookingId,
      rating: select ? select.value : 0
    })
      .then(function (res) {
        if (res && res.state) {
          Nav.setState(res.state);
        }
        Nav.showFeedback(res && res.ok ? res.message : (res && res.error) || "Rating failed.", !!(res && res.ok));
        Nav.renderHeader();
        renderSessions(Nav.getState());
      })
      .finally(function () {
        isActionInFlight = false;
        if (submitBtn) submitBtn.disabled = false;
      });
  });
})();
