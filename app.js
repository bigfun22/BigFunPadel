(() => {
  "use strict";

  const STORAGE_KEY = "padel-americano-tournament-v1";
  const ROUND_LIMIT = 8;
  const ROUND_DURATION_MS = 15 * 60 * 1000;
  const POINTS_PER_MATCH = 32;

  const elements = {
    notice: document.querySelector("#notice"),
    storageError: document.querySelector("#storage-error"),
    storageErrorMessage: document.querySelector("#storage-error-message"),
    resetStorage: document.querySelector("#reset-storage"),
    createSection: document.querySelector("#create-section"),
    createForm: document.querySelector("#create-form"),
    tournamentSection: document.querySelector("#tournament-section"),
    tournamentTitle: document.querySelector("#tournament-title"),
    tournamentSubtitle: document.querySelector("#tournament-subtitle"),
    standingsBody: document.querySelector("#standings-body"),
    roundProgress: document.querySelector("#round-progress"),
    roundHelp: document.querySelector("#round-help"),
    createRound: document.querySelector("#create-round"),
    availabilitySummary: document.querySelector("#availability-summary"),
    roundList: document.querySelector("#round-list"),
    roundsEmpty: document.querySelector("#rounds-empty"),
    roundMatrix: document.querySelector("#round-matrix"),
    copyResults: document.querySelector("#copy-results"),
    resultsSheet: document.querySelector("#results-sheet"),
  };

  let state;
  let loadError = null;
  let noticeTimeout;

  function emptyState() {
    return { version: 1, started: false, finished: false, tournamentName: "", players: [], rounds: [] };
  }

  function validState(value) {
    return value &&
      value.version === 1 &&
      typeof value.started === "boolean" &&
      (value.finished === undefined || typeof value.finished === "boolean") &&
      typeof value.tournamentName === "string" &&
      Array.isArray(value.players) &&
      Array.isArray(value.rounds);
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return emptyState();
      const parsed = JSON.parse(saved);
      if (!validState(parsed)) throw new Error("De opgeslagen gegevens hebben een onbekende indeling.");
      return parsed;
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof TypeError || error instanceof Error) {
        loadError = error.message || "De browser kon de opgeslagen gegevens niet lezen.";
      } else {
        loadError = "De browser kon de opgeslagen gegevens niet lezen.";
      }
      return null;
    }
  }

  function saveState() {
    if (!state || loadError) return false;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      showNotice(`Opslaan is mislukt: ${error.message || "browseropslag is niet beschikbaar."}`, true);
      return false;
    }
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function newPlayer(name) {
    return { id: makeId(), name, active: true, skipNextRound: false };
  }

  function showNotice(message, isError = false) {
    window.clearTimeout(noticeTimeout);
    elements.notice.textContent = message;
    elements.notice.classList.toggle("notice-error", isError);
    elements.notice.hidden = false;
    noticeTimeout = window.setTimeout(() => { elements.notice.hidden = true; }, 5000);
  }

  function uniqueNames(rawNames) {
    const names = rawNames.split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
    const seen = new Set();
    const unique = [];
    for (const name of names) {
      const normalized = name.toLocaleLowerCase("nl");
      if (!seen.has(normalized)) {
        seen.add(normalized);
        unique.push(name);
      }
    }
    return unique;
  }

  function findPlayer(playerId) {
    return state.players.find((player) => player.id === playerId);
  }

  function matchIsScored(match) {
    return Array.isArray(match.score) && match.score.length === 2;
  }

  function roundIsComplete(round) {
    return round.matches.length > 0 && round.matches.every(matchIsScored);
  }

  function roundCanBeCancelled(round) {
    return round.number === state.rounds.length &&
      !tournamentIsFinished() &&
      !roundIsComplete(round) &&
      round.timerStarted !== true &&
      !round.timerEndsAt &&
      round.remainingMs === ROUND_DURATION_MS &&
      round.matches.every((match) => !matchIsScored(match));
  }

  function tournamentIsFinished() {
    const lastRound = state.rounds[state.rounds.length - 1];
    return state.finished === true ||
      (state.rounds.length >= ROUND_LIMIT && lastRound && roundIsComplete(lastRound));
  }

  function normalizeScore(scoreA, scoreB) {
    const total = scoreA + scoreB;
    if (total <= 0) return null;
    const normalizedA = Math.round((scoreA / total) * POINTS_PER_MATCH);
    return [normalizedA, POINTS_PER_MATCH - normalizedA];
  }

  function playerStats() {
    const stats = new Map(state.players.map((player) => [
      player.id,
      { player, wins: 0, points: 0, played: 0 },
    ]));
    for (const round of state.rounds) {
      for (const match of round.matches) {
        if (!matchIsScored(match)) continue;
        const [scoreA, scoreB] = match.score;
        const normalized = normalizeScore(scoreA, scoreB);
        if (!normalized) continue;
        for (const id of match.teams[0]) {
          const stat = stats.get(id);
          if (!stat) continue;
          stat.points += normalized[0];
          stat.played += 1;
          if (scoreA > scoreB) stat.wins += 1;
        }
        for (const id of match.teams[1]) {
          const stat = stats.get(id);
          if (!stat) continue;
          stat.points += normalized[1];
          stat.played += 1;
          if (scoreB > scoreA) stat.wins += 1;
        }
      }
    }
    return [...stats.values()].sort((a, b) =>
      b.wins - a.wins || b.points - a.points || a.player.name.localeCompare(b.player.name, "nl"),
    );
  }

  function pairKey(playerA, playerB) {
    return [playerA, playerB].sort().join("|");
  }

  function matchKey(teams) {
    return teams.map((team) => {
      const playerA = typeof team[0] === "string" ? team[0] : team[0].id;
      const playerB = typeof team[1] === "string" ? team[1] : team[1].id;
      return pairKey(playerA, playerB);
    }).sort().join("::");
  }

  function countKey(map, key) {
    return map.get(key) || 0;
  }

  function maxCourts() {
    return Number.isSafeInteger(state.maxCourts) && state.maxCourts > 0 ? state.maxCourts : 4;
  }

  function historyCounts() {
    const partners = new Map();
    const opponents = new Map();
    const matchups = new Set();
    const recentPartners = new Set();
    for (const round of state.rounds) {
      for (const match of round.matches) {
        const [teamA, teamB] = match.teams;
        matchups.add(matchKey(match.teams));
        const aKey = pairKey(teamA[0], teamA[1]);
        const bKey = pairKey(teamB[0], teamB[1]);
        partners.set(aKey, countKey(partners, aKey) + 1);
        partners.set(bKey, countKey(partners, bKey) + 1);
        for (const playerA of teamA) {
          for (const playerB of teamB) {
            const key = pairKey(playerA, playerB);
            opponents.set(key, countKey(opponents, key) + 1);
          }
        }
      }
    }
    const previousRound = state.rounds[state.rounds.length - 1];
    if (previousRound) {
      for (const match of previousRound.matches) {
        for (const team of match.teams) {
          recentPartners.add(pairKey(team[0], team[1]));
        }
      }
    }
    return { partners, opponents, matchups, recentPartners };
  }

  function shuffle(items) {
    const result = items.slice();
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
    }
    return result;
  }

  function arrangeFour(players, history) {
    const [a, b, c, d] = players;
    const arrangements = [
      [[a, b], [c, d]],
      [[a, c], [b, d]],
      [[a, d], [b, c]],
    ];
    const partnerSafeArrangements = arrangements.filter((teams) =>
      teams.every(([playerA, playerB]) => !history.recentPartners.has(pairKey(playerA.id, playerB.id))),
    );
    const preferredArrangements = partnerSafeArrangements.length ? partnerSafeArrangements : arrangements;
    const newPartnerArrangements = preferredArrangements.filter((teams) =>
      teams.every(([playerA, playerB]) => !history.partners.has(pairKey(playerA.id, playerB.id))),
    );
    const partnerPreferredArrangements = newPartnerArrangements.length ? newPartnerArrangements : preferredArrangements;
    const unusedArrangements = partnerPreferredArrangements.filter((teams) => !history.matchups.has(matchKey(teams)));
    const availableArrangements = shuffle(unusedArrangements.length ? unusedArrangements : partnerPreferredArrangements);
    let best = availableArrangements[0];
    let bestPartnerCost = Infinity;
    let bestOpponentCost = Infinity;
    for (const teams of availableArrangements) {
      const partnerCost =
        countKey(history.partners, pairKey(teams[0][0].id, teams[0][1].id)) +
        countKey(history.partners, pairKey(teams[1][0].id, teams[1][1].id));
      let opponentCost = 0;
      for (const playerA of teams[0]) {
        for (const playerB of teams[1]) {
          opponentCost += countKey(history.opponents, pairKey(playerA.id, playerB.id));
        }
      }
      if (partnerCost < bestPartnerCost || (partnerCost === bestPartnerCost && opponentCost < bestOpponentCost)) {
        bestPartnerCost = partnerCost;
        bestOpponentCost = opponentCost;
        best = teams;
      }
    }
    return best;
  }

  function makeSchedule(players) {
    const history = historyCounts();
    let bestMatches = null;
    let bestPartnerCost = Infinity;
    let bestOpponentCost = Infinity;
    for (let attempt = 0; attempt < 240; attempt += 1) {
      const shuffled = shuffle(players);
      const matches = [];
      let partnerCost = 0;
      let opponentCost = 0;
      for (let index = 0; index < shuffled.length; index += 4) {
        const [teamA, teamB] = arrangeFour(shuffled.slice(index, index + 4), history);
        partnerCost +=
          countKey(history.partners, pairKey(teamA[0].id, teamA[1].id)) +
          countKey(history.partners, pairKey(teamB[0].id, teamB[1].id));
        for (const playerA of teamA) {
          for (const playerB of teamB) opponentCost += countKey(history.opponents, pairKey(playerA.id, playerB.id));
        }
        matches.push({
          court: matches.length + 1,
          teams: [teamA.map((player) => player.id), teamB.map((player) => player.id)],
          score: null,
        });
      }
      if (partnerCost < bestPartnerCost || (partnerCost === bestPartnerCost && opponentCost < bestOpponentCost)) {
        bestPartnerCost = partnerCost;
        bestOpponentCost = opponentCost;
        bestMatches = matches;
      }
    }
    return bestMatches || [];
  }

  function chooseParticipants() {
    const byeCounts = new Map(state.players.map((player) => [
      player.id,
      Number.isSafeInteger(player.initialRestCount) ? Math.max(0, player.initialRestCount) : 0,
    ]));
    for (const round of state.rounds) {
      for (const playerId of round.sittingOut || []) {
        byeCounts.set(playerId, countKey(byeCounts, playerId) + 1);
      }
    }
    const previousRoundByes = new Set(
      state.rounds.length ? state.rounds[state.rounds.length - 1].sittingOut || [] : [],
    );
    const skipped = state.players.filter((player) => player.active && player.skipNextRound);
    const eligible = state.players.filter((player) => player.active && !player.skipNextRound);
    const tieBreak = new Map(eligible.map((player) => [player.id, Math.random()]));
    const playersInRound = Math.min(maxCourts() * 4, Math.floor(eligible.length / 4) * 4);
    eligible.sort((a, b) => {
      const previousByeDifference = Number(previousRoundByes.has(a.id)) - Number(previousRoundByes.has(b.id));
      return previousByeDifference ||
        countKey(byeCounts, a.id) - countKey(byeCounts, b.id) ||
        tieBreak.get(a.id) - tieBreak.get(b.id);
    });
    const sittingOutEligible = eligible.slice(0, eligible.length - playersInRound);
    return {
      selected: eligible.slice(sittingOutEligible.length),
      sittingOut: [...sittingOutEligible, ...skipped],
    };
  }

  function renderStandings() {
    const stats = playerStats();
    if (stats.length === 0) {
      elements.standingsBody.innerHTML = `<tr><td class="standings-empty" colspan="5">Voeg deelnemers toe om de ranglijst te zien.</td></tr>`;
      return;
    }
    elements.standingsBody.innerHTML = stats.map((stat, index) => `
      <tr>
        <td>${index + 1}</td>
        <td title="${escapeHtml(stat.player.name)}">${escapeHtml(stat.player.name)}</td>
        <td>${stat.wins}</td>
        <td>${stat.played}</td>
        <td>${stat.points}</td>
      </tr>
    `).join("");
  }

  function tsvCell(value) {
    const text = String(value === null || value === undefined ? "" : value)
      .replace(/[\t\r\n]+/g, " ")
      .trim();
    return /^[=+\-@]/.test(text) ? `'${text}` : text;
  }

  function resultsAsTsv() {
    const rows = [
      ["Toernooi", state.tournamentName],
      [],
      ["Ranglijst"],
      ["Positie", "Deelnemer", "Gespeelde wedstrijden", "Gewonnen wedstrijden", "Genormaliseerde punten"],
      ...playerStats().map((stat, index) => [index + 1, stat.player.name, stat.played, stat.wins, stat.points]),
      [],
      ["Uitslagen per ronde"],
      ["Ronde", "Baan", "Team 1", "Score team 1", "Team 2", "Score team 2", "Genormaliseerde uitslag"],
    ];

    for (const round of state.rounds) {
      for (const match of round.matches) {
        const teamNames = match.teams.map((team) =>
          team.map((playerId) => {
            const player = findPlayer(playerId);
            return player ? player.name : "Onbekend";
          }).join(" & "),
        );
        const normalized = matchIsScored(match)
          ? normalizeScore(match.score[0], match.score[1])
          : null;
        rows.push([
          round.number,
          match.court,
          teamNames[0],
          matchIsScored(match) ? match.score[0] : "",
          teamNames[1],
          matchIsScored(match) ? match.score[1] : "",
          normalized ? `${normalized[0]}–${normalized[1]}` : matchIsScored(match) ? "" : "Niet gespeeld",
        ]);
      }
    }

    return rows.map((row) => row.map(tsvCell).join("\t")).join("\n");
  }

  async function copyResults() {
    if (!tournamentIsFinished()) return;
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
      return showNotice("Kopiëren is niet beschikbaar in deze browser. Open de app via de HTTPS-link en probeer het opnieuw.", true);
    }
    try {
      await navigator.clipboard.writeText(resultsAsTsv());
      showNotice("Uitslagen gekopieerd. Open je Google Sheet, maak een nieuw tabblad en plak de uitslagen in cel A1.");
    } catch (error) {
      showNotice(`Kopiëren is mislukt: ${error.message || "geef de browser toestemming voor het klembord."}`, true);
    }
  }

  function teamOutcome(match, teamIndex) {
    if (!matchIsScored(match)) return { className: "", label: "" };
    const ownScore = match.score[teamIndex];
    const otherScore = match.score[1 - teamIndex];
    if (ownScore === otherScore) return { className: "team-tied", label: "Gelijk" };
    return ownScore > otherScore
      ? { className: "team-winner", label: "Winnaars" }
      : { className: "team-loser", label: "Verliezers" };
  }

  function renderTeamLine(match, teamIndex, courtColor) {
    const playerNames = match.teams[teamIndex].map(findPlayer).filter(Boolean).map((player) => escapeHtml(player.name));
    const result = teamOutcome(match, teamIndex);
    const score = matchIsScored(match) ? match.score[teamIndex] : null;
    return `
      <div class="team-line ${courtColor} ${result.className}">
        <span class="team-players">${playerNames.join(" &amp; ")}</span>
        ${score !== null ? `<strong class="team-score">${score}</strong>` : ""}
        ${result.label ? `<span class="team-outcome">${result.label}</span>` : ""}
      </div>
    `;
  }

  function renderMatch(match, round) {
    const scored = matchIsScored(match);
    const normalized = scored ? normalizeScore(match.score[0], match.score[1]) : null;
    const roundCanBeEdited = round.number === state.rounds.length && !tournamentIsFinished();
    const timerCanRun = roundCanBeEdited && !roundIsComplete(round);
    const courtColor = `court-color-${((match.court - 1) % 4) + 1}`;
    return `
      <article class="match-card">
        <div class="match-court">Baan ${match.court}</div>
        ${renderTeamLine(match, 0, courtColor)}
        ${renderTeamLine(match, 1, courtColor)}
        ${scored ? `
          <p class="normalized-score">Genormaliseerd <strong>${normalized[0]} – ${normalized[1]}</strong></p>
          ${timerCanRun ? `<form class="match-score-form" data-action="score-match" data-round="${round.number}" data-court="${match.court}">
            <label class="sr-only" for="score-a-${round.number}-${match.court}">Score eerste team</label>
            <input id="score-a-${round.number}-${match.court}" class="score-input" type="number" min="0" step="1" value="${match.score[0]}" required>
            <span class="score-separator">–</span>
            <label class="sr-only" for="score-b-${round.number}-${match.court}">Score tweede team</label>
            <input id="score-b-${round.number}-${match.court}" class="score-input" type="number" min="0" step="1" value="${match.score[1]}" required>
            <button class="button button-secondary" type="submit">Wijzig</button>
          </form>` : ""}
        ` : `
          ${roundCanBeEdited ? `
          <form class="match-score-form" data-action="score-match" data-round="${round.number}" data-court="${match.court}">
            <label class="sr-only" for="score-a-${round.number}-${match.court}">Score eerste team</label>
            <input id="score-a-${round.number}-${match.court}" class="score-input" type="number" min="0" step="1" placeholder="0" required>
            <span class="score-separator">–</span>
            <label class="sr-only" for="score-b-${round.number}-${match.court}">Score tweede team</label>
            <input id="score-b-${round.number}-${match.court}" class="score-input" type="number" min="0" step="1" placeholder="0" required>
            <button class="button button-primary" type="submit">Opslaan</button>
          </form>
          ` : `<p class="round-state">Niet gespeeld</p>`}
        `}
      </article>
    `;
  }

  function renderMatrixCell(playerId, round) {
    const match = round && round.matches.find((item) =>
      item.teams.some((team) => team.includes(playerId)),
    );
    if (!match) {
      const resting = round && (round.sittingOut || []).includes(playerId);
      return `<td class="matrix-score-cell"><span class="round-cell-empty" title="${resting ? "Rust deze ronde" : "Niet ingedeeld"}">${resting ? "R" : "–"}</span></td>`;
    }
    const teamIndex = match.teams.findIndex((team) => team.includes(playerId));
    const normalized = matchIsScored(match) ? normalizeScore(match.score[0], match.score[1]) : null;
    const points = normalized ? normalized[teamIndex] : null;
    const courtColor = `court-color-${((match.court - 1) % 4) + 1}`;
    const label = points === null
      ? `Ronde ${round.number}, baan ${match.court}, uitslag ontbreekt`
      : `Ronde ${round.number}, baan ${match.court}, ${points} punten`;
    return `<td class="matrix-score-cell"><span class="round-cell ${courtColor}" aria-label="${label}" title="${label}">${points === null ? `B${match.court}` : points}</span></td>`;
  }

  function renderRoundMatrix() {
    const stats = playerStats();
    const rounds = Array.from({ length: ROUND_LIMIT }, (_, index) => state.rounds[index] || null);
    return `
      <div class="round-matrix-wrap">
        <table class="round-matrix" aria-label="Toernooipunten per speler en speelronde">
          <thead>
            <tr>
              <th class="matrix-rank" scope="col">#</th>
              <th class="matrix-player" scope="col">Speler</th>
              ${rounds.map((_, index) => `<th class="matrix-round" scope="col" aria-label="Ronde ${index + 1}">R${index + 1}</th>`).join("")}
              <th class="matrix-total" scope="col" title="Genormaliseerde punten">Ptn</th>
              <th class="matrix-wins" scope="col" title="Gewonnen wedstrijden">W</th>
              <th class="matrix-played" scope="col" title="Gespeelde wedstrijden">G</th>
            </tr>
          </thead>
          <tbody>
            ${stats.map((stat, index) => `
              <tr>
                <td class="matrix-rank">${index + 1}</td>
                <th class="matrix-player" scope="row" title="${escapeHtml(stat.player.name)}"><span>${escapeHtml(stat.player.name)}</span></th>
                ${rounds.map((round) => round
                  ? renderMatrixCell(stat.player.id, round)
                  : `<td class="matrix-score-cell"><span class="round-cell-empty" title="Deze ronde volgt">·</span></td>`
                ).join("")}
                <td class="matrix-total">${stat.points}</td>
                <td class="matrix-wins">${stat.wins}</td>
                <td class="matrix-played">${stat.played}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function timerDisplay(round) {
    const remaining = round.timerEndsAt
      ? Math.max(0, round.timerEndsAt - Date.now())
      : Math.max(0, round.remainingMs);
    const seconds = Math.ceil(remaining / 1000);
    const minutesPart = Math.floor(seconds / 60).toString().padStart(2, "0");
    const secondsPart = (seconds % 60).toString().padStart(2, "0");
    return `${minutesPart}:${secondsPart}`;
  }

  function renderRound(round) {
    const completedMatches = round.matches.filter(matchIsScored).length;
    const complete = roundIsComplete(round);
    const isCurrent = round.number === state.rounds.length;
    const finished = tournamentIsFinished();
    const canCancel = roundCanBeCancelled(round);
    const timerControls = isCurrent && !complete && !finished ? `
      <div class="timer-box">
        <span class="timer-value" data-timer="${round.number}">${timerDisplay(round)}</span>
        <button class="button button-secondary" type="button" data-action="toggle-timer" data-round="${round.number}">
          ${round.timerEndsAt ? "Pauzeren" : "Start timer"}
        </button>
        <button class="button button-secondary" type="button" data-action="reset-timer" data-round="${round.number}">Reset</button>
        ${canCancel ? `<button class="button button-danger" type="button" data-action="cancel-round" data-round="${round.number}">Annuleer ronde</button>` : ""}
      </div>
    ` : `<span class="round-state">${finished && !complete ? "Toernooi beëindigd" : complete ? "Ronde afgerond" : `${completedMatches}/${round.matches.length} uitslagen`}</span>`;
    const byePlayers = (round.sittingOut || []).map(findPlayer).filter(Boolean);
    return `
      <section class="panel round-card">
        <div class="round-header">
          <div class="round-title">
            <span class="round-number">${String(round.number).padStart(2, "0")}</span>
            <div><h3>Ronde ${round.number}</h3><p>${round.matches.length} ${round.matches.length === 1 ? "wedstrijd" : "wedstrijden"} · 15 minuten</p></div>
          </div>
          ${timerControls}
        </div>
        <div class="match-list">${round.matches.map((match) => renderMatch(match, round)).join("")}</div>
        ${byePlayers.length ? `<p class="bye-note"><strong>Rust deze ronde:</strong> ${byePlayers.map((player) => escapeHtml(player.name)).join(", ")}</p>` : ""}
      </section>
    `;
  }

  function updateTimerDisplays() {
    if (!state || !state.rounds.length) return;
    for (const round of state.rounds) {
      if (!round.timerEndsAt) continue;
      const display = document.querySelector(`[data-timer="${round.number}"]`);
      const remaining = Math.max(0, round.timerEndsAt - Date.now());
      if (display) display.textContent = timerDisplay(round);
      if (remaining === 0) {
        round.remainingMs = 0;
        round.timerEndsAt = null;
        saveState();
        render();
        return;
      }
    }
  }

  function render() {
    if (loadError) {
      elements.storageError.hidden = false;
      elements.storageErrorMessage.textContent = `${loadError} De gegevens zijn niet overschreven. Wis ze alleen als je opnieuw wilt beginnen.`;
      elements.createSection.hidden = true;
      elements.tournamentSection.hidden = true;
      return;
    }
    elements.storageError.hidden = true;
    const finished = tournamentIsFinished();
    elements.createSection.hidden = state.started && !finished;
    elements.tournamentSection.hidden = !state.started;
    elements.copyResults.hidden = !finished;
    elements.resultsSheet.hidden = !finished;
    if (!state.started) return;

    elements.tournamentTitle.textContent = state.tournamentName;
    elements.tournamentSubtitle.textContent = finished
      ? `${state.rounds.length} van ${ROUND_LIMIT} rondes · toernooi beëindigd`
      : `Ronde ${state.rounds.length} van ${ROUND_LIMIT} · maximaal ${maxCourts()} banen`;
    renderStandings();
    const currentRound = state.rounds[state.rounds.length - 1];
    elements.roundList.innerHTML = currentRound ? renderRound(currentRound) : "";
    elements.roundsEmpty.hidden = Boolean(currentRound);
    elements.roundMatrix.innerHTML = renderRoundMatrix();
    elements.roundProgress.textContent = state.rounds.length
      ? `Ronde ${state.rounds.length} van ${ROUND_LIMIT}`
      : "Nog geen rondes";

    const previousComplete = state.rounds.length === 0 || roundIsComplete(state.rounds[state.rounds.length - 1]);
    const availableCount = state.players.filter((player) => player.active && !player.skipNextRound).length;
    const possiblePlayers = Math.min(maxCourts() * 4, Math.floor(availableCount / 4) * 4);
    const maxedOut = state.rounds.length >= ROUND_LIMIT;
    const canCreate = !finished && !maxedOut && previousComplete && possiblePlayers >= 4;
    elements.createRound.disabled = !canCreate;
    elements.availabilitySummary.textContent = `${availableCount} klaar om mee te doen`;
    if (finished) {
      elements.roundHelp.textContent = "Het toernooi is beëindigd. Je kunt bovenaan een nieuw toernooi aanmaken.";
      elements.createRound.textContent = "Toernooi beëindigd";
    } else if (maxedOut) {
      elements.roundHelp.textContent = "Alle 8 rondes zijn gespeeld. Er is geen finaleronde.";
      elements.createRound.textContent = "Toernooi afgerond";
    } else if (!previousComplete && state.rounds.length) {
      elements.roundHelp.textContent = "Vul eerst alle uitslagen in. Is de ronde nog niet gestart, dan kun je deze annuleren en opnieuw indelen.";
      elements.createRound.innerHTML = "Maak volgende ronde <span aria-hidden=\"true\">→</span>";
    } else if (possiblePlayers < 4) {
      elements.roundHelp.textContent = "Er zijn minimaal 4 actieve deelnemers nodig om een ronde te maken.";
      elements.createRound.innerHTML = "Maak volgende ronde <span aria-hidden=\"true\">→</span>";
    } else {
      const restCount = Math.max(0, availableCount - possiblePlayers);
      elements.roundHelp.textContent = `${possiblePlayers} deelnemers worden ingedeeld op maximaal ${maxCourts()} banen.${restCount ? ` ${restCount} deelnemer(s) rusten; rustbeurten worden eerlijk verdeeld, zonder opeenvolgende rustbeurten als dat te voorkomen is.` : ""}`;
      elements.createRound.innerHTML = "Maak volgende ronde <span aria-hidden=\"true\">→</span>";
    }
  }

  function handleCreate(event) {
    event.preventDefault();
    if (state.started && !tournamentIsFinished()) {
      return showNotice("Een nieuw toernooi kan pas worden aangemaakt nadat het huidige toernooi is beëindigd.", true);
    }
    if (state.started && !window.confirm("Een nieuw toernooi starten? Het huidige toernooi en de uitslagen worden vervangen.")) return;
    const form = new FormData(elements.createForm);
    const name = String(form.get("tournamentName") || "").trim();
    const names = uniqueNames(String(form.get("players") || ""));
    const courts = Number(form.get("maxCourts"));
    if (!name) return showNotice("Vul een toernooinaam in.", true);
    if (names.length < 4) return showNotice("Voeg minimaal 4 verschillende deelnemers toe om het toernooi te starten.", true);
    if (!Number.isSafeInteger(courts) || courts < 1) return showNotice("Vul een geldig positief aantal banen in.", true);
    state = {
      ...emptyState(),
      started: true,
      tournamentName: name,
      maxCourts: courts,
      players: names.map(newPlayer),
    };
    if (saveState()) {
      render();
      showNotice(`Toernooi "${name}" is aangemaakt.`);
    }
  }

  function handleNewRound() {
    if (tournamentIsFinished() || state.rounds.length >= ROUND_LIMIT) return;
    if (state.rounds.length && !roundIsComplete(state.rounds[state.rounds.length - 1])) {
      return showNotice("Vul eerst alle uitslagen van de huidige ronde in.", true);
    }
    const { selected, sittingOut } = chooseParticipants();
    if (selected.length < 4) return showNotice("Er zijn minimaal 4 actieve deelnemers nodig voor een ronde.", true);
    const round = {
      number: state.rounds.length + 1,
      matches: makeSchedule(selected),
      sittingOut: sittingOut.map((player) => player.id),
      remainingMs: ROUND_DURATION_MS,
      timerEndsAt: null,
      timerStarted: false,
    };
    state.rounds.push(round);
    for (const player of state.players) player.skipNextRound = false;
    saveState();
    render();
    showNotice(`Ronde ${round.number} is ingedeeld op ${round.matches.length} baan${round.matches.length === 1 ? "" : "en"}.`);
  }

  function handleCancelRound(roundNumber) {
    const round = state.rounds[state.rounds.length - 1];
    if (!round || round.number !== roundNumber || !roundCanBeCancelled(round)) {
      return showNotice("Deze ronde kan niet meer worden geannuleerd.", true);
    }
    if (!window.confirm(`Ronde ${round.number} annuleren? De indeling en timer worden verwijderd. Daarna kun je opnieuw indelen met de deelnemers die nu beschikbaar zijn.`)) return;
    state.rounds.pop();
    if (!saveState()) {
      state.rounds.push(round);
      return;
    }
    render();
    showNotice(`Ronde ${roundNumber} is geannuleerd. Je kunt nu opnieuw indelen.`);
  }

  function handleScore(form) {
    if (tournamentIsFinished()) return showNotice("Dit toernooi is beëindigd; uitslagen kunnen niet meer worden gewijzigd.", true);
    const roundNumber = Number(form.dataset.round);
    const court = Number(form.dataset.court);
    const round = state.rounds.find((item) => item.number === roundNumber);
    const match = round && round.matches.find((item) => item.court === court);
    if (!match) return showNotice("Deze wedstrijd is niet gevonden.", true);
    const fields = form.querySelectorAll('input[type="number"]');
    const scoreA = Number(fields[0].value);
    const scoreB = Number(fields[1].value);
    if (!Number.isSafeInteger(scoreA) || !Number.isSafeInteger(scoreB) || scoreA < 0 || scoreB < 0) {
      return showNotice("Vul twee geldige, niet-negatieve gehele scores in.", true);
    }
    if (!normalizeScore(scoreA, scoreB)) return showNotice("Een totaalscore van 0–0 kan niet worden opgeslagen.", true);
    match.score = [scoreA, scoreB];
    if (roundIsComplete(round) && round.timerEndsAt) {
      round.remainingMs = Math.max(0, round.timerEndsAt - Date.now());
      round.timerEndsAt = null;
    }
    if (round.number >= ROUND_LIMIT && roundIsComplete(round)) state.finished = true;
    saveState();
    render();
    showNotice("Uitslag opgeslagen en ranglijst bijgewerkt.");
  }

  function toggleTimer(roundNumber) {
    if (tournamentIsFinished()) return;
    const round = state.rounds.find((item) => item.number === roundNumber);
    if (!round || roundIsComplete(round)) return;
    if (round.timerEndsAt) {
      round.remainingMs = Math.max(0, round.timerEndsAt - Date.now());
      round.timerEndsAt = null;
    } else {
      if (round.remainingMs <= 0) round.remainingMs = ROUND_DURATION_MS;
      round.timerStarted = true;
      round.timerEndsAt = Date.now() + round.remainingMs;
    }
    saveState();
    render();
  }

  function resetTimer(roundNumber) {
    if (tournamentIsFinished()) return;
    const round = state.rounds.find((item) => item.number === roundNumber);
    if (!round || roundIsComplete(round)) return;
    round.timerEndsAt = null;
    round.remainingMs = ROUND_DURATION_MS;
    saveState();
    render();
    showNotice("De timer is teruggezet op 15 minuten.");
  }

  elements.createForm.addEventListener("submit", handleCreate);
  elements.createRound.addEventListener("click", handleNewRound);
  elements.copyResults.addEventListener("click", copyResults);
  elements.roundList.addEventListener("submit", (event) => {
    const form = event.target.closest('form[data-action="score-match"]');
    if (!form) return;
    event.preventDefault();
    handleScore(form);
  });
  elements.roundList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const roundNumber = Number(button.dataset.round);
    if (button.dataset.action === "toggle-timer") toggleTimer(roundNumber);
    if (button.dataset.action === "reset-timer") resetTimer(roundNumber);
    if (button.dataset.action === "cancel-round") handleCancelRound(roundNumber);
  });
  elements.resetStorage.addEventListener("click", () => {
    if (!window.confirm("Weet je zeker dat je de opgeslagen toernooi- en deelnemersgegevens wilt wissen?")) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      loadError = null;
      state = emptyState();
      render();
      showNotice("Lokale toernooigegevens gewist.");
    } catch (error) {
      elements.storageErrorMessage.textContent = `Wissen is mislukt: ${error.message || "browseropslag is niet beschikbaar."}`;
    }
  });

  state = loadState();
  render();
  window.setInterval(updateTimerDisplays, 1000);
})();
