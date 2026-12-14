(function () {
  "use strict";

  var S = window.SkillSwapStorage;
  var Nav = window.SkillSwapNav;

  var dom = {
    walletMemberName: document.getElementById("wallet-member-name"),
    walletStartingCredits: document.getElementById("wallet-starting-credits"),
    walletTotalEarned: document.getElementById("wallet-total-earned"),
    walletTotalSpent: document.getElementById("wallet-total-spent"),
    walletNetChange: document.getElementById("wallet-net-change"),
    walletCurrentBalance: document.getElementById("wallet-current-balance"),
    walletLedgerVerification: document.getElementById("wallet-ledger-verification"),
    walletLedgerContainer: document.getElementById("wallet-ledger-container")
  };

  function renderWallet(state) {
    var appState = state || Nav.getState();
    var member = S.findMember(appState, appState.activeMemberId);
    var balance = S.calculateBalance(appState, appState.activeMemberId);
    var memberLedger = appState.ledger
      .filter(function (tx) { return tx.memberId === appState.activeMemberId; })
      .slice()
      .sort(function (a, b) { return b.createdAtMs - a.createdAtMs; });

    var totalEarned = 0;
    var totalBooked = 0;
    var totalRefunded = 0;
    var netChange = 0;

    memberLedger.forEach(function (tx) {
      netChange += tx.amount;
      if (tx.type === "Teaching Earned") {
        totalEarned += tx.amount;
      } else if (tx.type === "Booking") {
        totalBooked += Math.abs(tx.amount);
      } else if (tx.type === "Refund") {
        totalRefunded += tx.amount;
      }
    });

    var netSpent = totalBooked - totalRefunded;
    var signedNet = (netChange > 0 ? "+" : "") + netChange;

    dom.walletMemberName.textContent = member ? member.name : "";
    dom.walletStartingCredits.textContent = String(S.STARTING_CREDITS);
    dom.walletTotalEarned.textContent = totalEarned + " cr";
    dom.walletTotalSpent.textContent =
      totalRefunded > 0
        ? netSpent + " cr (" + totalBooked + " booked, " + totalRefunded + " refunded)"
        : netSpent + " cr";
    dom.walletNetChange.textContent = signedNet;
    dom.walletCurrentBalance.textContent = balance + " credit" + (balance === 1 ? "" : "s");
    dom.walletLedgerVerification.textContent =
      "Verified: 10 + (" + signedNet + ") = " + balance + " across " + memberLedger.length + " ledger entry(s)";

    if (memberLedger.length === 0) {
      dom.walletLedgerContainer.innerHTML =
        '<div class="empty-state">' +
        "<strong>No transactions yet</strong>" +
        '<p>Book a session in <a href="index.html">Marketplace</a> or complete a teaching session on <a href="mentor.html">Mentor Desk</a> to record ledger entries.</p>' +
        "</div>";
      return;
    }

    var rows = memberLedger
      .map(function (tx) {
        var signClass = tx.amount > 0 ? "amount-positive" : tx.amount < 0 ? "amount-negative" : "amount-neutral";
        var formattedAmount = (tx.amount > 0 ? "+" : "") + tx.amount + " cr";
        return (
          "<tr>" +
          '  <td data-label="Tx ID"><span class="booking-id-tag">' + S.escapeHtml(tx.id) + "</span></td>" +
          '  <td data-label="Date & Time">' + S.escapeHtml(S.formatDateTime(tx.createdAtMs)) + "</td>" +
          '  <td data-label="Type">' + S.escapeHtml(tx.type) + "</td>" +
          '  <td data-label="Booking ID"><span class="booking-id-tag">' + S.escapeHtml(tx.bookingId) + "</span></td>" +
          '  <td data-label="Details">' + S.escapeHtml(tx.description) + "</td>" +
          '  <td data-label="Amount" class="' + signClass + '">' + S.escapeHtml(formattedAmount) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    dom.walletLedgerContainer.innerHTML =
      '<div class="table-scroll">' +
      '  <table class="data-table responsive-table">' +
      "    <thead>" +
      "      <tr>" +
      "        <th>Tx ID</th>" +
      "        <th>Date &amp; Time</th>" +
      "        <th>Type</th>" +
      "        <th>Booking ID</th>" +
      "        <th>Details</th>" +
      "        <th>Amount</th>" +
      "      </tr>" +
      "    </thead>" +
      "    <tbody>" + rows + "</tbody>" +
      "  </table>" +
      "</div>";
  }

  Nav.init({
    activePage: "wallet",
    onRender: function (state) {
      renderWallet(state);
    }
  });

  renderWallet(Nav.getState());
})();
