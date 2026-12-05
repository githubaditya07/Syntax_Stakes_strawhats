(function () {
  "use strict";

  // ==================== 1. STATE ====================

  const STORAGE_KEY = "fest_casino_night_v1";
  const STARTING_CHIPS = 1000;
  const MAX_ACTIVITY_ITEMS = 10;
  const MAX_CHAT_ITEMS = 24;

  const TABLES = [
    {
      id: "mini-blackjack",
      name: "Mini Blackjack",
      icon: "🃏",
      minBet: 100,
      maxSeats: 4,
      rules: [
        "Beat the dealer without going over 21 (Bust).",
        "Dealer hits to 17. Win pays 2x; push returns your bet."
      ]
    },
    {
      id: "high-low-dice",
      name: "High-Low Dice",
      icon: "🎲",
      minBet: 50,
      maxSeats: 5,
      rules: [
        "Pick Under 7 (2x), Over 7 (2x), or Lucky 7 (4x).",
        "Two dice are rolled; match the sum range to win."
      ]
    },
    {
      id: "coin-flip",
      name: "Coin Flip Royale",
      icon: "🪙",
      minBet: 25,
      maxSeats: 6,
      rules: [
        "Pick Heads or Tails before the coin is flipped.",
        "Correct calls pay 2x your wager immediately."
      ]
    }
  ];

  function createSamplePlayers() {
    return [
      {
        id: "player-aarav",
        name: "Aarav Mehta",
        rollId: "CS2301",
        chips: 1850,
        tableId: "high-low-dice"
      },
      {
        id: "player-priya",
        name: "Priya Sharma",
        rollId: "EC2314",
        chips: 2400,
        tableId: "mini-blackjack"
      },
      {
        id: "player-rohan",
        name: "Rohan Verma",
        rollId: "ME2309",
        chips: 1450,
        tableId: "mini-blackjack"
      },
      {
        id: "player-ananya",
        name: "Ananya Iyer",
        rollId: "CS2342",
        chips: 920,
        tableId: "mini-blackjack"
      },
      {
        id: "player-kabir",
        name: "Kabir Nair",
        rollId: "EE2318",
        chips: 1150,
        tableId: "high-low-dice"
      },
      {
        id: "player-sneha",
        name: "Sneha Patel",
        rollId: "CE2305",
        chips: 680,
        tableId: "coin-flip"
      }
    ];
  }

  function createInitialChat() {
    return [
      { id: "c1", author: "Priya Sharma", text: "Dealer is ruthless tonight, watch that 17!" },
      { id: "c2", author: "Rohan Verma", text: "Just doubled up on Blackjack. Let's roll!" },
      { id: "c3", author: "Kabir Nair", text: "Who's calling Lucky 7 on Dice?" }
    ];
  }

  function createDefaultState() {
    const players = createSamplePlayers();
    return {
      players: players,
      activePlayerId: players[0].id,
      recentActivity: [],
      blackjackRounds: {},
      lastResults: {},
      tableChat: createInitialChat()
    };
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return createDefaultState();
      }

      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.players) || parsed.players.length === 0) {
        return createDefaultState();
      }

      const validTableIds = new Set(TABLES.map(function (t) { return t.id; }));
      const sanitizedPlayers = parsed.players
        .filter(function (p) {
          return p && typeof p.id === "string" && typeof p.name === "string" && typeof p.rollId === "string";
        })
        .map(function (p) {
          return {
            id: p.id,
            name: p.name,
            rollId: p.rollId,
            chips: Number.isFinite(p.chips) && p.chips >= 0 ? Math.floor(p.chips) : STARTING_CHIPS,
            tableId: validTableIds.has(p.tableId) ? p.tableId : null
          };
        });

      if (sanitizedPlayers.length === 0) {
        return createDefaultState();
      }

      const hasActive = sanitizedPlayers.some(function (p) {
        return p.id === parsed.activePlayerId;
      });

      return {
        players: sanitizedPlayers,
        activePlayerId: hasActive ? parsed.activePlayerId : sanitizedPlayers[0].id,
        recentActivity: Array.isArray(parsed.recentActivity)
          ? parsed.recentActivity.slice(0, MAX_ACTIVITY_ITEMS)
          : [],
        blackjackRounds:
          parsed.blackjackRounds && typeof parsed.blackjackRounds === "object"
            ? parsed.blackjackRounds
            : {},
        lastResults:
          parsed.lastResults && typeof parsed.lastResults === "object"
            ? parsed.lastResults
            : {},
        tableChat:
          Array.isArray(parsed.tableChat) && parsed.tableChat.length > 0
            ? parsed.tableChat.slice(-MAX_CHAT_ITEMS)
            : createInitialChat()
      };
    } catch (_error) {
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_error) {
      // Ignore storage quota errors gracefully
    }
  }

  let state = loadState();

  const uiState = {
    view: "landing", // 'landing' | 'portal' | 'table' | 'learn' | 'leaderboard' | 'stats'
    orbitalTimers: []
  };

  const uiFeedback = {
    signup: null,
    table: null,
    betError: ""
  };

  // ==================== 2. PLAYERS ====================

  function getInitials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return "FC";
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getActivePlayer() {
    const found = state.players.find(function (player) {
      return player.id === state.activePlayerId;
    });
    if (found) {
      return found;
    }
    if (state.players.length > 0) {
      state.activePlayerId = state.players[0].id;
      return state.players[0];
    }
    return null;
  }

  function signUpPlayer(rawName, rawRollId, rawStack) {
    const name = rawName.trim();
    const rollId = rawRollId.trim();
    const chips = Number.isInteger(rawStack) ? rawStack : STARTING_CHIPS;

    if (!name || !rollId) {
      return {
        ok: false,
        message: "Please enter both Player Name and Roll / ID."
      };
    }

    const duplicate = state.players.some(function (player) {
      return player.rollId.toLowerCase() === rollId.toLowerCase();
    });
    if (duplicate) {
      return {
        ok: false,
        message: "That Roll/ID \"" + rollId + "\" is already seated at a table. Pick a fresh ID so we don't double-deal you!"
      };
    }

    const newPlayer = {
      id: "player-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      name: name,
      rollId: rollId,
      chips: chips,
      tableId: null
    };

    state.players.push(newPlayer);
    state.activePlayerId = newPlayer.id;
    saveState();

    return {
      ok: true,
      player: newPlayer,
      message: "Welcome, " + newPlayer.name + "! Credited " + formatChips(chips) + " chips."
    };
  }

  function switchActivePlayer(playerId) {
    const exists = state.players.some(function (player) {
      return player.id === playerId;
    });
    if (!exists) {
      return false;
    }

    state.activePlayerId = playerId;
    uiFeedback.betError = "";
    uiFeedback.table = null;
    saveState();
    return true;
  }

  function resetDemoData() {
    state = createDefaultState();
    uiFeedback.signup = {
      type: "success",
      message: "Demo data reset to 6 sample players."
    };
    uiFeedback.table = null;
    uiFeedback.betError = "";
    saveState();
  }

  // ==================== 3. TABLES ====================

  function getTableById(tableId) {
    return TABLES.find(function (table) {
      return table.id === tableId;
    }) || null;
  }

  function getTableOccupants(tableId) {
    return state.players.filter(function (player) {
      return player.tableId === tableId;
    });
  }

  function getTableStatus(occupiedCount, maxSeats) {
    if (occupiedCount >= maxSeats) {
      return "Full";
    }
    if (maxSeats - occupiedCount <= 1) {
      return "Almost Full";
    }
    return "Open";
  }

  function hasActiveBlackjackHand(playerId) {
    const round = state.blackjackRounds[playerId];
    return Boolean(round && round.status === "playing");
  }

  function leaveCurrentTable(player) {
    if (!player || !player.tableId) {
      return { ok: true };
    }

    if (player.tableId === "mini-blackjack" && hasActiveBlackjackHand(player.id)) {
      return {
        ok: false,
        message: "Finish your active Mini Blackjack hand before leaving the table."
      };
    }

    const oldTable = getTableById(player.tableId);
    player.tableId = null;
    uiFeedback.betError = "";
    saveState();

    return {
      ok: true,
      message: oldTable ? "Left " + oldTable.name + "." : "Returned to lobby."
    };
  }

  function joinTable(player, targetTableId) {
    if (!player) {
      return { ok: false, message: "No active player selected." };
    }

    const targetTable = getTableById(targetTableId);
    if (!targetTable) {
      return { ok: false, message: "Selected table does not exist." };
    }

    if (player.tableId === targetTableId) {
      return leaveCurrentTable(player);
    }

    if (player.tableId === "mini-blackjack" && hasActiveBlackjackHand(player.id)) {
      return {
        ok: false,
        message: "Finish your active Mini Blackjack hand before switching tables."
      };
    }

    const currentOccupants = getTableOccupants(targetTableId);
    if (currentOccupants.length >= targetTable.maxSeats) {
      return {
        ok: false,
        message: targetTable.name + " is Full (" + currentOccupants.length + "/" + targetTable.maxSeats + ")."
      };
    }

    player.tableId = targetTableId;
    uiFeedback.betError = "";
    saveState();

    return {
      ok: true,
      joined: true,
      table: targetTable,
      message: player.name + " joined " + targetTable.name + "."
    };
  }

  // ==================== 4. GAMES ====================

  function validateBet(rawValue, player, table) {
    const trimmed = String(rawValue === undefined || rawValue === null ? "" : rawValue).trim();
    if (!trimmed) {
      return { ok: false, message: "Enter a bet amount." };
    }

    const amount = Number(trimmed);
    if (!Number.isFinite(amount)) {
      return { ok: false, message: "Enter a valid number for your bet." };
    }

    if (amount <= 0) {
      return { ok: false, message: "Bet must be greater than 0 chips." };
    }

    if (!Number.isInteger(amount)) {
      return { ok: false, message: "Bet must be a whole number of chips." };
    }

    if (amount < table.minBet) {
      return {
        ok: false,
        message: "Minimum bet for " + table.name + " is " + formatChips(table.minBet) + " chips."
      };
    }

    if (amount > player.chips) {
      return {
        ok: false,
        message: "Insufficient chips. Available balance: " + formatChips(player.chips) + " chips."
      };
    }

    return { ok: true, amount: amount };
  }

  function formatTimestamp() {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return hh + ":" + mm;
  }

  function addChatMessage(author, text) {
    const cleanText = String(text || "").trim();
    if (!cleanText) {
      return;
    }
    state.tableChat.push({
      id: "chat-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5),
      author: author,
      text: cleanText
    });
    if (state.tableChat.length > MAX_CHAT_ITEMS) {
      state.tableChat = state.tableChat.slice(-MAX_CHAT_ITEMS);
    }
    saveState();
  }

  function maybeDropSimulatedReaction(player, table, net) {
    if (Math.random() > 0.45) {
      return;
    }
    const others = getTableOccupants(table.id).filter(function (p) {
      return p.id !== player.id;
    });
    const speaker = others.length > 0
      ? others[Math.floor(Math.random() * others.length)].name
      : "Pit Observer";

    const winLines = [
      "Clean hit! That stack is climbing.",
      "Nice payout at " + table.name + "!",
      "Save some chips for the rest of us!"
    ];
    const lossLines = [
      "Ouch, house got that round.",
      "Shake it off — next deal is yours.",
      "Dealer is ice cold tonight."
    ];
    const pool = net > 0 ? winLines : lossLines;
    addChatMessage(speaker, pool[Math.floor(Math.random() * pool.length)]);
  }

  function recordActivity(player, table, bet, payout, summary) {
    const net = payout - bet;
    const entry = {
      id: "act-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      playerName: player.name,
      rollId: player.rollId,
      tableName: table.name,
      icon: table.icon,
      bet: bet,
      payout: payout,
      net: net,
      summary: summary,
      time: formatTimestamp()
    };

    state.recentActivity.unshift(entry);
    if (state.recentActivity.length > MAX_ACTIVITY_ITEMS) {
      state.recentActivity = state.recentActivity.slice(0, MAX_ACTIVITY_ITEMS);
    }
    maybeDropSimulatedReaction(player, table, net);
  }

  function setLastResult(playerId, gameKey, resultObj) {
    if (!state.lastResults[playerId]) {
      state.lastResults[playerId] = {};
    }
    state.lastResults[playerId][gameKey] = resultObj;
  }

  function playHighLowDice(player, table, rawBet, choice) {
    const validation = validateBet(rawBet, player, table);
    if (!validation.ok) {
      return validation;
    }

    const bet = validation.amount;
    const die1 = Math.floor(Math.random() * 6) + 1;
    const die2 = Math.floor(Math.random() * 6) + 1;
    const sum = die1 + die2;

    let multiplier = 0;
    let choiceLabel = "Under 7";

    if (choice === "under") {
      choiceLabel = "Under 7 (2x)";
      if (sum < 7) {
        multiplier = 2;
      }
    } else if (choice === "over") {
      choiceLabel = "Over 7 (2x)";
      if (sum > 7) {
        multiplier = 2;
      }
    } else if (choice === "lucky7") {
      choiceLabel = "Lucky 7 (4x)";
      if (sum === 7) {
        multiplier = 4;
      }
    } else {
      return { ok: false, message: "Select Under 7, Over 7, or Lucky 7." };
    }

    const payout = bet * multiplier;
    player.chips = player.chips - bet + payout;

    const won = payout > 0;
    const net = payout - bet;
    const outcomeText = won
      ? "Won " + formatChips(payout) + " chips (+" + formatChips(net) + " net) on " + choiceLabel + "!"
      : "Lost " + formatChips(bet) + " chips on " + choiceLabel + ".";

    setLastResult(player.id, "dice", {
      die1: die1,
      die2: die2,
      sum: sum,
      won: won,
      outcomeText: outcomeText
    });

    recordActivity(
      player,
      table,
      bet,
      payout,
      "Rolled " + die1 + " + " + die2 + " (" + sum + ") on " + choiceLabel
    );
    saveState();

    return { ok: true };
  }

  function playCoinFlip(player, table, rawBet, choice) {
    const validation = validateBet(rawBet, player, table);
    if (!validation.ok) {
      return validation;
    }

    if (choice !== "Heads" && choice !== "Tails") {
      return { ok: false, message: "Select Heads or Tails." };
    }

    const bet = validation.amount;
    const flipResult = Math.random() < 0.5 ? "Heads" : "Tails";
    const won = flipResult === choice;
    const payout = won ? bet * 2 : 0;
    const net = payout - bet;

    player.chips = player.chips - bet + payout;

    const outcomeText = won
      ? "Coin landed " + flipResult + "! Won " + formatChips(payout) + " chips (+" + formatChips(net) + " net)."
      : "Coin landed " + flipResult + ". Lost " + formatChips(bet) + " chips.";

    setLastResult(player.id, "coin", {
      flipResult: flipResult,
      choice: choice,
      won: won,
      outcomeText: outcomeText
    });

    recordActivity(
      player,
      table,
      bet,
      payout,
      "Called " + choice + ", landed " + flipResult
    );
    saveState();

    return { ok: true };
  }

  function createShuffledDeck() {
    const suits = ["♠", "♥", "♦", "♣"];
    const ranks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
    const deck = [];

    for (let s = 0; s < suits.length; s += 1) {
      for (let r = 0; r < ranks.length; r += 1) {
        deck.push({ rank: ranks[r], suit: suits[s] });
      }
    }

    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = deck[i];
      deck[i] = deck[j];
      deck[j] = temp;
    }

    return deck;
  }

  function calculateBlackjackScore(hand) {
    let total = 0;
    let aces = 0;

    for (let i = 0; i < hand.length; i += 1) {
      const rank = hand[i].rank;
      if (rank === "A") {
        total += 11;
        aces += 1;
      } else if (rank === "K" || rank === "Q" || rank === "J") {
        total += 10;
      } else {
        total += Number(rank);
      }
    }

    while (total > 21 && aces > 0) {
      total -= 10;
      aces -= 1;
    }

    return total;
  }

  function finalizeBlackjackRound(player, table, round, resultType, payout, reasonText) {
    round.status = "finished";
    round.resultType = resultType;
    round.payout = payout;
    round.outcomeText = reasonText;

    player.chips += payout;

    const pScore = calculateBlackjackScore(round.playerHand);
    const dScore = calculateBlackjackScore(round.dealerHand);
    recordActivity(
      player,
      table,
      round.bet,
      payout,
      "Player " + pScore + " vs Dealer " + dScore + " — " + reasonText
    );
    saveState();
  }

  function resolveDealerTurn(player, table, round) {
    while (calculateBlackjackScore(round.dealerHand) < 17 && round.deck.length > 0) {
      round.dealerHand.push(round.deck.pop());
    }

    const playerScore = calculateBlackjackScore(round.playerHand);
    const dealerScore = calculateBlackjackScore(round.dealerHand);

    if (dealerScore > 21) {
      const payout = round.bet * 2;
      finalizeBlackjackRound(
        player,
        table,
        round,
        "win",
        payout,
        "Dealer busts with " + dealerScore + "! You win " + formatChips(payout) + " chips."
      );
      return;
    }

    if (playerScore > dealerScore) {
      const payout = round.bet * 2;
      finalizeBlackjackRound(
        player,
        table,
        round,
        "win",
        payout,
        "You win (" + playerScore + " vs " + dealerScore + ") for " + formatChips(payout) + " chips!"
      );
      return;
    }

    if (playerScore < dealerScore) {
      finalizeBlackjackRound(
        player,
        table,
        round,
        "loss",
        0,
        "Dealer wins (" + dealerScore + " vs " + playerScore + "). Lost " + formatChips(round.bet) + " chips."
      );
      return;
    }

    finalizeBlackjackRound(
      player,
      table,
      round,
      "push",
      round.bet,
      "Push at " + playerScore + "! Your " + formatChips(round.bet) + " chip bet was returned."
    );
  }

  function dealBlackjack(player, table, rawBet) {
    if (hasActiveBlackjackHand(player.id)) {
      return { ok: false, message: "Finish your current Blackjack hand first." };
    }

    const validation = validateBet(rawBet, player, table);
    if (!validation.ok) {
      return validation;
    }

    const bet = validation.amount;
    player.chips -= bet;

    const deck = createShuffledDeck();
    const playerHand = [deck.pop(), deck.pop()];
    const dealerHand = [deck.pop(), deck.pop()];

    const round = {
      bet: bet,
      deck: deck,
      playerHand: playerHand,
      dealerHand: dealerHand,
      status: "playing",
      resultType: "",
      payout: 0,
      outcomeText: ""
    };

    state.blackjackRounds[player.id] = round;

    const playerScore = calculateBlackjackScore(playerHand);
    const dealerScore = calculateBlackjackScore(dealerHand);

    if (playerScore === 21 && dealerScore === 21) {
      finalizeBlackjackRound(
        player,
        table,
        round,
        "push",
        bet,
        "Both hit 21! Push — " + formatChips(bet) + " chip bet returned."
      );
    } else if (playerScore === 21) {
      const payout = bet * 2;
      finalizeBlackjackRound(
        player,
        table,
        round,
        "win",
        payout,
        "21 on the deal! You win " + formatChips(payout) + " chips."
      );
    } else if (dealerScore === 21) {
      finalizeBlackjackRound(
        player,
        table,
        round,
        "loss",
        0,
        "Dealer hit 21 on the deal. Lost " + formatChips(bet) + " chips."
      );
    } else {
      saveState();
    }

    return { ok: true };
  }

  function hitBlackjack(player, table) {
    const round = state.blackjackRounds[player.id];
    if (!round || round.status !== "playing") {
      return { ok: false, message: "Deal a hand first." };
    }

    if (round.deck.length > 0) {
      round.playerHand.push(round.deck.pop());
    }

    const playerScore = calculateBlackjackScore(round.playerHand);
    if (playerScore > 21) {
      finalizeBlackjackRound(
        player,
        table,
        round,
        "loss",
        0,
        "Bust with " + playerScore + "! Lost " + formatChips(round.bet) + " chips."
      );
      return { ok: true };
    }

    if (playerScore === 21) {
      resolveDealerTurn(player, table, round);
      return { ok: true };
    }

    saveState();
    return { ok: true };
  }

  function standBlackjack(player, table) {
    const round = state.blackjackRounds[player.id];
    if (!round || round.status !== "playing") {
      return { ok: false, message: "Deal a hand first." };
    }

    resolveDealerTurn(player, table, round);
    return { ok: true };
  }

  // ==================== 5. LEADERBOARD ====================

  function getSortedLeaderboard() {
    return state.players.slice().sort(function (a, b) {
      if (b.chips !== a.chips) {
        return b.chips - a.chips;
      }
      return a.name.localeCompare(b.name);
    });
  }

  // ==================== 6. MASCOT (DROP 1 & DROP 2: JESTER VANCE) ====================

  const MASCOT = {
    COOLDOWN_MS: 2000,
    FADE_MS: 3000,
    IDLE_MS: 15000,
    MISSED_DURATION_MS: 5000,
    ANNOYED_CALM_MS: 6000,

    mood: "HAPPY",
    wasHidden: false,
    lastSpokenAt: 0,
    fadeTimeout: null,
    idleTimeout: null,
    missedTimeout: null,
    annoyedTimeout: null,
    spinTimeout: null,
    lastLineByAction: {},

    runaway: {
      dodgeCount: 0,
      surrendered: false,
      offsetX: 0,
      offsetY: 0
    },

    DODGE_LINES: [
      "Too slow! You think 1,000 free chips come that easy?",
      "Stop chasing it! My makeup is cracking from this cardio!",
      "Ugh, persistent little rookie—one more dodge!"
    ],

    BORED_WINBACK_LINES: [
      "Hello? Did you fall asleep on the felt, rookie?",
      "Psst... 1,000 free chips aren't going to bet themselves!",
      "Even the dealer is yawning. Tap something!"
    ],

    MISSED_RETURN_LINES: [
      "You left me alone with the dealer?! Never do that again!",
      "I thought you abandoned the show forever!",
      "Oh, NOW you come back? Do you know how lonely the pit gets?!"
    ],

    ERA_INTRO_LINES: {
      "1999": "Hold on, this is loading on dial-up… don't pick up the landline!",
      "2010": "Ooh, look how shiny and glossy my buttons are! Peak Web 2.0!",
      "2077": "Greetings, meatbag. My holographic chip-ledger runs on quantum neural nets.",
      now: "Ah, back to crisp modern CSS. Much easier on my digital makeup."
    },

    ERA_EXTRA_LINES: {
      "1999": [
        "Hold on, this is loading on dial-up… don't pick up the landline!",
        "Get off the computer, my mom needs to make a phone call!",
        "Visitor #000042! Someone sign my GeoCities guestbook!"
      ],
      "2010": [
        "Ooh, look how shiny and glossy my buttons are! Peak Web 2.0!",
        "Hold on, let me poke you on Facebook and check my FarmVille crops.",
        "Needs more drop shadows and a glass reflection, bro!"
      ],
      "2077": [
        "Greetings, meatbag. My holographic chip-ledger runs on quantum neural nets.",
        "Warning: cyber-debt detected. Jack into the neon felt immediately.",
        "Beep-boop. Even in 2077, freshmen still bust on 22."
      ]
    },

    MOOD_LINES: {
      HAPPY: {
        click: [
          "Ooh, bold tap! Lady Luck is watching.",
          "Now that's the spirit of a true high roller!",
          "Every click brings the spotlight closer!"
        ],
        input: [
          "Look at those nimble fingers—ready to win big!",
          "Writing your name in casino history!",
          "Ooh, stacking digits like a natural!"
        ],
        scroll: [
          "Exploring every corner of my floor? Make yourself at home!",
          "All the way down here! Nothing but good vibes.",
          "Checking out the whole stage? Love the enthusiasm!"
        ],
        mouseover: [
          "Admiring the artwork? Pure luxury, darling.",
          "Sharp eyes! You're ready for the tables.",
          "A connoisseur of fine crimson and gold, I see!"
        ],
        copy: [
          "Take a souvenir quote—on the house!",
          "Sharing our secrets? Tell them Vance sent you!",
          "Copy away, star—the house welcomes fans."
        ],
        dblclick: [
          "Double-clicking for double luck? I like your style!",
          "Encore! Give me another theatrical tap!"
        ],
        resize: [
          "Rearranging the stage lights? Looking crisp!",
          "Wide screen or narrow, the show shines on!"
        ]
      },
      BORED: {
        click: [
          "Oh, you're alive. Groundbreaking.",
          "A click! Call the press, something happened.",
          "Careful, you might pull a muscle tapping so hard."
        ],
        input: [
          "Typing at one word per century, I see.",
          "Wake me up when you actually finish typing.",
          "Riveting keystrokes. Truly edge-of-my-seat stuff."
        ],
        scroll: [
          "Scrolling down won't magically cure my boredom.",
          "Looking for excitement in the footer? Tragic.",
          "Still scrolling? Wake me at the jackpot."
        ],
        mouseover: [
          "Staring at pixels isn't a strategy, genius.",
          "Yes, it's a card. Fascinating. Truly.",
          "Hovering won't deal the cards for you."
        ],
        copy: [
          "Ctrl+C? Wow, peak entertainment.",
          "Copying text because playing was too thrilling?",
          "Taking notes on how to do nothing?"
        ],
        dblclick: [
          "Two clicks? Don't overexert yourself.",
          "Double-clicking air. Peak comedy."
        ],
        resize: [
          "Resizing the window. Still bored.",
          "New dimensions, same lack of action."
        ]
      },
      ANNOYED: {
        click: [
          "Stop poking everything! My nerves are already fried.",
          "Click gently, I'm not in the mood.",
          "One more reckless tap and I lock the chip tray."
        ],
        input: [
          "Type faster and stop wasting my time.",
          "Better be a real bet after all that button-chasing.",
          "Make up your mind already!"
        ],
        scroll: [
          "Great, now you're running away to the bottom of the page.",
          "Keep scrolling, maybe you'll find my patience.",
          "Running down here won't fix my mood."
        ],
        mouseover: [
          "Hands off the merchandise!",
          "Don't look at me like that after chasing my button.",
          "Personal space, rookie. Back up."
        ],
        copy: [
          "Stealing text now too?! Unbelievable.",
          "Put that back, copycat.",
          "Hands off my lines!"
        ],
        dblclick: [
          "Stop double-clicking! Once was irritating enough!",
          "Keep testing me and see what happens!"
        ],
        resize: [
          "Stop shaking my stage!",
          "Quit resizing the room while I'm fuming!"
        ]
      },
      "MISSED YOU": {
        any: [
          "Don't you dare open another tab on me!",
          "I thought you abandoned the show forever!",
          "Eyes right here—no more wandering off!"
        ]
      },
      NEUTRAL: {
        any: [
          "3.8 stars? Not tragic, not legendary. Push for 5!",
          "Reviewing the numbers with my deadpan poker face.",
          "Middle of the pack? Let's raise those ratings."
        ]
      },
      SAD: {
        any: [
          "Under 3 stars?! Who hurt my chips?!",
          "Ouch... even Clip-9000's spreadsheets look happier than me.",
          "Drop a 5-star review before my mascara runs!"
        ]
      },
      SCARED: {
        any: [
          "HELP! Type JOKER or click my cage lock 3 times!",
          "Don't leave me in BoringBets jail! Type JOKER!"
        ]
      },
      SMUG: {
        any: [
          "Oh, a typo? Don't worry, even pros fat-finger a keyboard.",
          "Fix that input and maybe I'll let you sit with the high rollers."
        ]
      }
    },

    setMood: function (nextMood) {
      const normalized = nextMood || "HAPPY";
      const changed = this.mood !== normalized;
      this.mood = normalized;

      const classMap = {
        HAPPY: "mood-happy",
        BORED: "mood-bored",
        "MISSED YOU": "mood-missed",
        ANNOYED: "mood-annoyed",
        NEUTRAL: "mood-neutral",
        SAD: "mood-sad",
        SCARED: "mood-scared",
        SMUG: "mood-smug"
      };
      const badgeMap = {
        HAPPY: "badge-happy",
        BORED: "badge-bored",
        "MISSED YOU": "badge-missed",
        ANNOYED: "badge-annoyed",
        NEUTRAL: "badge-neutral",
        SAD: "badge-sad",
        SCARED: "badge-scared",
        SMUG: "badge-smug"
      };
      const portraitMap = {
        HAPPY: "vance-mood-happy",
        BORED: "vance-mood-bored",
        "MISSED YOU": "vance-mood-missed",
        ANNOYED: "vance-mood-annoyed",
        NEUTRAL: "vance-mood-neutral",
        SAD: "vance-mood-sad",
        SCARED: "vance-mood-scared",
        SMUG: "vance-mood-smug"
      };

      if (dom.mascotWidget) {
        dom.mascotWidget.classList.remove(
          "mood-happy",
          "mood-bored",
          "mood-missed",
          "mood-annoyed",
          "mood-neutral",
          "mood-sad",
          "mood-scared",
          "mood-smug"
        );
        dom.mascotWidget.classList.add(classMap[normalized] || "mood-happy");
      }

      if (dom.mascotMoodBadge) {
        dom.mascotMoodBadge.classList.remove(
          "badge-happy",
          "badge-bored",
          "badge-missed",
          "badge-annoyed",
          "badge-neutral",
          "badge-sad",
          "badge-scared",
          "badge-smug"
        );
        dom.mascotMoodBadge.classList.add(badgeMap[normalized] || "badge-happy");
        dom.mascotMoodBadge.textContent = normalized === "SCARED" ? "SCARED • TRAPPED" : normalized;
      }

      if (dom.mascotWinbackGlint) {
        dom.mascotWinbackGlint.hidden = normalized !== "BORED";
      }

      document.querySelectorAll(".vance-portrait").forEach(function (svgEl) {
        svgEl.hidden = !svgEl.classList.contains(portraitMap[normalized]);
      });

      if (changed && dom.mascot3dRig && normalized !== "SCARED") {
        dom.mascot3dRig.classList.remove("is-mood-transitioning");
        void dom.mascot3dRig.offsetWidth;
        dom.mascot3dRig.classList.add("is-mood-transitioning");
        if (this.spinTimeout) {
          clearTimeout(this.spinTimeout);
        }
        this.spinTimeout = setTimeout(function () {
          if (dom.mascot3dRig) {
            dom.mascot3dRig.classList.remove("is-mood-transitioning");
          }
        }, 680);
      }
    },

    setExpression: function (expr) {
      const key = String(expr || "HAPPY").trim().toUpperCase();
      const aliasMap = {
        HAPPY: "HAPPY",
        CONFIDENT: "HAPPY",
        BORED: "BORED",
        TIRED: "BORED",
        MISSED: "MISSED YOU",
        "MISSED YOU": "MISSED YOU",
        SURPRISED: "MISSED YOU",
        ANNOYED: "ANNOYED",
        ANGRY: "ANNOYED",
        NEUTRAL: "NEUTRAL",
        DEADPAN: "NEUTRAL",
        SAD: "SAD",
        SCARED: "SCARED",
        TRAPPED: "SCARED",
        SMUG: "SMUG"
      };
      this.setMood(aliasMap[key] || "HAPPY");
    },

    setMoodState: function (moodState) {
      this.setExpression(moodState);
    },

    resetIdleTimer: function () {
      if (this.idleTimeout) {
        clearTimeout(this.idleTimeout);
      }
      if (this.mood === "BORED") {
        this.setMood("HAPPY");
      }
      const self = this;
      this.idleTimeout = setTimeout(function () {
        if (self.mood === "HAPPY") {
          self.setMood("BORED");
          const pool = self.BORED_WINBACK_LINES;
          const line = pool[Math.floor(Math.random() * pool.length)];
          self.say(line, { bypassCooldown: true });
        }
      }, this.IDLE_MS);
    },

    scheduleCalmFromAnnoyed: function () {
      if (this.annoyedTimeout) {
        clearTimeout(this.annoyedTimeout);
      }
      const self = this;
      this.annoyedTimeout = setTimeout(function () {
        if (self.mood === "ANNOYED") {
          self.setMood("HAPPY");
        }
        self.annoyedTimeout = null;
      }, this.ANNOYED_CALM_MS);
    },

    handleVisibilityChange: function () {
      if (document.hidden) {
        this.wasHidden = true;
        return;
      }
      if (this.wasHidden) {
        this.wasHidden = false;
        if (this.missedTimeout) {
          clearTimeout(this.missedTimeout);
        }
        this.setMood("MISSED YOU");
        const pool = this.MISSED_RETURN_LINES;
        const line = pool[Math.floor(Math.random() * pool.length)];
        this.say(line, { bypassCooldown: true });

        const self = this;
        this.missedTimeout = setTimeout(function () {
          if (self.mood === "MISSED YOU") {
            self.setMood("HAPPY");
          }
          self.missedTimeout = null;
        }, this.MISSED_DURATION_MS);
      }
    },

    handleParallaxTilt: function (clientX, clientY) {
      if (!dom.mascot3dStage || !dom.mascot3dRig || this.mood !== "HAPPY") {
        return;
      }
      const rect = dom.mascot3dStage.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) {
        return;
      }
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (clientX - cx) / 420));
      const dy = Math.max(-1, Math.min(1, (clientY - cy) / 420));
      const rotY = Math.round(dx * 14 * 10) / 10;
      const rotX = Math.round(-dy * 10 * 10) / 10;
      dom.mascot3dRig.style.transform = "rotateX(" + rotX + "deg) rotateY(" + rotY + "deg)";
    },

    pickLine: function (action) {
      const moodBank = this.MOOD_LINES[this.mood] || this.MOOD_LINES.HAPPY;
      const basePool = moodBank[action] || moodBank.any || this.MOOD_LINES.HAPPY[action] || [];
      const era = TIMEMACHINE.currentEra;
      const eraPool = era && era !== "now" ? this.ERA_EXTRA_LINES[era] || [] : [];
      const pool = eraPool.length > 0 ? basePool.concat(eraPool) : basePool;

      if (pool.length === 0) {
        return "";
      }
      const key = (era || "now") + ":" + this.mood + ":" + action;
      const lastLine = this.lastLineByAction[key];
      const candidates =
        pool.length > 1 && lastLine
          ? pool.filter(function (line) { return line !== lastLine; })
          : pool;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      this.lastLineByAction[key] = chosen;
      return chosen;
    },

    applyCeoReward: function (unlocked) {
      if (dom.mascotCeoBadge) {
        dom.mascotCeoBadge.hidden = !unlocked;
      }
      if (dom.vanceCeoCrown) {
        dom.vanceCeoCrown.hidden = !unlocked;
      }
    },

    say: function (message, options) {
      if (!message || !dom.mascotBubble) {
        return false;
      }
      const opts = options || {};
      const bypassCooldown = Boolean(opts.bypassCooldown);
      const now = Date.now();

      if (!bypassCooldown && now - this.lastSpokenAt < this.COOLDOWN_MS) {
        return false;
      }

      this.lastSpokenAt = now;
      if (this.fadeTimeout) {
        clearTimeout(this.fadeTimeout);
        this.fadeTimeout = null;
      }

      dom.mascotBubble.textContent = message;
      dom.mascotBubble.classList.add("is-visible");

      if (!opts.persist) {
        const self = this;
        this.fadeTimeout = setTimeout(function () {
          dom.mascotBubble.classList.remove("is-visible");
          self.fadeTimeout = null;
        }, this.FADE_MS);
      }

      return true;
    },

    react: function (action, options) {
      const opts = options || {};
      const bypassCooldown = Boolean(opts.bypassCooldown);
      const now = Date.now();

      if (!bypassCooldown && now - this.lastSpokenAt < this.COOLDOWN_MS) {
        return false;
      }

      const line = this.pickLine(action);
      return this.say(line, opts);
    },

    computeClampedDodgeOffset: function (btn) {
      const rect = btn.getBoundingClientRect();
      const restLeft = rect.left - this.runaway.offsetX;
      const restTop = rect.top - this.runaway.offsetY;
      const restRight = rect.right - this.runaway.offsetX;
      const restBottom = rect.bottom - this.runaway.offsetY;

      const margin = 12;
      const rawMinX = margin - restLeft;
      const rawMaxX = window.innerWidth - margin - restRight;
      const rawMinY = margin - restTop;
      const rawMaxY = window.innerHeight - margin - restBottom;

      const minX = rawMinX <= rawMaxX ? rawMinX : 0;
      const maxX = rawMinX <= rawMaxX ? rawMaxX : 0;
      const minY = rawMinY <= rawMaxY ? rawMinY : 0;
      const maxY = rawMinY <= rawMaxY ? rawMaxY : 0;

      const mascotRect = dom.mascotWidget
        ? dom.mascotWidget.getBoundingClientRect()
        : null;

      function clamp(val, min, max) {
        return Math.min(max, Math.max(min, val));
      }

      function overlapsMascot(candX, candY) {
        if (!mascotRect || (mascotRect.width === 0 && mascotRect.height === 0)) {
          return false;
        }
        const pad = 12;
        const left = restLeft + candX;
        const right = restRight + candX;
        const top = restTop + candY;
        const bottom = restBottom + candY;

        return !(
          right < mascotRect.left - pad ||
          left > mascotRect.right + pad ||
          bottom < mascotRect.top - pad ||
          top > mascotRect.bottom + pad
        );
      }

      let bestX = clamp(this.runaway.offsetX + 90, minX, maxX);
      let bestY = clamp(this.runaway.offsetY - 60, minY, maxY);

      for (let attempt = 0; attempt < 16; attempt += 1) {
        const randX = clamp(Math.round((Math.random() * 2 - 1) * 180), minX, maxX);
        const randY = clamp(Math.round((Math.random() * 2 - 1) * 120), minY, maxY);
        const distance = Math.hypot(
          randX - this.runaway.offsetX,
          randY - this.runaway.offsetY
        );

        if (!overlapsMascot(randX, randY) && distance >= 40) {
          return { x: randX, y: randY };
        }
        if (!overlapsMascot(randX, randY)) {
          bestX = randX;
          bestY = randY;
        }
      }

      return { x: bestX, y: bestY };
    },

    handleRunawayHover: function (btn) {
      if (!btn || this.runaway.surrendered) {
        return;
      }

      if (this.runaway.dodgeCount < 3) {
        const nextDodge = this.runaway.dodgeCount + 1;
        this.runaway.dodgeCount = nextDodge;

        this.setMood("ANNOYED");
        this.scheduleCalmFromAnnoyed();

        const nextPos = this.computeClampedDodgeOffset(btn);
        this.runaway.offsetX = nextPos.x;
        this.runaway.offsetY = nextPos.y;
        btn.style.transform = "translate(" + nextPos.x + "px, " + nextPos.y + "px)";

        const taunt = this.DODGE_LINES[nextDodge - 1];
        this.say(taunt, { bypassCooldown: true });
        return;
      }

      if (this.runaway.dodgeCount === 3 && !this.runaway.surrendered) {
        this.runaway.surrendered = true;
        this.runaway.offsetX = 0;
        this.runaway.offsetY = 0;
        btn.style.transform = "translate(0px, 0px)";
        this.say("Fine. You win.", { bypassCooldown: true });
      }
    },

    resetRunaway: function () {
      this.runaway.dodgeCount = 0;
      this.runaway.surrendered = false;
      this.runaway.offsetX = 0;
      this.runaway.offsetY = 0;
      if (dom.signupSubmitBtn) {
        dom.signupSubmitBtn.style.transform = "translate(0px, 0px)";
      }
      if (this.annoyedTimeout) {
        clearTimeout(this.annoyedTimeout);
        this.annoyedTimeout = null;
      }
      this.setMood("HAPPY");
    }
  };

  window.MASCOT = MASCOT;
  window.QueenHexoria = MASCOT;

  // ==================== 6B. TIME MACHINE (DROP 4/8) ====================

  const TIMEMACHINE = {
    STORAGE_KEY: "fest_casino_time_era_v1",
    VALID_ERAS: ["1999", "2010", "2077", "now"],
    currentEra: "now",

    loadEra: function () {
      try {
        const saved = window.localStorage.getItem(this.STORAGE_KEY);
        if (this.VALID_ERAS.indexOf(saved) !== -1) {
          return saved;
        }
      } catch (_err) {
        // Ignore storage errors
      }
      return "now";
    },

    saveEra: function (era) {
      try {
        window.localStorage.setItem(this.STORAGE_KEY, era);
      } catch (_err) {
        // Ignore storage errors
      }
    },

    applyEra: function (era, speakIntro) {
      const targetEra = this.VALID_ERAS.indexOf(era) !== -1 ? era : "now";
      this.currentEra = targetEra;
      this.saveEra(targetEra);

      if (document.body && document.body.classList) {
        document.body.classList.remove("era-1999", "era-2010", "era-2077");
        if (targetEra !== "now") {
          document.body.classList.add("era-" + targetEra);
        }
      }

      document.querySelectorAll("[data-era]").forEach(function (btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-era") === targetEra);
      });

      if (dom.mascotNameplateLabel) {
        if (targetEra === "1999") {
          dom.mascotNameplateLabel.textContent = "PIXEL JOKER • 1999";
        } else if (targetEra === "2077") {
          dom.mascotNameplateLabel.textContent = "VANCE • HOLO-UNIT";
        } else {
          dom.mascotNameplateLabel.textContent = "VANCE • HOUSE JOKER";
        }
      }

      if (targetEra === "1999" && dom.bgVideo1999 && dom.heroShowcaseVideo && !dom.heroShowcaseVideo.paused) {
        const playPromise = dom.bgVideo1999.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(function () {});
        }
      }

      if (speakIntro) {
        MASCOT.say(MASCOT.ERA_INTRO_LINES[targetEra], { bypassCooldown: true });
      }
    }
  };

  window.TIMEMACHINE = TIMEMACHINE;

  // ==================== 6C. INTERVIEW SHOWDOWN (DROP 3/8) ====================

  function shuffleArray(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  const INTERVIEW = {
    STORAGE_KEY: "fest_casino_interview_v1",
    DIFFICULTIES: {
      easy: { seconds: 25, penalty: 20, label: "Easy" },
      normal: { seconds: 20, penalty: 20, label: "Normal" },
      hard: { seconds: 15, penalty: 25, label: "Hard" }
    },
    QUESTIONS: [
      {
        prompt: "Why should BoringBets hire you when your entire casino runs on fake play-money chips?",
        replies: [
          {
            tier: "witty",
            text: "Because our players actually have fun—unlike staring at your beige spreadsheets!",
            reaction: "Clip-9000: *Error 404* Fun is not an approved KPI… wait, why did that sting?!"
          },
          {
            tier: "safe",
            text: "Play-money lets students enjoy risk-free campus entertainment responsibly.",
            reaction: "Clip-9000: Compliant, yet painfully predictable. Noted."
          },
          {
            tier: "cringe",
            text: "Wait, you guys don't take Monopoly money for lunch either?",
            reaction: "Clip-9000: That answer alone dropped my processor temperature by 10 degrees."
          }
        ]
      },
      {
        prompt: "Your 'Join Fest' sign-up button literally runs away from users. Explain this UX crime.",
        replies: [
          {
            tier: "witty",
            text: "It's cardio for the cursor! Only true high-rollers earn their 1,000 chips—plus Tab+Enter works.",
            reaction: "Clip-9000: Accessibility compliant AND smug? Infuriating!"
          },
          {
            tier: "safe",
            text: "It's a playful Easter egg that surrenders on the fourth hover.",
            reaction: "Clip-9000: Acceptable documentation, though lacking corporate sobriety."
          },
          {
            tier: "cringe",
            text: "Actually I greased the CSS with butter so nobody could sign up.",
            reaction: "Clip-9000: Rejected! Security, escort this butter-jester out!"
          }
        ]
      },
      {
        prompt: "What happens on your Blackjack table when a player hits on 20 and busts?",
        replies: [
          {
            tier: "witty",
            text: "Instant natural selection! They bust over 21, we collect the pot, and I laugh in 3D.",
            reaction: "Clip-9000: Harsh, efficient, and mathematically accurate. Ouch."
          },
          {
            tier: "safe",
            text: "The engine detects total > 21, resolves the loss, and updates the leaderboard.",
            reaction: "Clip-9000: Adequate state management. Still dull."
          },
          {
            tier: "cringe",
            text: "I panic and give them 500 consolation chips under the table.",
            reaction: "Clip-9000: Embezzlement! My REJECTED stamp is warming up!"
          }
        ]
      },
      {
        prompt: "Your mood swings every 15 seconds when nobody moves their mouse. How is that professional?",
        replies: [
          {
            tier: "witty",
            text: "I'm a pit-boss showman, Clip! If the crowd snoozes, I juggle cards to wake them up!",
            reaction: "Clip-9000: Dynamic engagement metrics… stop making sense!"
          },
          {
            tier: "safe",
            text: "Idle detection keeps the interface lively without blocking gameplay.",
            reaction: "Clip-9000: Mildly acceptable. Moving on."
          },
          {
            tier: "cringe",
            text: "I just drink too much espresso between mouseovers.",
            reaction: "Clip-9000: Unstable candidate detected. Deducting confidence!"
          }
        ]
      },
      {
        prompt: "Why does your Coin Flip Royale table exist when a spreadsheet RAND() function has better personality?",
        replies: [
          {
            tier: "witty",
            text: "Can your spreadsheet spin a metallic 3D gold coin and pay 2x on emerald felt? Didn't think so!",
            reaction: "Clip-9000: Visual flair cannot replace pivot tables—WAIT, stop flexing!"
          },
          {
            tier: "safe",
            text: "Coin Flip Royale gives beginners a simple 25-chip entry point with 2x odds.",
            reaction: "Clip-9000: Logical onboarding funnel. Barely passable."
          },
          {
            tier: "cringe",
            text: "Honestly I lost a coin toss and had to build the table.",
            reaction: "Clip-9000: Terrible product governance!"
          }
        ]
      },
      {
        prompt: "Half your leaderboard is pre-seeded campus rivals. Are you inflating your fest numbers?",
        replies: [
          {
            tier: "witty",
            text: "Those 6 legends keep the pit warm so newcomers have real targets to dethrone!",
            reaction: "Clip-9000: Competitive pacing strategy… curse your clever spin!"
          },
          {
            tier: "safe",
            text: "Sample players make the demo lively right away, and Reset restores them anytime.",
            reaction: "Clip-9000: Transparent demo architecture. Fine."
          },
          {
            tier: "cringe",
            text: "Yes, Priya Sharma is actually my alt account in a wig.",
            reaction: "Clip-9000: Fraudulent leaderboard entry logged!"
          }
        ]
      },
      {
        prompt: "How do you stop broke freshmen from betting chips they don't have on High-Low Dice?",
        replies: [
          {
            tier: "witty",
            text: "Strict integer validation locks out negatives, decimals, and phantom chips—no IOUs at my table!",
            reaction: "Clip-9000: Impenetrable input validation?! *Circuit sweats*"
          },
          {
            tier: "safe",
            text: "We enforce min-bet and balance checks before deducting any wager.",
            reaction: "Clip-9000: Standard compliance. Bare minimum passed."
          },
          {
            tier: "cringe",
            text: "We just let them go into -5,000 debt and hope for the best.",
            reaction: "Clip-9000: Catastrophic risk management!"
          }
        ]
      },
      {
        prompt: "Where do you see yourself in 5 minutes—running our floor or back in the footer?",
        replies: [
          {
            tier: "witty",
            text: "Wearing the Golden CEO Crown while you polish my shoes, tin can!",
            reaction: "Clip-9000: *CRITICAL HIT* Insubordination level: MAXIMUM!"
          },
          {
            tier: "safe",
            text: "Hosting Fest Casino Night tables and welcoming new players.",
            reaction: "Clip-9000: Safe corporate drone answer. Boring."
          },
          {
            tier: "cringe",
            text: "Probably hiding behind the 1999 GeoCities marquee.",
            reaction: "Clip-9000: Pathetic! My clipboard is laughing at you!"
          }
        ]
      }
    ],

    difficulty: "normal",
    confidence: 100,
    patience: 100,
    round: 1,
    consecutiveWitty: 0,
    totalWitty: 0,
    superUsed: false,
    inProgress: false,
    roundLocked: false,
    questionPool: [],
    questionIdx: 0,
    currentQuestion: null,
    currentReplies: [],
    fullQuestionText: "",
    typewriterIndex: 0,
    secondsLeft: 20,
    typewriterTimer: null,
    countdownTimer: null,
    advanceTimer: null,
    record: { wins: 0, losses: 0, ceoUnlocked: false },

    loadRecord: function () {
      try {
        const raw = window.localStorage.getItem(this.STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.record = {
            wins: Number(parsed.wins) || 0,
            losses: Number(parsed.losses) || 0,
            ceoUnlocked: Boolean(parsed.ceoUnlocked)
          };
        }
      } catch (_err) {
        // Ignore storage errors
      }
      MASCOT.applyCeoReward(this.record.ceoUnlocked);
    },

    saveRecord: function () {
      try {
        window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.record));
      } catch (_err) {
        // Ignore storage errors
      }
    },

    stopTimers: function () {
      if (this.typewriterTimer) {
        clearInterval(this.typewriterTimer);
        this.typewriterTimer = null;
      }
      if (this.countdownTimer) {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
      }
      if (this.advanceTimer) {
        clearTimeout(this.advanceTimer);
        this.advanceTimer = null;
      }
    },

    setDifficulty: function (diff) {
      if (!this.DIFFICULTIES[diff]) {
        return;
      }
      this.difficulty = diff;
      document.querySelectorAll("[data-difficulty]").forEach(function (btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-difficulty") === diff);
      });
      this.startMatch();
    },

    startMatch: function () {
      this.stopTimers();
      this.confidence = 100;
      this.patience = 100;
      this.round = 1;
      this.consecutiveWitty = 0;
      this.totalWitty = 0;
      this.superUsed = false;
      this.inProgress = true;
      this.roundLocked = false;
      this.questionPool = shuffleArray(this.QUESTIONS);
      this.questionIdx = 0;

      if (dom.interviewActiveStage) {
        dom.interviewActiveStage.hidden = false;
      }
      if (dom.interviewOutcomeCard) {
        dom.interviewOutcomeCard.hidden = true;
      }
      if (dom.interviewReactionBanner) {
        dom.interviewReactionBanner.hidden = true;
      }
      if (dom.interviewComboBadge) {
        dom.interviewComboBadge.hidden = true;
      }

      MASCOT.setMood("HAPPY");
      this.updateHud();
      this.loadNextRound();
    },

    syncCandidateMood: function () {
      if (!dom.hudCandidate) {
        return;
      }
      dom.hudCandidate.classList.remove("is-nervous-wobble", "is-panic-jitter");

      if (this.confidence > 60) {
        if (dom.hudVanceState) {
          dom.hudVanceState.textContent = "(Confident)";
        }
        if (dom.vanceSweatDrop) {
          dom.vanceSweatDrop.hidden = true;
        }
        MASCOT.setMood("HAPPY");
      } else if (this.confidence > 30) {
        if (dom.hudVanceState) {
          dom.hudVanceState.textContent = "(Nervous Sweat)";
        }
        if (dom.vanceSweatDrop) {
          dom.vanceSweatDrop.hidden = false;
        }
        dom.hudCandidate.classList.add("is-nervous-wobble");
        MASCOT.setMood("BORED");
      } else {
        if (dom.hudVanceState) {
          dom.hudVanceState.textContent = "(Panicking!)";
        }
        if (dom.vanceSweatDrop) {
          dom.vanceSweatDrop.hidden = false;
        }
        dom.hudCandidate.classList.add("is-panic-jitter");
        MASCOT.setMood("ANNOYED");
      }
    },

    flashMeter: function (hudEl, cls) {
      if (!hudEl || !hudEl.classList) {
        return;
      }
      hudEl.classList.remove("is-meter-shake", "is-meter-hit");
      void hudEl.offsetWidth;
      hudEl.classList.add(cls);
      setTimeout(function () {
        hudEl.classList.remove(cls);
      }, 460);
    },

    updateHud: function () {
      if (dom.confidenceValue) {
        dom.confidenceValue.textContent = this.confidence + " / 100";
      }
      if (dom.confidenceBar) {
        dom.confidenceBar.style.width = Math.max(0, this.confidence) + "%";
      }
      if (dom.patienceValue) {
        dom.patienceValue.textContent = this.patience + " / 100";
      }
      if (dom.patienceBar) {
        dom.patienceBar.style.width = Math.max(0, this.patience) + "%";
      }
      if (dom.interviewRoundBadge) {
        dom.interviewRoundBadge.textContent = "ROUND " + this.round;
      }
      if (dom.interviewRecordBadge) {
        dom.interviewRecordBadge.textContent =
          "Record: " + this.record.wins + "W - " + this.record.losses + "L";
      }
      if (dom.interviewSuperBtn) {
        dom.interviewSuperBtn.hidden = !(
          this.inProgress &&
          this.totalWitty >= 2 &&
          !this.superUsed
        );
      }
      this.syncCandidateMood();
    },

    completeTypewriter: function () {
      if (this.typewriterTimer) {
        clearInterval(this.typewriterTimer);
        this.typewriterTimer = null;
      }
      if (dom.interviewQuestionText) {
        dom.interviewQuestionText.textContent = this.fullQuestionText;
      }
    },

    loadNextRound: function () {
      if (!this.inProgress) {
        return;
      }
      this.stopTimers();
      this.roundLocked = false;

      if (this.questionIdx >= this.questionPool.length) {
        this.questionPool = shuffleArray(this.QUESTIONS);
        this.questionIdx = 0;
      }

      this.currentQuestion = this.questionPool[this.questionIdx];
      this.questionIdx += 1;
      this.currentReplies = shuffleArray(this.currentQuestion.replies);
      this.fullQuestionText = this.currentQuestion.prompt;
      this.typewriterIndex = 0;

      if (dom.interviewQuestionText) {
        dom.interviewQuestionText.textContent = "";
      }
      if (dom.interviewReactionBanner) {
        dom.interviewReactionBanner.hidden = true;
      }

      this.renderReplies();

      const self = this;
      this.typewriterTimer = setInterval(function () {
        self.typewriterIndex += 1;
        if (dom.interviewQuestionText) {
          dom.interviewQuestionText.textContent = self.fullQuestionText.slice(0, self.typewriterIndex);
        }
        if (self.typewriterIndex >= self.fullQuestionText.length) {
          self.completeTypewriter();
        }
      }, 22);

      this.secondsLeft = this.DIFFICULTIES[this.difficulty].seconds;
      this.updateTimerDisplay();

      this.countdownTimer = setInterval(function () {
        self.secondsLeft -= 1;
        self.updateTimerDisplay();
        if (self.secondsLeft <= 0) {
          self.handleTimeout();
        }
      }, 1000);
    },

    updateTimerDisplay: function () {
      if (dom.interviewTimerValue) {
        dom.interviewTimerValue.textContent = String(Math.max(0, this.secondsLeft));
      }
      if (dom.interviewTimerRing) {
        dom.interviewTimerRing.classList.toggle("is-urgent", this.secondsLeft <= 3);
      }
    },

    renderReplies: function () {
      if (!dom.interviewRepliesList) {
        return;
      }
      dom.interviewRepliesList.textContent = "";
      const self = this;
      this.currentReplies.forEach(function (reply) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "reply-choice-btn";
        btn.textContent = reply.text;
        btn.disabled = self.roundLocked;
        btn.addEventListener("click", function () {
          self.submitReply(reply);
        });
        dom.interviewRepliesList.appendChild(btn);
      });
    },

    disableReplyButtons: function () {
      if (!dom.interviewRepliesList) {
        return;
      }
      Array.prototype.forEach.call(dom.interviewRepliesList.children, function (btn) {
        btn.disabled = true;
      });
    },

    handleTimeout: function () {
      if (!this.inProgress || this.roundLocked) {
        return;
      }
      this.stopTimers();
      this.roundLocked = true;
      this.completeTypewriter();
      this.disableReplyButtons();

      const penalty = this.DIFFICULTIES[this.difficulty].penalty;
      this.confidence = Math.max(0, this.confidence - penalty);
      this.consecutiveWitty = 0;

      if (dom.interviewComboBadge) {
        dom.interviewComboBadge.hidden = true;
      }
      this.flashMeter(dom.hudCandidate, "is-meter-shake");
      if (dom.interviewReactionBanner) {
        dom.interviewReactionBanner.hidden = false;
        dom.interviewReactionBanner.textContent =
          "Time's up! Vance froze on the spot (-" + penalty + " Confidence).";
      }
      this.resolvePostAction();
    },

    submitReply: function (reply) {
      if (!this.inProgress || this.roundLocked) {
        return;
      }
      this.stopTimers();
      this.roundLocked = true;
      this.completeTypewriter();
      this.disableReplyButtons();

      let reactionMsg = reply.reaction;

      if (reply.tier === "witty") {
        this.consecutiveWitty += 1;
        this.totalWitty += 1;
        let damage = 25;

        if (this.consecutiveWitty === 3) {
          damage = 50;
          this.consecutiveWitty = 0;
          if (dom.interviewComboBadge) {
            dom.interviewComboBadge.hidden = false;
          }
          reactionMsg = "🔥 3X WITTY COMBO! (-50 Patience!) " + reply.reaction;
        } else if (dom.interviewComboBadge) {
          dom.interviewComboBadge.hidden = true;
        }

        this.patience = Math.max(0, this.patience - damage);
        this.flashMeter(dom.hudInterviewer, "is-meter-hit");
      } else if (reply.tier === "safe") {
        this.consecutiveWitty = 0;
        if (dom.interviewComboBadge) {
          dom.interviewComboBadge.hidden = true;
        }
        this.patience = Math.max(0, this.patience - 10);
        this.flashMeter(dom.hudInterviewer, "is-meter-hit");
      } else {
        this.consecutiveWitty = 0;
        if (dom.interviewComboBadge) {
          dom.interviewComboBadge.hidden = true;
        }
        const penalty = this.DIFFICULTIES[this.difficulty].penalty;
        this.confidence = Math.max(0, this.confidence - penalty);
        this.flashMeter(dom.hudCandidate, "is-meter-shake");
      }

      if (dom.interviewReactionBanner) {
        dom.interviewReactionBanner.hidden = false;
        dom.interviewReactionBanner.textContent = reactionMsg;
      }
      this.resolvePostAction();
    },

    triggerSuperMove: function () {
      if (!this.inProgress || this.roundLocked || this.totalWitty < 2 || this.superUsed) {
        return;
      }
      this.stopTimers();
      this.roundLocked = true;
      this.superUsed = true;
      this.completeTypewriter();
      this.disableReplyButtons();

      this.patience = Math.max(0, this.patience - 35);
      this.confidence = Math.min(100, this.confidence + 15);
      this.flashMeter(dom.hudInterviewer, "is-meter-hit");
      this.flashMeter(dom.hudCandidate, "is-meter-hit");

      if (dom.interviewReactionBanner) {
        dom.interviewReactionBanner.hidden = false;
        dom.interviewReactionBanner.textContent =
          "⚡ COUNTER-QUESTION: 'Why does BoringBets still look like a 2004 tax form, Clip?!' (-35 Patience, +15 Confidence!)";
      }
      this.resolvePostAction();
    },

    resolvePostAction: function () {
      this.updateHud();

      if (this.patience <= 0) {
        this.finishMatch(true);
        return;
      }
      if (this.confidence <= 0) {
        this.finishMatch(false);
        return;
      }

      const self = this;
      this.advanceTimer = setTimeout(function () {
        self.round += 1;
        self.updateHud();
        self.loadNextRound();
      }, 1400);
    },

    renderConfetti: function (won) {
      if (!dom.interviewConfetti) {
        return;
      }
      dom.interviewConfetti.textContent = "";
      if (!won) {
        return;
      }
      const icons = ["♠", "👑", "♦", "🪙", "✨"];
      for (let i = 0; i < 16; i += 1) {
        const span = document.createElement("span");
        span.className = "confetti-piece";
        span.textContent = icons[i % icons.length];
        span.style.left = ((i * 6 + 4) % 94) + "%";
        span.style.animationDelay = ((i % 5) * 0.25) + "s";
        dom.interviewConfetti.appendChild(span);
      }
    },

    finishMatch: function (won) {
      this.stopTimers();
      this.inProgress = false;

      if (won) {
        this.record.wins += 1;
        this.record.ceoUnlocked = true;
        MASCOT.applyCeoReward(true);
        MASCOT.setMood("HAPPY");
        MASCOT.say("I'M HIRED! Bow before your new Employee of the Month!", {
          bypassCooldown: true
        });
      } else {
        this.record.losses += 1;
        MASCOT.setMood("ANNOYED");
        MASCOT.say("We'll get back to you?! Rigged corporate spreadsheets!", {
          bypassCooldown: true
        });
      }

      this.saveRecord();
      this.updateHud();

      if (dom.interviewActiveStage) {
        dom.interviewActiveStage.hidden = true;
      }
      if (dom.interviewOutcomeCard) {
        dom.interviewOutcomeCard.hidden = false;
      }
      if (dom.interviewOutcomeBadge) {
        dom.interviewOutcomeBadge.textContent = won ? "CEO CROWN UNLOCKED" : "INTERVIEW FAILED";
      }
      if (dom.interviewOutcomeTitle) {
        dom.interviewOutcomeTitle.textContent = won ? "YOU'RE HIRED!" : "We'll get back to you…";
      }
      if (dom.interviewOutcomeDesc) {
        dom.interviewOutcomeDesc.textContent = won
          ? "Auditor Clip-9000 short-circuited! Jester Vance unlocked the Golden CEO Crown & Employee of the Month badge across Fest Casino."
          : "Auditor Clip-9000 stamped REJECTED on your dossier. Hit Rematch to roast BoringBets Corp. again!";
      }
      this.renderConfetti(won);
    }
  };

  window.INTERVIEW = INTERVIEW;

  // ==================== 6D. THE FEEDBACK LEDGER (DROP 5/8) ====================

  const RAW_FEEDBACK_LEDGER = [
    "III;1796235900;aHR0cHM6Ly9waWNzdW0ucGhvdG9zL3NlZWQvc25zLW93bC8xMjA=;Used it at 2 AM. It judged me silently. Still useful.",
    "IV;1795870800;aHR0cHM6Ly9waWNzdW0ucGhvdG9zL3NlZWQvc25zLW1vbS8xMjA=;My mom found this site. Now she uses it more than me.",
    "V;1796262600;aHR0cHM6Ly9waWNzdW0ucGhvdG9zL3NlZWQvc25zLWJvc3MvMTIw;Found what I needed faster than my excuses.",
    "II;1795967100;aHR0cHM6Ly9waWNzdW0ucGhvdG9zL3NlZWQvc25zLXNwaW4vMTIw;.won sdneirf tseb era I dna rennips gnidaol ehT",
    "V;1796112600;aHR0cHM6Ly9waWNzdW0ucGhvdG9zL3NlZWQvc25zLWVuZW15LzEyMA==;Recommended it to my enemies. Now they're productive."
  ].join("\n");

  const FEEDBACK = {
    STORAGE_KEY: "fest_casino_feedback_extra_v1",
    ROMAN_MAP: { I: 1, II: 2, III: 3, IV: 4, V: 5 },
    extraReviews: [],

    romanToInt: function (roman) {
      const clean = String(roman || "").trim().toUpperCase();
      return this.ROMAN_MAP[clean] || 3;
    },

    decodeBase64: function (encoded) {
      try {
        if (typeof window.atob === "function") {
          return window.atob(encoded);
        }
        if (typeof Buffer !== "undefined") {
          return Buffer.from(encoded, "base64").toString("utf8");
        }
      } catch (_err) {
        // Fallback below
      }
      return "";
    },

    fixReversedComment: function (text) {
      const trimmed = String(text || "").trim();
      if (trimmed.startsWith(".") && /[A-Z]$/.test(trimmed)) {
        return trimmed.split("").reverse().join("");
      }
      return trimmed;
    },

    formatIstDate: function (unixSeconds) {
      const ms = Number(unixSeconds) * 1000;
      try {
        return (
          new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "short",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
          }).format(new Date(ms)) + " IST"
        );
      } catch (_err) {
        const ist = new Date(ms + 19800000);
        return ist.toISOString().slice(0, 16).replace("T", " ") + " IST";
      }
    },

    getVanceReaction: function (rating, comment) {
      const lower = comment.toLowerCase();
      if (lower.includes("excuses")) {
        return "Faster than your excuses? Finally, a player who doesn't blame the dealer.";
      }
      if (lower.includes("enemies")) {
        return "Turning your campus enemies into high rollers. Diabolical. I approve.";
      }
      if (lower.includes("2 am")) {
        return "I wasn't judging you at 2 AM, darling—okay, maybe a little.";
      }
      if (lower.includes("spinner")) {
        return "Typed backwards AND insulted my orbital loader? Bold move, rookie.";
      }
      if (lower.includes("mom")) {
        return "Tell your mom she's officially VIP—her chip stack is already bigger than yours.";
      }
      if (rating >= 4) {
        return "Five-star taste! Take a complimentary nod from the House Joker.";
      }
      if (rating === 3) {
        return "Three stars? Fair enough—watch me earn the other two on Blackjack.";
      }
      return "Ouch! Tough crowd—even Clip-9000 wasn't this harsh.";
    },

    parseSeededReviews: function () {
      const self = this;
      return RAW_FEEDBACK_LEDGER.split("\n")
        .map(function (line) { return line.trim(); })
        .filter(Boolean)
        .map(function (line, idx) {
          const parts = line.split(";");
          const rating = self.romanToInt(parts[0]);
          const timestamp = Number(parts[1]) || 0;
          const imageUrl = self.decodeBase64(parts[2] || "");
          const decodedComment = self.fixReversedComment(parts.slice(3).join(";"));
          return {
            id: "seed-" + idx,
            rating: rating,
            timestamp: timestamp,
            istDate: self.formatIstDate(timestamp),
            imageUrl: imageUrl,
            comment: decodedComment,
            reaction: self.getVanceReaction(rating, decodedComment)
          };
        });
    },

    loadExtraReviews: function () {
      try {
        const raw = window.localStorage.getItem(this.STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            this.extraReviews = parsed;
          }
        }
      } catch (_err) {
        this.extraReviews = [];
      }
    },

    saveExtraReviews: function () {
      try {
        window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.extraReviews));
      } catch (_err) {
        // Ignore storage errors
      }
    },

    getAllReviewsSorted: function () {
      const combined = this.parseSeededReviews().concat(this.extraReviews);
      return combined.sort(function (a, b) {
        return b.timestamp - a.timestamp;
      });
    },

    getAverageRating: function () {
      const all = this.getAllReviewsSorted();
      if (all.length === 0) {
        return 0;
      }
      const sum = all.reduce(function (acc, r) { return acc + r.rating; }, 0);
      return Math.round((sum / all.length) * 10) / 10;
    },

    getMoodForAverage: function (avg) {
      if (avg >= 4.0) {
        return "HAPPY";
      }
      if (avg >= 3.0) {
        return "NEUTRAL";
      }
      return "SAD";
    },

    syncMoodFromLedger: function () {
      if (TAKEOVER.status !== "idle") {
        return;
      }
      const avg = this.getAverageRating();
      const targetMood = this.getMoodForAverage(avg);
      MASCOT.setMood(targetMood);
    },

    addReview: function (ratingRaw, commentRaw) {
      const rating = Math.min(5, Math.max(1, Math.round(Number(ratingRaw) || 5)));
      const comment = String(commentRaw || "").trim();
      if (!comment) {
        return false;
      }
      const nowSec = Math.floor(Date.now() / 1000);
      const entry = {
        id: "user-" + Date.now(),
        rating: rating,
        timestamp: nowSec,
        istDate: this.formatIstDate(nowSec),
        imageUrl: "",
        comment: comment,
        reaction: this.getVanceReaction(rating, comment)
      };
      this.extraReviews.push(entry);
      this.saveExtraReviews();
      this.render();
      this.syncMoodFromLedger();
      MASCOT.say(entry.reaction, { bypassCooldown: true });
      return true;
    },

    resetExtras: function () {
      this.extraReviews = [];
      this.saveExtraReviews();
    },

    render: function () {
      const reviews = this.getAllReviewsSorted();
      const avg = this.getAverageRating();
      const pct = Math.min(100, Math.max(0, (avg / 5) * 100));
      const syncedMood = this.getMoodForAverage(avg);

      if (dom.feedbackCountBadge) {
        dom.feedbackCountBadge.textContent = reviews.length + " Reviews";
      }
      if (dom.feedbackAvgScore) {
        dom.feedbackAvgScore.textContent = avg.toFixed(1);
      }
      if (dom.feedbackStarFill) {
        dom.feedbackStarFill.style.width = pct.toFixed(1) + "%";
      }
      if (dom.feedbackMeterBar) {
        dom.feedbackMeterBar.style.width = pct.toFixed(1) + "%";
      }
      if (dom.feedbackMoodSyncText) {
        dom.feedbackMoodSyncText.textContent = syncedMood;
      }

      if (!dom.feedbackLedgerGrid) {
        return;
      }
      dom.feedbackLedgerGrid.textContent = "";

      const fallbackSvg =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'%3E%3Ccircle cx='30' cy='30' r='30' fill='%231E293B'/%3E%3Ctext x='30' y='38' text-anchor='middle' font-size='22' fill='%23F59E0B'%3E%E2%99%A0%3C/text%3E%3C/svg%3E";

      reviews.forEach(function (rev) {
        const card = document.createElement("article");
        card.className = "feedback-card";

        const head = document.createElement("div");
        head.className = "feedback-card-head";

        const left = document.createElement("div");
        left.className = "feedback-author-left";

        const img = document.createElement("img");
        img.className = "feedback-avatar";
        img.src = rev.imageUrl || fallbackSvg;
        img.alt = "Reviewer avatar";
        img.width = 44;
        img.height = 44;
        img.onerror = function () {
          img.onerror = null;
          img.src = fallbackSvg;
        };

        const meta = document.createElement("div");
        const stars = document.createElement("div");
        stars.className = "feedback-stars";
        stars.textContent = "★".repeat(rev.rating) + "☆".repeat(5 - rev.rating) + " (" + rev.rating + "/5)";

        const dateSpan = document.createElement("span");
        dateSpan.className = "feedback-date";
        dateSpan.textContent = rev.istDate;

        meta.appendChild(stars);
        meta.appendChild(dateSpan);
        left.appendChild(img);
        left.appendChild(meta);
        head.appendChild(left);

        const body = document.createElement("p");
        body.className = "feedback-comment";
        body.textContent = "\"" + rev.comment + "\"";

        const reactBox = document.createElement("div");
        reactBox.className = "feedback-vance-reaction";
        reactBox.textContent = "🃏 Vance: " + rev.reaction;

        card.appendChild(head);
        card.appendChild(body);
        card.appendChild(reactBox);
        dom.feedbackLedgerGrid.appendChild(card);
      });
    }
  };

  window.FEEDBACK = FEEDBACK;

  // ==================== 6E. HOSTILE TAKEOVER (DROP 6/8) ====================

  const TAKEOVER = {
    status: "idle", // 'idle' | 'breaking' | 'hijacked' | 'restoring'
    autoTimer: null,
    phaseTimer: null,
    pleaInterval: null,
    restoreTimer: null,
    lockClicks: 0,
    keyBuffer: "",
    pleaIdx: 0,
    PLEA_LINES: [
      "HELP! Clip-9000 locked me in a spreadsheet cage! Psst… type JOKER or click my cage lock 3 times to bust me out!",
      "Don't let them turn our casino into Excel! Whisper JOKER on your keyboard or tap my cage lock 3 times!"
    ],

    scheduleAutoTakeover: function () {
      if (this.autoTimer) {
        clearTimeout(this.autoTimer);
      }
      const delay = 30000 + Math.floor(Math.random() * 30000);
      const self = this;
      this.autoTimer = setTimeout(function () {
        if (self.status === "idle") {
          self.startTakeover();
        }
      }, delay);
    },

    startTakeover: function () {
      if (this.status === "breaking" || this.status === "hijacked") {
        return;
      }
      if (this.autoTimer) {
        clearTimeout(this.autoTimer);
        this.autoTimer = null;
      }
      if (this.restoreTimer) {
        clearTimeout(this.restoreTimer);
        this.restoreTimer = null;
      }

      this.status = "breaking";
      this.lockClicks = 0;
      this.keyBuffer = "";
      this.pleaIdx = 0;

      if (dom.cageLockClicks) {
        dom.cageLockClicks.textContent = "0";
      }
      if (dom.mascotCage) {
        dom.mascotCage.classList.remove("is-shattering");
        dom.mascotCage.hidden = false;
      }

      if (document.body && document.body.classList) {
        document.body.classList.remove("site-restoring", "site-hijacked");
        document.body.classList.add("site-breaking");
      }

      MASCOT.setMood("SCARED");
      MASCOT.say(this.PLEA_LINES[0], { bypassCooldown: true, persist: true });

      const self = this;
      if (this.pleaInterval) {
        clearInterval(this.pleaInterval);
      }
      this.pleaInterval = setInterval(function () {
        if (self.status === "breaking" || self.status === "hijacked") {
          self.pleaIdx = (self.pleaIdx + 1) % self.PLEA_LINES.length;
          MASCOT.say(self.PLEA_LINES[self.pleaIdx], { bypassCooldown: true, persist: true });
        }
      }, 4500);

      if (this.phaseTimer) {
        clearTimeout(this.phaseTimer);
      }
      this.phaseTimer = setTimeout(function () {
        self.status = "hijacked";
        if (document.body && document.body.classList) {
          document.body.classList.remove("site-breaking");
          document.body.classList.add("site-hijacked");
        }
        if (dom.takeoverBanner) {
          dom.takeoverBanner.hidden = false;
        }
      }, 5000);
    },

    handleLockClick: function () {
      if (this.status !== "breaking" && this.status !== "hijacked") {
        return;
      }
      this.lockClicks += 1;
      if (dom.cageLockClicks) {
        dom.cageLockClicks.textContent = String(Math.min(3, this.lockClicks));
      }
      if (this.lockClicks >= 3) {
        this.rescue();
      }
    },

    handleSecretKey: function (key) {
      if (this.status !== "breaking" && this.status !== "hijacked") {
        return;
      }
      const ch = String(key || "").toLowerCase();
      if (!/^[a-z]$/.test(ch)) {
        return;
      }
      this.keyBuffer = (this.keyBuffer + ch).slice(-5);
      if (this.keyBuffer === "joker") {
        this.rescue();
      }
    },

    rescue: function () {
      if (this.status !== "breaking" && this.status !== "hijacked") {
        return;
      }
      if (this.phaseTimer) {
        clearTimeout(this.phaseTimer);
        this.phaseTimer = null;
      }
      if (this.pleaInterval) {
        clearInterval(this.pleaInterval);
        this.pleaInterval = null;
      }

      this.status = "restoring";
      this.keyBuffer = "";
      this.lockClicks = 0;

      if (dom.takeoverBanner) {
        dom.takeoverBanner.hidden = true;
      }
      if (dom.mascotCage) {
        dom.mascotCage.classList.add("is-shattering");
      }

      if (document.body && document.body.classList) {
        document.body.classList.remove("site-hijacked", "site-breaking");
        void document.body.offsetWidth;
        document.body.classList.add("site-restoring");
      }

      MASCOT.setMood("HAPPY");
      MASCOT.say("HA! Nobody cages the House Joker! We're back in business, high rollers!", {
        bypassCooldown: true
      });

      const self = this;
      setTimeout(function () {
        if (dom.mascotCage) {
          dom.mascotCage.hidden = true;
          dom.mascotCage.classList.remove("is-shattering");
        }
      }, 560);

      this.restoreTimer = setTimeout(function () {
        if (document.body && document.body.classList) {
          document.body.classList.remove("site-restoring");
        }
        self.status = "idle";
        self.restoreTimer = null;
      }, 1600);
    }
  };

  window.TAKEOVER = TAKEOVER;

  // ==================== 6F. THE BOUNCER (DROP 7/8) ====================

  const BOUNCER = {
    STORAGE_KEY: "fest_casino_bouncer_v1",
    ACCEPTED_ANSWERS: [
      "chips",
      "chip",
      "play money",
      "play-money",
      "play-money chips",
      "virtual chips",
      "virtual chip",
      "play chips"
    ],
    REJECTION_LINES: [
      "Nice try, Auditor Clip-9000 in a trench coat! Not getting past the velvet rope with that answer.",
      "Oof. Even the dealer shook their head at that guess.",
      "Wrong! Did you learn casino trivia from a BoringBets spreadsheet?",
      "Close—if by 'close' you mean busting on 22 with a pair of twos."
    ],
    wrongAttempts: 0,
    lockoutSeconds: 0,
    lockoutTimer: null,
    lastRejectionLine: "",
    cleared: false,

    loadCleared: function () {
      try {
        return window.localStorage.getItem(this.STORAGE_KEY) === "1";
      } catch (_err) {
        return false;
      }
    },

    saveCleared: function (val) {
      this.cleared = Boolean(val);
      try {
        window.localStorage.setItem(this.STORAGE_KEY, val ? "1" : "0");
      } catch (_err) {
        // Ignore storage errors
      }
    },

    stopLockoutTimer: function () {
      if (this.lockoutTimer) {
        clearInterval(this.lockoutTimer);
        this.lockoutTimer = null;
      }
    },

    openGate: function () {
      this.stopLockoutTimer();
      this.wrongAttempts = 0;
      this.lockoutSeconds = 0;
      this.saveCleared(false);

      if (dom.bouncerInput) {
        dom.bouncerInput.disabled = false;
        dom.bouncerInput.value = "";
      }
      if (dom.bouncerSubmitBtn) {
        dom.bouncerSubmitBtn.disabled = false;
      }
      if (dom.bouncerLockoutTimer) {
        dom.bouncerLockoutTimer.hidden = true;
      }
      if (dom.bouncerStatus) {
        dom.bouncerStatus.hidden = true;
        dom.bouncerStatus.textContent = "";
      }
      if (dom.bouncerGate) {
        dom.bouncerGate.hidden = false;
      }
    },

    closeGate: function () {
      this.stopLockoutTimer();
      this.wrongAttempts = 0;
      this.lockoutSeconds = 0;
      this.saveCleared(true);
      if (dom.bouncerGate) {
        dom.bouncerGate.hidden = true;
      }
    },

    pickRejectionLine: function () {
      const pool = this.REJECTION_LINES;
      const candidates = this.lastRejectionLine
        ? pool.filter(function (l) { return l !== BOUNCER.lastRejectionLine; })
        : pool;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      this.lastRejectionLine = chosen;
      return chosen;
    },

    startLockout: function () {
      this.stopLockoutTimer();
      this.lockoutSeconds = 15;

      if (dom.bouncerInput) {
        dom.bouncerInput.disabled = true;
      }
      if (dom.bouncerSubmitBtn) {
        dom.bouncerSubmitBtn.disabled = true;
      }
      if (dom.bouncerLockoutTimer) {
        dom.bouncerLockoutTimer.hidden = false;
        dom.bouncerLockoutTimer.textContent = "LOCKED OUT: 15s remaining";
      }

      const self = this;
      this.lockoutTimer = setInterval(function () {
        self.lockoutSeconds -= 1;
        if (self.lockoutSeconds <= 0) {
          self.stopLockoutTimer();
          self.wrongAttempts = 0;
          if (dom.bouncerInput) {
            dom.bouncerInput.disabled = false;
          }
          if (dom.bouncerSubmitBtn) {
            dom.bouncerSubmitBtn.disabled = false;
          }
          if (dom.bouncerLockoutTimer) {
            dom.bouncerLockoutTimer.hidden = true;
          }
          if (dom.bouncerStatus) {
            dom.bouncerStatus.hidden = false;
            dom.bouncerStatus.textContent = "Lockout lifted. Give it another shot, rookie!";
          }
          return;
        }
        if (dom.bouncerLockoutTimer) {
          dom.bouncerLockoutTimer.textContent =
            "LOCKED OUT: " + self.lockoutSeconds + "s remaining";
        }
      }, 1000);
    },

    submitAnswer: function (rawAnswer) {
      if (this.lockoutSeconds > 0) {
        return false;
      }
      const cleaned = String(rawAnswer || "").trim().toLowerCase();
      const isCorrect = this.ACCEPTED_ANSWERS.indexOf(cleaned) !== -1;

      if (isCorrect) {
        this.closeGate();
        MASCOT.setMood("HAPPY");
        MASCOT.say("Spot on! Step past the crimson rope, high roller—the tables are hot!", {
          bypassCooldown: true
        });
        return true;
      }

      this.wrongAttempts += 1;
      const rejection = this.pickRejectionLine();
      MASCOT.setMood("ANNOYED");
      MASCOT.say(rejection, { bypassCooldown: true });

      if (dom.bouncerStatus) {
        dom.bouncerStatus.hidden = false;
        dom.bouncerStatus.textContent =
          rejection + " (" + this.wrongAttempts + "/3 strikes)";
      }

      if (this.wrongAttempts >= 3) {
        this.startLockout();
      }
      return false;
    }
  };

  window.BOUNCER = BOUNCER;

  // ==================== 6G. ROAST MY FORM (DROP 8/8) ====================

  const FORM_ROAST = {
    validateSignup: function (rawName, rawRollId, rawEmail, rawStack) {
      const name = String(rawName || "").trim();
      const rollId = String(rawRollId || "").trim();
      const email = String(rawEmail || "").trim();
      const stackNum = Number(String(rawStack === undefined || rawStack === null ? "" : rawStack).trim());

      // Rule 1: Empty Name
      if (!name) {
        return {
          ok: false,
          message: "Blank name? Even a ghost uses a handle before hitting the tables. Type your display name."
        };
      }

      // Rule 2: Name Too Short / Too Long
      if (name.length < 2 || name.length > 24) {
        return {
          ok: false,
          message: "A 1-letter name looks like a typo, and a novel won't fit on a VIP chip. Keep your name between 2 and 24 characters."
        };
      }

      // Rule 3: Invalid Roll / Player ID Format
      if (!/^[A-Za-z0-9_-]{3,16}$/.test(rollId)) {
        return {
          ok: false,
          message: "That Roll/ID looks like you sneezed on the keyboard. Use 3–16 letters, numbers, hyphens, or underscores (e.g., CSE2026-07)."
        };
      }

      // Rule 4: Invalid / Missing College Email Format
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return {
          ok: false,
          message: "That doesn't look like a valid email—it looks like a typo in disguise. Try something like name@college.edu."
        };
      }

      // Rule 5: Starting Chips Out of Range (25–10,000)
      if (!Number.isInteger(stackNum) || stackNum < 25 || stackNum > 10000) {
        return {
          ok: false,
          message: "That number is wilder than a bad Blackjack split. Enter a whole number between 25 and 10,000."
        };
      }

      return {
        ok: true,
        name: name,
        rollId: rollId,
        email: email,
        stack: stackNum
      };
    }
  };

  window.FORM_ROAST = FORM_ROAST;

  // ==================== 7. RENDER ====================

  const dom = {
    viewLanding: document.getElementById("view-landing"),
    viewArena: document.getElementById("view-arena"),
    stagePortal: document.getElementById("stage-portal"),
    stageTable: document.getElementById("stage-table"),
    stageLearn: document.getElementById("stage-learn"),
    stageLeaderboard: document.getElementById("stage-leaderboard"),
    stageStats: document.getElementById("stage-stats"),
    stageFeedback: document.getElementById("feedback-section"),
    stageInterview: document.getElementById("stage-interview"),
    orbitalLoader: document.getElementById("orbital-loader"),
    orbitalStatusText: document.getElementById("orbital-status-text"),

    landingBrandBtn: document.getElementById("landing-brand-btn"),
    arenaBrandBtn: document.getElementById("arena-brand-btn"),
    landingPlayerSwitcher: document.getElementById("landing-player-switcher"),
    landingAvatarStack: document.getElementById("landing-avatar-stack"),
    openSignupLandingBtn: document.getElementById("open-signup-landing-btn"),
    openSignupArenaBtn: document.getElementById("open-signup-arena-btn"),
    heroPlayNowBtn: document.getElementById("hero-play-now-btn"),
    heroShowcaseVideo: document.getElementById("hero-showcase-video"),
    bgVideo1999: document.getElementById("bg-video-1999"),
    showcaseVideoToggle: document.getElementById("showcase-video-toggle"),
    portalLearnEdge: document.getElementById("portal-learn-edge"),
    portalPlayEdge: document.getElementById("portal-play-edge"),
    portalEnterArenaBtn: document.getElementById("portal-enter-arena-btn"),
    portalPlayerStrip: document.getElementById("portal-player-strip"),
    learnGotoTableBtn: document.getElementById("learn-goto-table-btn"),

    arenaPlayerAvatar: document.getElementById("arena-player-avatar"),
    headerPlayerName: document.getElementById("header-player-name"),
    headerPlayerChips: document.getElementById("header-player-chips"),
    headerPlayerTable: document.getElementById("header-player-table"),
    playerSwitcher: document.getElementById("player-switcher"),
    resetDemoBtn: document.getElementById("reset-demo-btn"),

    signupModal: document.getElementById("signup-modal"),
    closeSignupBtn: document.getElementById("close-signup-btn"),
    signupForm: document.getElementById("signup-form"),
    signupName: document.getElementById("signup-name"),
    signupRoll: document.getElementById("signup-roll"),
    signupEmail: document.getElementById("signup-email"),
    signupStack: document.getElementById("signup-stack"),
    signupSubmitBtn: document.getElementById("signup-submit-btn"),
    signupFeedback: document.getElementById("signup-feedback"),

    quickFindBtn: document.getElementById("quick-find-btn"),
    searchModal: document.getElementById("search-modal"),
    closeSearchBtn: document.getElementById("close-search-btn"),
    quickSearchInput: document.getElementById("quick-search-input"),
    quickSearchResults: document.getElementById("quick-search-results"),

    tableFeedback: document.getElementById("table-feedback"),
    tablesList: document.getElementById("tables-list"),
    tableRosterCount: document.getElementById("table-roster-count"),
    tablePlayersList: document.getElementById("table-players-list"),
    feltSeatedPods: document.getElementById("felt-seated-pods"),
    feltCurrentBet: document.getElementById("felt-current-bet"),
    activeTableBadge: document.getElementById("active-table-badge"),
    noTableState: document.getElementById("no-table-state"),
    activeGameContainer: document.getElementById("active-game-container"),
    activeTableRules: document.getElementById("active-table-rules"),
    activeTableMinBet: document.getElementById("active-table-min-bet"),
    betSlider: document.getElementById("bet-slider"),
    betAmountInput: document.getElementById("bet-amount"),
    quickBetButtons: document.querySelectorAll("[data-quick-bet]"),
    betFeedback: document.getElementById("bet-feedback"),

    gameStages: {
      "high-low-dice": document.getElementById("game-high-low-dice"),
      "coin-flip": document.getElementById("game-coin-flip"),
      "mini-blackjack": document.getElementById("game-mini-blackjack")
    },
    actionGroups: {
      "high-low-dice": document.getElementById("actions-high-low-dice"),
      "coin-flip": document.getElementById("actions-coin-flip"),
      "mini-blackjack": document.getElementById("actions-mini-blackjack")
    },

    rollDiceBtn: document.getElementById("roll-dice-btn"),
    diceClearBtn: document.getElementById("dice-clear-btn"),
    diceDisplay: document.getElementById("dice-display"),
    die1Value: document.getElementById("die-1-value"),
    die2Value: document.getElementById("die-2-value"),
    diceSumValue: document.getElementById("dice-sum-value"),
    diceOutcomeText: document.getElementById("dice-outcome-text"),

    flipCoinBtn: document.getElementById("flip-coin-btn"),
    coinClearBtn: document.getElementById("coin-clear-btn"),
    coinDisplay: document.getElementById("coin-display"),
    coinResultValue: document.getElementById("coin-result-value"),
    coinOutcomeText: document.getElementById("coin-outcome-text"),

    dealerScore: document.getElementById("dealer-score"),
    dealerCards: document.getElementById("dealer-cards"),
    playerScore: document.getElementById("player-score"),
    playerCards: document.getElementById("player-cards"),
    bjDealBtn: document.getElementById("bj-deal-btn"),
    bjHitBtn: document.getElementById("bj-hit-btn"),
    bjStandBtn: document.getElementById("bj-stand-btn"),
    bjClearBtn: document.getElementById("bj-clear-btn"),
    bjDisplay: document.getElementById("bj-display"),
    bjOutcomeText: document.getElementById("bj-outcome-text"),

    activityEmpty: document.getElementById("activity-empty"),
    activityList: document.getElementById("activity-list"),
    tableChatList: document.getElementById("table-chat-list"),
    tableChatForm: document.getElementById("table-chat-form"),
    tableChatInput: document.getElementById("table-chat-input"),
    leaveTableSidebarBtn: document.getElementById("leave-table-sidebar-btn"),

    leaderboardCount: document.getElementById("leaderboard-count"),
    leaderboardBody: document.getElementById("leaderboard-body"),
    statsCardsGrid: document.getElementById("stats-cards-grid"),

    mascotWidget: document.getElementById("mascot-widget"),
    mascot3dStage: document.getElementById("mascot-3d-stage"),
    mascot3dRig: document.getElementById("mascot-3d-rig"),
    mascotMoodBadge: document.getElementById("mascot-mood-badge"),
    mascotNameplateLabel: document.getElementById("mascot-nameplate-label"),
    mascotWinbackGlint: document.getElementById("mascot-winback-glint"),
    mascotInterviewBtn: document.getElementById("mascot-interview-btn"),
    mascotCeoBadge: document.getElementById("mascot-ceo-badge"),
    vanceCeoCrown: document.getElementById("vance-ceo-crown"),
    mascotBubble: document.getElementById("mascot-bubble"),

    hudCandidate: document.getElementById("hud-candidate"),
    hudInterviewer: document.getElementById("hud-interviewer"),
    hudVanceState: document.getElementById("hud-vance-state"),
    vanceSweatDrop: document.getElementById("vance-sweat-drop"),
    confidenceValue: document.getElementById("confidence-value"),
    confidenceBar: document.getElementById("confidence-bar"),
    patienceValue: document.getElementById("patience-value"),
    patienceBar: document.getElementById("patience-bar"),
    interviewRoundBadge: document.getElementById("interview-round-badge"),
    interviewTimerRing: document.getElementById("interview-timer-ring"),
    interviewTimerValue: document.getElementById("interview-timer-value"),
    interviewComboBadge: document.getElementById("interview-combo-badge"),
    interviewRecordBadge: document.getElementById("interview-record-badge"),
    interviewActiveStage: document.getElementById("interview-active-stage"),
    interviewQuestionBox: document.getElementById("interview-question-box"),
    interviewQuestionText: document.getElementById("interview-question-text"),
    interviewReactionBanner: document.getElementById("interview-reaction-banner"),
    interviewSuperBtn: document.getElementById("interview-super-btn"),
    interviewRepliesList: document.getElementById("interview-replies-list"),
    interviewOutcomeCard: document.getElementById("interview-outcome-card"),
    interviewOutcomeBadge: document.getElementById("interview-outcome-badge"),
    interviewOutcomeTitle: document.getElementById("interview-outcome-title"),
    interviewOutcomeDesc: document.getElementById("interview-outcome-desc"),
    interviewConfetti: document.getElementById("interview-confetti"),
    interviewRematchBtn: document.getElementById("interview-rematch-btn"),

    feedbackCountBadge: document.getElementById("feedback-count-badge"),
    feedbackAvgScore: document.getElementById("feedback-avg-score"),
    feedbackStarFill: document.getElementById("feedback-star-fill"),
    feedbackMeterBar: document.getElementById("feedback-meter-bar"),
    feedbackMoodSyncText: document.getElementById("feedback-mood-sync-text"),
    feedbackAddForm: document.getElementById("feedback-add-form"),
    feedbackRatingInput: document.getElementById("feedback-rating-input"),
    feedbackCommentInput: document.getElementById("feedback-comment-input"),
    feedbackLedgerGrid: document.getElementById("feedback-ledger-grid"),

    triggerTakeoverBtn: document.getElementById("trigger-takeover-btn"),
    retestBouncerBtn: document.getElementById("retest-bouncer-btn"),
    bouncerGate: document.getElementById("bouncer-gate"),
    bouncerForm: document.getElementById("bouncer-form"),
    bouncerInput: document.getElementById("bouncer-input"),
    bouncerSubmitBtn: document.getElementById("bouncer-submit-btn"),
    bouncerHintBtn: document.getElementById("bouncer-hint-btn"),
    bouncerHintText: document.getElementById("bouncer-hint-text"),
    bouncerLockoutTimer: document.getElementById("bouncer-lockout-timer"),
    bouncerStatus: document.getElementById("bouncer-status"),
    takeoverBanner: document.getElementById("takeover-banner"),
    mascotCage: document.getElementById("mascot-cage"),
    cageLockBtn: document.getElementById("cage-lock-btn"),
    cageLockClicks: document.getElementById("cage-lock-clicks")
  };

  function formatChips(amount) {
    return Number(amount).toLocaleString("en-US");
  }

  function renderFeedbackElement(element, feedback) {
    if (!element) {
      return;
    }
    element.classList.remove("is-error", "is-success");
    if (!feedback || !feedback.message) {
      element.textContent = "";
      element.hidden = true;
      return;
    }
    element.textContent = feedback.message;
    element.hidden = false;
    if (feedback.type === "error") {
      element.classList.add("is-error");
    } else if (feedback.type === "success") {
      element.classList.add("is-success");
    }
  }

  function setActiveView(viewName) {
    if (uiState.view === "interview" && viewName !== "interview") {
      INTERVIEW.stopTimers();
    }
    uiState.view = viewName;
    if (document.body) {
      document.body.classList.remove("theme-landing", "theme-arena");
      document.body.classList.add(viewName === "landing" ? "theme-landing" : "theme-arena");
    }
    if (viewName === "interview") {
      INTERVIEW.startMatch();
    } else if (viewName === "feedback") {
      FEEDBACK.render();
      FEEDBACK.syncMoodFromLedger();
    }
    renderAll();
  }

  function showOrbitalLoader(onComplete) {
    uiState.orbitalTimers.forEach(function (id) {
      clearTimeout(id);
    });
    uiState.orbitalTimers = [];

    if (!dom.orbitalLoader || !dom.orbitalStatusText) {
      if (typeof onComplete === "function") {
        onComplete();
      }
      return;
    }

    dom.orbitalStatusText.textContent = "SHUFFLING THE DECK";
    dom.orbitalLoader.hidden = false;

    uiState.orbitalTimers.push(
      setTimeout(function () {
        dom.orbitalStatusText.textContent = "FINDING YOUR TABLE";
      }, 600)
    );

    uiState.orbitalTimers.push(
      setTimeout(function () {
        dom.orbitalStatusText.textContent = "DEALING YOU IN";
      }, 1200)
    );

    uiState.orbitalTimers.push(
      setTimeout(function () {
        dom.orbitalLoader.hidden = true;
        if (typeof onComplete === "function") {
          onComplete();
        }
      }, 1800)
    );
  }

  function renderViews() {
    const isLanding = uiState.view === "landing";
    if (dom.viewLanding) {
      dom.viewLanding.hidden = !isLanding;
    }
    if (dom.viewArena) {
      dom.viewArena.hidden = isLanding;
    }
    if (dom.stagePortal) {
      dom.stagePortal.hidden = uiState.view !== "portal";
    }
    if (dom.stageTable) {
      dom.stageTable.hidden = uiState.view !== "table";
    }
    if (dom.stageLearn) {
      dom.stageLearn.hidden = uiState.view !== "learn";
    }
    if (dom.stageLeaderboard) {
      dom.stageLeaderboard.hidden = uiState.view !== "leaderboard";
    }
    if (dom.stageStats) {
      dom.stageStats.hidden = uiState.view !== "stats";
    }
    if (dom.stageFeedback) {
      dom.stageFeedback.hidden = uiState.view !== "feedback";
    }
    if (dom.stageInterview) {
      dom.stageInterview.hidden = uiState.view !== "interview";
    }

    document.querySelectorAll("[data-nav-view]").forEach(function (btn) {
      const target = btn.getAttribute("data-nav-view");
      btn.classList.toggle("is-active", target === uiState.view);
    });
  }

  function populateSwitcher(selectEl, activePlayer) {
    if (!selectEl) {
      return;
    }
    selectEl.textContent = "";
    state.players.forEach(function (player) {
      const option = document.createElement("option");
      option.value = player.id;
      option.textContent =
        player.name + " (" + player.rollId + ") — " + formatChips(player.chips);
      if (activePlayer && player.id === activePlayer.id) {
        option.selected = true;
      }
      selectEl.appendChild(option);
    });
  }

  function renderHeaderAndLanding(activePlayer) {
    if (!activePlayer) {
      dom.headerPlayerName.textContent = "None";
      dom.headerPlayerChips.textContent = "0 chips";
      dom.headerPlayerTable.textContent = "Lobby";
      if (dom.arenaPlayerAvatar) {
        dom.arenaPlayerAvatar.textContent = "FC";
      }
    } else {
      const table = activePlayer.tableId ? getTableById(activePlayer.tableId) : null;
      dom.headerPlayerName.textContent = activePlayer.name + " (" + activePlayer.rollId + ")";
      dom.headerPlayerChips.textContent = formatChips(activePlayer.chips) + " chips";
      dom.headerPlayerTable.textContent = table ? table.name : "Lobby";
      if (dom.arenaPlayerAvatar) {
        dom.arenaPlayerAvatar.textContent = getInitials(activePlayer.name);
      }
    }

    populateSwitcher(dom.playerSwitcher, activePlayer);
    populateSwitcher(dom.landingPlayerSwitcher, activePlayer);

    if (dom.landingAvatarStack) {
      dom.landingAvatarStack.textContent = "";
      state.players.slice(0, 4).forEach(function (p) {
        const span = document.createElement("span");
        span.className = "stack-avatar";
        span.textContent = getInitials(p.name);
        dom.landingAvatarStack.appendChild(span);
      });
    }

    if (dom.portalPlayerStrip) {
      dom.portalPlayerStrip.textContent = "";
      state.players.forEach(function (p) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "player-strip-pill" + (activePlayer && p.id === activePlayer.id ? " is-active" : "");
        btn.setAttribute("data-switch-player", p.id);

        const av = document.createElement("span");
        av.className = "player-avatar-badge";
        av.textContent = getInitials(p.name);

        const nm = document.createElement("span");
        nm.textContent = p.name;

        const ch = document.createElement("span");
        ch.className = "strip-chips";
        ch.textContent = formatChips(p.chips);

        btn.appendChild(av);
        btn.appendChild(nm);
        btn.appendChild(ch);
        dom.portalPlayerStrip.appendChild(btn);
      });
    }
  }

  function renderTables(activePlayer) {
    renderFeedbackElement(dom.tableFeedback, uiFeedback.table);
    dom.tablesList.textContent = "";

    TABLES.forEach(function (table) {
      const occupants = getTableOccupants(table.id);
      const occupiedCount = occupants.length;
      const status = getTableStatus(occupiedCount, table.maxSeats);
      const isPlayerHere = Boolean(activePlayer && activePlayer.tableId === table.id);
      const isFull = status === "Full";

      const card = document.createElement("article");
      card.className = "table-tab-card" + (isPlayerHere ? " is-joined" : "");
      card.setAttribute("data-table-id", table.id);

      const info = document.createElement("div");
      info.className = "table-tab-info";

      const title = document.createElement("h3");
      title.textContent = table.icon + " " + table.name;

      const meta = document.createElement("div");
      meta.className = "table-tab-meta";

      const seatsSpan = document.createElement("span");
      seatsSpan.textContent = occupiedCount + "/" + table.maxSeats + " Seats";

      const minSpan = document.createElement("span");
      minSpan.textContent = "Min " + formatChips(table.minBet);

      const statusBadge = document.createElement("span");
      statusBadge.className = "status-badge status-" + status.toLowerCase().replace(/\s+/g, "-");
      statusBadge.textContent = status;

      meta.appendChild(seatsSpan);
      meta.appendChild(minSpan);
      meta.appendChild(statusBadge);
      info.appendChild(title);
      info.appendChild(meta);

      const actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = "table-tab-btn " + (isPlayerHere ? "btn-leave" : "btn-join");
      actionBtn.setAttribute("data-join-table", table.id);

      if (isPlayerHere) {
        actionBtn.textContent = "Leave Table";
      } else if (isFull) {
        actionBtn.textContent = "Table Full";
        actionBtn.disabled = true;
      } else {
        actionBtn.textContent = "Join Table";
      }

      card.appendChild(info);
      card.appendChild(actionBtn);
      dom.tablesList.appendChild(card);
    });
  }

  function renderTableRosterAndPods(activePlayer, activeTable) {
    if (dom.tablePlayersList) {
      dom.tablePlayersList.textContent = "";
    }
    if (dom.feltSeatedPods) {
      dom.feltSeatedPods.textContent = "";
    }

    if (!activeTable) {
      if (dom.tableRosterCount) {
        dom.tableRosterCount.textContent = "0 seated";
      }
      return;
    }

    const occupants = getTableOccupants(activeTable.id);
    if (dom.tableRosterCount) {
      dom.tableRosterCount.textContent = occupants.length + "/" + activeTable.maxSeats + " seated";
    }

    occupants.forEach(function (p) {
      const isMe = Boolean(activePlayer && p.id === activePlayer.id);

      if (dom.tablePlayersList) {
        const li = document.createElement("li");
        li.className = "roster-item" + (isMe ? " is-me" : "");

        const left = document.createElement("div");
        left.className = "roster-left";

        const av = document.createElement("span");
        av.className = "player-avatar-badge";
        av.textContent = getInitials(p.name);

        const nm = document.createElement("span");
        nm.textContent = isMe ? p.name + " (You)" : p.name;

        const ch = document.createElement("span");
        ch.className = "roster-chips";
        ch.textContent = formatChips(p.chips);

        left.appendChild(av);
        left.appendChild(nm);
        li.appendChild(left);
        li.appendChild(ch);
        dom.tablePlayersList.appendChild(li);
      }

      if (dom.feltSeatedPods) {
        const pod = document.createElement("div");
        pod.className = "seat-pod" + (isMe ? " is-active-seat" : "");
        pod.textContent = getInitials(p.name) + " · " + p.name.split(" ")[0] + " (" + formatChips(p.chips) + ")";
        dom.feltSeatedPods.appendChild(pod);
      }
    });
  }

  function renderResultBanner(container, resultType) {
    container.classList.remove("is-win", "is-loss", "is-push");
    if (resultType === "win") {
      container.classList.add("is-win");
    } else if (resultType === "loss") {
      container.classList.add("is-loss");
    } else if (resultType === "push") {
      container.classList.add("is-push");
    }
  }

  function renderDiceStage(activePlayer) {
    const playerResults = state.lastResults[activePlayer.id];
    const lastDice = playerResults ? playerResults.dice : null;

    if (!lastDice) {
      dom.die1Value.textContent = "?";
      dom.die2Value.textContent = "?";
      dom.diceSumValue.textContent = "—";
      dom.diceOutcomeText.textContent = "Choose Under 7, Over 7, or Lucky 7 and roll!";
      renderResultBanner(dom.diceDisplay, "");
      return;
    }

    dom.die1Value.textContent = String(lastDice.die1);
    dom.die2Value.textContent = String(lastDice.die2);
    dom.diceSumValue.textContent = String(lastDice.sum);
    dom.diceOutcomeText.textContent = lastDice.outcomeText;
    renderResultBanner(dom.diceDisplay, lastDice.won ? "win" : "loss");
  }

  function renderCoinStage(activePlayer) {
    const playerResults = state.lastResults[activePlayer.id];
    const lastCoin = playerResults ? playerResults.coin : null;

    if (!lastCoin) {
      dom.coinResultValue.textContent = "?";
      dom.coinOutcomeText.textContent = "Pick Heads or Tails and flip for 2x!";
      renderResultBanner(dom.coinDisplay, "");
      return;
    }

    dom.coinResultValue.textContent = lastCoin.flipResult.toUpperCase();
    dom.coinOutcomeText.textContent = lastCoin.outcomeText;
    renderResultBanner(dom.coinDisplay, lastCoin.won ? "win" : "loss");
  }

  function renderBlackjackCards(listEl, hand, hideSecondCard) {
    listEl.textContent = "";
    hand.forEach(function (card, index) {
      const li = document.createElement("li");
      li.className = "felt-card-item";

      if (hideSecondCard && index === 1) {
        li.classList.add("is-hidden-card");
        li.textContent = "FEST";
      } else {
        const isRed = card.suit === "♥" || card.suit === "♦";
        li.classList.add(isRed ? "is-red" : "is-black");

        const top = document.createElement("span");
        top.className = "felt-card-top";
        top.textContent = card.rank + card.suit;

        const mid = document.createElement("span");
        mid.className = "felt-card-mid";
        mid.textContent = card.suit;

        li.appendChild(top);
        li.appendChild(mid);
      }

      listEl.appendChild(li);
    });
  }

  function renderBlackjackStage(activePlayer) {
    const round = state.blackjackRounds[activePlayer.id] || null;
    const isPlaying = Boolean(round && round.status === "playing");

    dom.bjDealBtn.disabled = isPlaying;
    dom.bjHitBtn.disabled = !isPlaying;
    dom.bjStandBtn.disabled = !isPlaying;

    if (!round) {
      dom.dealerScore.textContent = "—";
      dom.playerScore.textContent = "—";
      dom.dealerCards.textContent = "";
      dom.playerCards.textContent = "";
      dom.bjDisplay.hidden = true;
      return;
    }

    renderBlackjackCards(dom.dealerCards, round.dealerHand, isPlaying);
    renderBlackjackCards(dom.playerCards, round.playerHand, false);

    dom.playerScore.textContent = String(calculateBlackjackScore(round.playerHand));
    if (isPlaying) {
      const upCardScore = calculateBlackjackScore([round.dealerHand[0]]);
      dom.dealerScore.textContent = upCardScore + " + ?";
      dom.bjDisplay.hidden = true;
    } else {
      dom.dealerScore.textContent = String(calculateBlackjackScore(round.dealerHand));
      dom.bjDisplay.hidden = false;
      dom.bjOutcomeText.textContent = round.outcomeText;
      renderResultBanner(dom.bjDisplay, round.resultType);
    }
  }

  function renderActiveGamePanel(activePlayer) {
    const activeTable = activePlayer && activePlayer.tableId
      ? getTableById(activePlayer.tableId)
      : null;

    Object.keys(dom.gameStages).forEach(function (tableId) {
      dom.gameStages[tableId].hidden = !activeTable || activeTable.id !== tableId;
      if (dom.actionGroups[tableId]) {
        dom.actionGroups[tableId].hidden = !activeTable || activeTable.id !== tableId;
      }
    });

    renderTableRosterAndPods(activePlayer, activeTable);

    if (dom.leaveTableSidebarBtn) {
      dom.leaveTableSidebarBtn.disabled = !activeTable;
    }

    if (!activePlayer || !activeTable) {
      dom.activeTableBadge.textContent = "Not Seated";
      dom.noTableState.hidden = false;
      dom.activeGameContainer.hidden = true;
      return;
    }

    dom.activeTableBadge.textContent = activeTable.name;
    dom.noTableState.hidden = true;
    dom.activeGameContainer.hidden = false;
    dom.activeTableRules.textContent = activeTable.rules.join(" ");
    dom.activeTableMinBet.textContent = formatChips(activeTable.minBet);

    const lockBetControls =
      activeTable.id === "mini-blackjack" && hasActiveBlackjackHand(activePlayer.id);
    dom.betAmountInput.disabled = lockBetControls;
    if (dom.betSlider) {
      dom.betSlider.min = String(activeTable.minBet);
      dom.betSlider.max = String(Math.max(activeTable.minBet, activePlayer.chips));
      const numericVal = Number(dom.betAmountInput.value) || activeTable.minBet;
      dom.betSlider.value = String(Math.min(Math.max(numericVal, activeTable.minBet), Math.max(activeTable.minBet, activePlayer.chips)));
      dom.betSlider.disabled = lockBetControls;
    }
    if (dom.feltCurrentBet) {
      dom.feltCurrentBet.textContent = formatChips(Number(dom.betAmountInput.value) || 0);
    }

    dom.quickBetButtons.forEach(function (btn) {
      btn.disabled = lockBetControls;
    });

    renderFeedbackElement(
      dom.betFeedback,
      uiFeedback.betError ? { type: "error", message: uiFeedback.betError } : null
    );

    if (activeTable.id === "high-low-dice") {
      renderDiceStage(activePlayer);
    } else if (activeTable.id === "coin-flip") {
      renderCoinStage(activePlayer);
    } else if (activeTable.id === "mini-blackjack") {
      renderBlackjackStage(activePlayer);
    }
  }

  function renderRecentActivity() {
    dom.activityList.textContent = "";
    if (state.recentActivity.length === 0) {
      dom.activityEmpty.hidden = false;
      return;
    }

    dom.activityEmpty.hidden = true;
    state.recentActivity.forEach(function (item) {
      const li = document.createElement("li");
      li.className = "history-item";

      const top = document.createElement("div");
      top.className = "history-top";

      const title = document.createElement("strong");
      title.textContent = (item.icon || "🎰") + " " + item.playerName;

      const delta = document.createElement("span");
      if (item.net > 0) {
        delta.className = "delta-win";
        delta.textContent = "+" + formatChips(item.net);
      } else if (item.net < 0) {
        delta.className = "delta-loss";
        delta.textContent = "-" + formatChips(Math.abs(item.net));
      } else {
        delta.className = "delta-push";
        delta.textContent = "0 (Push)";
      }

      top.appendChild(title);
      top.appendChild(delta);

      const sub = document.createElement("div");
      sub.className = "history-sub";
      sub.textContent =
        item.tableName + " · Bet " + formatChips(item.bet) + " · " + item.summary + (item.time ? " (" + item.time + ")" : "");

      li.appendChild(top);
      li.appendChild(sub);
      dom.activityList.appendChild(li);
    });
  }

  function renderTableChat() {
    if (!dom.tableChatList) {
      return;
    }
    dom.tableChatList.textContent = "";
    state.tableChat.forEach(function (msg) {
      const li = document.createElement("li");
      li.className = "chat-msg";

      const authorSpan = document.createElement("span");
      authorSpan.className = "chat-author";
      authorSpan.textContent = msg.author + ":";

      const textNode = document.createTextNode(" " + msg.text);

      li.appendChild(authorSpan);
      li.appendChild(textNode);
      dom.tableChatList.appendChild(li);
    });
  }

  function renderLeaderboard(activePlayer) {
    const ranked = getSortedLeaderboard();
    dom.leaderboardCount.textContent = ranked.length + " players";
    dom.leaderboardBody.textContent = "";

    ranked.forEach(function (player, index) {
      const tr = document.createElement("tr");
      if (activePlayer && player.id === activePlayer.id) {
        tr.className = "is-active-player";
      }

      const rankTd = document.createElement("td");
      rankTd.textContent = "#" + (index + 1);

      const nameTd = document.createElement("td");
      nameTd.textContent = player.name;
      const rollSpan = document.createElement("span");
      rollSpan.className = "player-roll-sub";
      rollSpan.textContent = player.rollId;
      nameTd.appendChild(rollSpan);

      const chipsTd = document.createElement("td");
      chipsTd.textContent = formatChips(player.chips) + " chips";

      const tableTd = document.createElement("td");
      const table = player.tableId ? getTableById(player.tableId) : null;
      tableTd.textContent = table ? table.name : "Lobby";

      tr.appendChild(rankTd);
      tr.appendChild(nameTd);
      tr.appendChild(chipsTd);
      tr.appendChild(tableTd);
      dom.leaderboardBody.appendChild(tr);
    });
  }

  function renderStats() {
    if (!dom.statsCardsGrid) {
      return;
    }
    const totalChips = state.players.reduce(function (acc, p) { return acc + p.chips; }, 0);
    const seatedCount = state.players.filter(function (p) { return Boolean(p.tableId); }).length;
    const totalSeats = TABLES.reduce(function (acc, t) { return acc + t.maxSeats; }, 0);
    const topPlayer = getSortedLeaderboard()[0];

    const cards = [
      { label: "TOTAL CHIPS IN CIRCULATION", value: formatChips(totalChips), sub: "Across " + state.players.length + " registered players" },
      { label: "TABLE UTILIZATION", value: seatedCount + " / " + totalSeats, sub: "Seats occupied across 3 live tables" },
      { label: "TOP HIGH ROLLER", value: topPlayer ? topPlayer.name : "—", sub: topPlayer ? formatChips(topPlayer.chips) + " play-money chips" : "" }
    ];

    dom.statsCardsGrid.textContent = "";
    cards.forEach(function (c) {
      const div = document.createElement("div");
      div.className = "stat-panel-card";

      const lbl = document.createElement("span");
      lbl.textContent = c.label;

      const val = document.createElement("strong");
      val.textContent = c.value;

      const sub = document.createElement("span");
      sub.textContent = c.sub;

      div.appendChild(lbl);
      div.appendChild(val);
      div.appendChild(sub);
      dom.statsCardsGrid.appendChild(div);
    });
  }

  function renderAll() {
    const activePlayer = getActivePlayer();
    renderViews();
    renderFeedbackElement(dom.signupFeedback, uiFeedback.signup);
    renderHeaderAndLanding(activePlayer);
    renderTables(activePlayer);
    renderActiveGamePanel(activePlayer);
    renderRecentActivity();
    renderTableChat();
    renderLeaderboard(activePlayer);
    renderStats();
  }

  // ==================== 8. EVENTS & INIT ====================

  function syncBetInputToTableMin(player) {
    if (!player || !player.tableId) {
      dom.betAmountInput.value = "";
      return;
    }
    if (player.tableId === "mini-blackjack" && hasActiveBlackjackHand(player.id)) {
      dom.betAmountInput.value = String(state.blackjackRounds[player.id].bet);
      return;
    }
    const table = getTableById(player.tableId);
    dom.betAmountInput.value = table ? String(table.minBet) : "";
  }

  function openSignupModal() {
    if (dom.signupModal) {
      dom.signupModal.hidden = false;
      uiFeedback.signup = null;
      renderFeedbackElement(dom.signupFeedback, null);
      if (dom.signupName) {
        dom.signupName.focus();
      }
    }
  }

  function closeSignupModal() {
    if (dom.signupModal) {
      dom.signupModal.hidden = true;
    }
  }

  function renderQuickSearch(query) {
    if (!dom.quickSearchResults) {
      return;
    }
    const q = String(query || "").trim().toLowerCase();
    dom.quickSearchResults.textContent = "";

    TABLES.forEach(function (t) {
      if (!q || t.name.toLowerCase().includes(q)) {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "search-result-btn";
        btn.textContent = "Table: " + t.name + " (Min " + t.minBet + ")";
        btn.addEventListener("click", function () {
          dom.searchModal.hidden = true;
          const active = getActivePlayer();
          joinTable(active, t.id);
          syncBetInputToTableMin(active);
          showOrbitalLoader(function () {
            setActiveView("table");
          });
        });
        li.appendChild(btn);
        dom.quickSearchResults.appendChild(li);
      }
    });

    state.players.forEach(function (p) {
      if (!q || p.name.toLowerCase().includes(q) || p.rollId.toLowerCase().includes(q)) {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "search-result-btn";
        btn.textContent = "Player: " + p.name + " (" + p.rollId + ") — " + formatChips(p.chips) + " chips";
        btn.addEventListener("click", function () {
          dom.searchModal.hidden = true;
          switchActivePlayer(p.id);
          syncBetInputToTableMin(getActivePlayer());
          setActiveView("table");
        });
        li.appendChild(btn);
        dom.quickSearchResults.appendChild(li);
      }
    });
  }

  function launchIntoTableWithLoader(tableId) {
    const activePlayer = getActivePlayer();
    if (tableId && activePlayer && activePlayer.tableId !== tableId) {
      const res = joinTable(activePlayer, tableId);
      if (!res.ok) {
        uiFeedback.table = { type: "error", message: res.message };
      }
    }
    syncBetInputToTableMin(getActivePlayer());
    showOrbitalLoader(function () {
      setActiveView("table");
    });
  }

  function bindEvents() {
    // View navigation
    document.querySelectorAll("[data-nav-view]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const targetView = btn.getAttribute("data-nav-view");
        setActiveView(targetView);
      });
    });

    if (dom.landingBrandBtn) {
      dom.landingBrandBtn.addEventListener("click", function () {
        setActiveView("landing");
      });
    }

    if (dom.arenaBrandBtn) {
      dom.arenaBrandBtn.addEventListener("click", function () {
        setActiveView("landing");
      });
    }

    if (dom.heroPlayNowBtn) {
      dom.heroPlayNowBtn.addEventListener("click", function () {
        setActiveView("portal");
      });
    }

    if (dom.showcaseVideoToggle && dom.heroShowcaseVideo) {
      dom.showcaseVideoToggle.addEventListener("click", function () {
        const videos = [dom.heroShowcaseVideo, dom.bgVideo1999].filter(Boolean);
        if (dom.heroShowcaseVideo.paused) {
          videos.forEach(function (v) {
            const playPromise = v.play();
            if (playPromise && typeof playPromise.catch === "function") {
              playPromise.catch(function () {});
            }
          });
          dom.showcaseVideoToggle.textContent = "Pause";
          dom.showcaseVideoToggle.setAttribute("aria-label", "Pause background reel");
        } else {
          videos.forEach(function (v) {
            v.pause();
          });
          dom.showcaseVideoToggle.textContent = "Play";
          dom.showcaseVideoToggle.setAttribute("aria-label", "Play background reel");
        }
      });
    }

    if (dom.portalLearnEdge) {
      dom.portalLearnEdge.addEventListener("click", function () {
        setActiveView("learn");
      });
    }

    if (dom.portalPlayEdge) {
      dom.portalPlayEdge.addEventListener("click", function () {
        showOrbitalLoader(function () {
          setActiveView("table");
        });
      });
    }

    if (dom.portalEnterArenaBtn) {
      dom.portalEnterArenaBtn.addEventListener("click", function () {
        showOrbitalLoader(function () {
          setActiveView("table");
        });
      });
    }

    if (dom.learnGotoTableBtn) {
      dom.learnGotoTableBtn.addEventListener("click", function () {
        showOrbitalLoader(function () {
          setActiveView("table");
        });
      });
    }

    // Landing preview cards
    document.querySelectorAll("[data-launch-table]").forEach(function (el) {
      el.addEventListener("click", function (event) {
        if (event.target.closest("[data-launch-table]") !== el) {
          return;
        }
        const tableId = el.getAttribute("data-launch-table");
        launchIntoTableWithLoader(tableId);
      });
    });

    // Portal player strip switching
    if (dom.portalPlayerStrip) {
      dom.portalPlayerStrip.addEventListener("click", function (event) {
        const btn = event.target.closest("[data-switch-player]");
        if (!btn) {
          return;
        }
        switchActivePlayer(btn.getAttribute("data-switch-player"));
        syncBetInputToTableMin(getActivePlayer());
        renderAll();
      });
    }

    // Modals (Sign-Up & Quick Find)
    if (dom.openSignupLandingBtn) {
      dom.openSignupLandingBtn.addEventListener("click", openSignupModal);
    }
    if (dom.openSignupArenaBtn) {
      dom.openSignupArenaBtn.addEventListener("click", openSignupModal);
    }
    if (dom.closeSignupBtn) {
      dom.closeSignupBtn.addEventListener("click", closeSignupModal);
    }
    if (dom.signupModal) {
      dom.signupModal.addEventListener("click", function (event) {
        if (event.target === dom.signupModal) {
          closeSignupModal();
        }
      });
    }

    if (dom.quickFindBtn && dom.searchModal) {
      dom.quickFindBtn.addEventListener("click", function () {
        dom.searchModal.hidden = false;
        renderQuickSearch("");
        if (dom.quickSearchInput) {
          dom.quickSearchInput.value = "";
          dom.quickSearchInput.focus();
        }
      });
    }
    if (dom.closeSearchBtn && dom.searchModal) {
      dom.closeSearchBtn.addEventListener("click", function () {
        dom.searchModal.hidden = true;
      });
    }
    if (dom.quickSearchInput) {
      dom.quickSearchInput.addEventListener("input", function (event) {
        renderQuickSearch(event.target.value);
      });
    }

    // Sign-Up submit (Drop 8/8: Roast My Form + SMUG mood)
    dom.signupForm.addEventListener("submit", function (event) {
      event.preventDefault();
      const roastCheck = FORM_ROAST.validateSignup(
        dom.signupName ? dom.signupName.value : "",
        dom.signupRoll ? dom.signupRoll.value : "",
        dom.signupEmail ? dom.signupEmail.value : "",
        dom.signupStack ? dom.signupStack.value : "1000"
      );

      if (!roastCheck.ok) {
        uiFeedback.signup = { type: "error", message: roastCheck.message };
        MASCOT.setMood("SMUG");
        MASCOT.say(roastCheck.message, { bypassCooldown: true });
        renderAll();
        return;
      }

      const result = signUpPlayer(roastCheck.name, roastCheck.rollId, roastCheck.stack);
      uiFeedback.signup = {
        type: result.ok ? "success" : "error",
        message: result.message
      };

      if (result.ok) {
        dom.signupForm.reset();
        if (dom.signupStack) {
          dom.signupStack.value = "1000";
        }
        uiFeedback.table = null;
        uiFeedback.betError = "";
        syncBetInputToTableMin(result.player);
        closeSignupModal();
        MASCOT.resetRunaway();
        MASCOT.setMood("HAPPY");
        MASCOT.say("Clean inputs, sharp instincts—now that's how a real high roller enters the floor!", {
          bypassCooldown: true
        });
      } else {
        MASCOT.setMood("SMUG");
        MASCOT.say(result.message, { bypassCooldown: true });
      }

      renderAll();
    });

    function handleSwitcherChange(event) {
      switchActivePlayer(event.target.value);
      uiFeedback.signup = null;
      syncBetInputToTableMin(getActivePlayer());
      renderAll();
    }

    dom.playerSwitcher.addEventListener("change", handleSwitcherChange);
    if (dom.landingPlayerSwitcher) {
      dom.landingPlayerSwitcher.addEventListener("change", handleSwitcherChange);
    }

    dom.resetDemoBtn.addEventListener("click", function () {
      resetDemoData();
      FEEDBACK.resetExtras();
      FEEDBACK.render();
      MASCOT.resetRunaway();
      syncBetInputToTableMin(getActivePlayer());
      renderAll();
    });

    // Join / Leave tables
    dom.tablesList.addEventListener("click", function (event) {
      const btn = event.target.closest("[data-join-table]");
      if (!btn) {
        return;
      }

      const tableId = btn.getAttribute("data-join-table");
      const activePlayer = getActivePlayer();
      const result = joinTable(activePlayer, tableId);

      uiFeedback.table = {
        type: result.ok ? "success" : "error",
        message: result.message
      };

      if (result.ok) {
        syncBetInputToTableMin(activePlayer);
        if (result.joined && uiState.view === "table") {
          showOrbitalLoader(function () {
            renderAll();
          });
          return;
        }
      }

      renderAll();
    });

    if (dom.leaveTableSidebarBtn) {
      dom.leaveTableSidebarBtn.addEventListener("click", function () {
        const activePlayer = getActivePlayer();
        const result = leaveCurrentTable(activePlayer);
        uiFeedback.table = {
          type: result.ok ? "success" : "error",
          message: result.message
        };
        if (result.ok) {
          syncBetInputToTableMin(activePlayer);
        }
        renderAll();
      });
    }

    // Quick-bet & slider controls
    dom.quickBetButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        const activePlayer = getActivePlayer();
        const activeTable = activePlayer && activePlayer.tableId
          ? getTableById(activePlayer.tableId)
          : null;
        if (!activePlayer || !activeTable) {
          return;
        }

        const quickType = btn.getAttribute("data-quick-bet");
        if (quickType === "min") {
          dom.betAmountInput.value = String(activeTable.minBet);
        } else if (quickType === "all-in") {
          dom.betAmountInput.value = String(activePlayer.chips);
        } else {
          dom.betAmountInput.value = quickType;
        }

        uiFeedback.betError = "";
        renderActiveGamePanel(activePlayer);
      });
    });

    if (dom.betSlider) {
      dom.betSlider.addEventListener("input", function (event) {
        dom.betAmountInput.value = event.target.value;
        if (dom.feltCurrentBet) {
          dom.feltCurrentBet.textContent = formatChips(Number(event.target.value) || 0);
        }
        uiFeedback.betError = "";
        renderFeedbackElement(dom.betFeedback, null);
      });
    }

    dom.betAmountInput.addEventListener("input", function () {
      if (dom.feltCurrentBet) {
        dom.feltCurrentBet.textContent = formatChips(Number(dom.betAmountInput.value) || 0);
      }
      if (uiFeedback.betError) {
        uiFeedback.betError = "";
        renderFeedbackElement(dom.betFeedback, null);
      }
    });

    function clearBetToMin() {
      const activePlayer = getActivePlayer();
      const activeTable = activePlayer ? getTableById(activePlayer.tableId) : null;
      if (activeTable && !hasActiveBlackjackHand(activePlayer.id)) {
        dom.betAmountInput.value = String(activeTable.minBet);
        uiFeedback.betError = "";
        renderActiveGamePanel(activePlayer);
      }
    }

    if (dom.diceClearBtn) {
      dom.diceClearBtn.addEventListener("click", clearBetToMin);
    }
    if (dom.coinClearBtn) {
      dom.coinClearBtn.addEventListener("click", clearBetToMin);
    }
    if (dom.bjClearBtn) {
      dom.bjClearBtn.addEventListener("click", clearBetToMin);
    }

    // Game actions
    dom.rollDiceBtn.addEventListener("click", function () {
      const activePlayer = getActivePlayer();
      const table = activePlayer ? getTableById(activePlayer.tableId) : null;
      if (!activePlayer || !table || table.id !== "high-low-dice") {
        return;
      }

      const selected = document.querySelector('input[name="dice-choice"]:checked');
      const choice = selected ? selected.value : "";
      const result = playHighLowDice(activePlayer, table, dom.betAmountInput.value, choice);
      uiFeedback.betError = result.ok ? "" : result.message;
      renderAll();
    });

    dom.flipCoinBtn.addEventListener("click", function () {
      const activePlayer = getActivePlayer();
      const table = activePlayer ? getTableById(activePlayer.tableId) : null;
      if (!activePlayer || !table || table.id !== "coin-flip") {
        return;
      }

      const selected = document.querySelector('input[name="coin-choice"]:checked');
      const choice = selected ? selected.value : "";
      const result = playCoinFlip(activePlayer, table, dom.betAmountInput.value, choice);
      uiFeedback.betError = result.ok ? "" : result.message;
      renderAll();
    });

    dom.bjDealBtn.addEventListener("click", function () {
      const activePlayer = getActivePlayer();
      const table = activePlayer ? getTableById(activePlayer.tableId) : null;
      if (!activePlayer || !table || table.id !== "mini-blackjack") {
        return;
      }

      const result = dealBlackjack(activePlayer, table, dom.betAmountInput.value);
      uiFeedback.betError = result.ok ? "" : result.message;
      renderAll();
    });

    dom.bjHitBtn.addEventListener("click", function () {
      const activePlayer = getActivePlayer();
      const table = activePlayer ? getTableById(activePlayer.tableId) : null;
      if (!activePlayer || !table || table.id !== "mini-blackjack") {
        return;
      }

      const result = hitBlackjack(activePlayer, table);
      uiFeedback.betError = result.ok ? "" : result.message;
      renderAll();
    });

    dom.bjStandBtn.addEventListener("click", function () {
      const activePlayer = getActivePlayer();
      const table = activePlayer ? getTableById(activePlayer.tableId) : null;
      if (!activePlayer || !table || table.id !== "mini-blackjack") {
        return;
      }

      const result = standBlackjack(activePlayer, table);
      uiFeedback.betError = result.ok ? "" : result.message;
      renderAll();
    });

    // Live Table Chat
    if (dom.tableChatForm) {
      dom.tableChatForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const activePlayer = getActivePlayer();
        const msg = dom.tableChatInput ? dom.tableChatInput.value : "";
        if (!msg.trim()) {
          return;
        }
        addChatMessage(activePlayer ? activePlayer.name : "Guest", msg);
        dom.tableChatInput.value = "";
        renderTableChat();
      });
    }

    // --- Mascot: Runaway CTA (mouseenter only — keyboard Tab/Enter never blocked) ---
    if (dom.signupSubmitBtn) {
      dom.signupSubmitBtn.addEventListener("mouseenter", function () {
        MASCOT.handleRunawayHover(dom.signupSubmitBtn);
      });
    }

    // --- Drop 3/8: Interview Showdown Events ---
    if (dom.mascotInterviewBtn) {
      dom.mascotInterviewBtn.addEventListener("click", function () {
        setActiveView("interview");
      });
    }

    document.querySelectorAll("[data-difficulty]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        INTERVIEW.setDifficulty(btn.getAttribute("data-difficulty"));
      });
    });

    if (dom.interviewQuestionBox) {
      dom.interviewQuestionBox.addEventListener("click", function () {
        INTERVIEW.completeTypewriter();
      });
    }

    if (dom.interviewSuperBtn) {
      dom.interviewSuperBtn.addEventListener("click", function () {
        INTERVIEW.triggerSuperMove();
      });
    }

    if (dom.interviewRematchBtn) {
      dom.interviewRematchBtn.addEventListener("click", function () {
        INTERVIEW.startMatch();
      });
    }

    // --- Drop 4/8: Time Machine Era Switcher ---
    document.querySelectorAll("[data-era]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        TIMEMACHINE.applyEra(btn.getAttribute("data-era"), true);
      });
    });

    // --- Drop 5/8: Feedback Ledger Add Review ---
    if (dom.feedbackAddForm) {
      dom.feedbackAddForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const added = FEEDBACK.addReview(
          dom.feedbackRatingInput ? dom.feedbackRatingInput.value : 5,
          dom.feedbackCommentInput ? dom.feedbackCommentInput.value : ""
        );
        if (added && dom.feedbackCommentInput) {
          dom.feedbackCommentInput.value = "";
        }
      });
    }

    // --- Drop 6/8: Hostile Takeover Demo Trigger & Dual Rescue ---
    if (dom.triggerTakeoverBtn) {
      dom.triggerTakeoverBtn.addEventListener("click", function () {
        TAKEOVER.startTakeover();
      });
    }

    if (dom.cageLockBtn) {
      dom.cageLockBtn.addEventListener("click", function (event) {
        event.stopPropagation();
        TAKEOVER.handleLockClick();
      });
    }

    if (dom.mascotNameplateLabel) {
      dom.mascotNameplateLabel.addEventListener("click", function () {
        TAKEOVER.handleLockClick();
      });
    }

    // --- Drop 7/8: The Bouncer Velvet-Rope Gate ---
    if (dom.bouncerHintBtn && dom.bouncerHintText) {
      dom.bouncerHintBtn.addEventListener("click", function () {
        dom.bouncerHintText.hidden = !dom.bouncerHintText.hidden;
      });
    }

    if (dom.bouncerForm) {
      dom.bouncerForm.addEventListener("submit", function (event) {
        event.preventDefault();
        BOUNCER.submitAnswer(dom.bouncerInput ? dom.bouncerInput.value : "");
      });
    }

    if (dom.retestBouncerBtn) {
      dom.retestBouncerBtn.addEventListener("click", function () {
        BOUNCER.openGate();
      });
    }

    // --- Mascot: 3D Parallax, Idle (BORED), Tab Switch (MISSED YOU) & 6 Reactive Triggers ---
    document.addEventListener(
      "mousemove",
      function (event) {
        MASCOT.resetIdleTimer();
        MASCOT.handleParallaxTilt(event.clientX, event.clientY);
      },
      { passive: true }
    );

    document.addEventListener("keydown", function (event) {
      MASCOT.resetIdleTimer();
      const target = event.target;
      const isTextInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");
      if (!isTextInput) {
        TAKEOVER.handleSecretKey(event.key);
      }
    });

    document.addEventListener("visibilitychange", function () {
      MASCOT.handleVisibilityChange();
    });

    document.addEventListener("click", function (event) {
      const target = event.target.closest("button, a");
      if (!target) {
        return;
      }
      if (target.id === "signup-submit-btn" && !MASCOT.runaway.surrendered) {
        return;
      }
      MASCOT.react("click");
    });

    window.addEventListener(
      "scroll",
      function () {
        MASCOT.resetIdleTimer();
        const docEl = document.documentElement;
        if (window.innerHeight + window.scrollY >= docEl.scrollHeight - 40) {
          MASCOT.react("scroll");
        }
      },
      { passive: true }
    );

    document.addEventListener("input", function (event) {
      const target = event.target;
      if (
        target &&
        (target.id === "signup-name" ||
          target.id === "signup-roll" ||
          target.id === "bet-amount")
      ) {
        MASCOT.react("input");
      }
    });

    document.addEventListener("mouseover", function (event) {
      const target = event.target.closest(
        "img, video, svg.brand-logo-svg, svg.vance-portrait, .showcase-card, .preview-card"
      );
      if (!target) {
        return;
      }
      if (event.relatedTarget && target.contains(event.relatedTarget)) {
        return;
      }
      MASCOT.react("mouseover");
    });

    document.addEventListener("copy", function () {
      MASCOT.react("copy");
    });

    document.addEventListener("dblclick", function () {
      MASCOT.react("dblclick");
    });

    window.addEventListener("resize", function () {
      MASCOT.react("resize");
    });
  }

  function init() {
    saveState();
    bindEvents();
    syncBetInputToTableMin(getActivePlayer());
    INTERVIEW.loadRecord();
    FEEDBACK.loadExtraReviews();
    FEEDBACK.render();
    TIMEMACHINE.applyEra(TIMEMACHINE.loadEra(), false);
    MASCOT.setMood("HAPPY");
    MASCOT.resetIdleTimer();
    if (BOUNCER.loadCleared()) {
      BOUNCER.closeGate();
    } else {
      BOUNCER.openGate();
    }
    TAKEOVER.scheduleAutoTakeover();
    renderAll();
  }

  init();
})();
