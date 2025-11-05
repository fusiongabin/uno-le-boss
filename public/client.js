const socket = io();
let playerId = null;
let playerName = `User ${Math.floor(Math.random() * 1000)}`;
let hasSaidUno = false;

// DOM Elements
const playerHandElement = document.getElementById("playerHand");
const opponentsElement = document.getElementById("opponents");
const drawPileElement = document.getElementById("drawPile");
const discardPileElement = document.getElementById("discardPile");
const currentPlayerNameElement = document.getElementById("currentPlayerName");
const gameDirectionElement = document.getElementById("gameDirection");
const chatMessagesElement = document.getElementById("chatMessages");
const chatInputElement = document.getElementById("chatInput");
const unoButton = document.getElementById("unoButton");

// Sounds
const drawSound = document.getElementById("drawSound");
const unoSound = document.getElementById("unoSound");
const winSound = document.getElementById("winSound");

// Changement de pseudo
document.getElementById("changeName").addEventListener("click", () => {
    playerName = document.getElementById("playerName").value || playerName;
    socket.emit("changeName", playerName);
});

// Pioche une carte
drawPileElement.addEventListener("click", () => {
    socket.emit("drawCard");
    drawSound.play();
});

// Bouton UNO
unoButton.addEventListener("click", () => {
    if (!hasSaidUno) {
        socket.emit("sayUno");
        unoSound.play();
        hasSaidUno = true;
        unoButton.textContent = "UNO ! (déjà dit)";
        unoButton.style.backgroundColor = "#95a5a6";
    }
});

// Envoyer un message
document.getElementById("sendMessage").addEventListener("click", () => {
    const message = chatInputElement.value.trim();
    if (message) {
        socket.emit("sendMessage", message);
        chatInputElement.value = "";
    }
});

// Recevoir l'état du jeu
socket.on("gameState", (state) => {
    updateUI(state);
});

// Recevoir son ID
socket.on("yourId", (id) => {
    playerId = id;
});

// Recevoir un message
socket.on("newMessage", (message) => {
    const messageElement = document.createElement("div");
    messageElement.className = "chat-message slide-in";
    messageElement.textContent = message;
    chatMessagesElement.appendChild(messageElement);
    chatMessagesElement.scrollTop = chatMessagesElement.scrollHeight;
});

// Mettre à jour l'interface
function updateUI(state) {
    // Mettre à jour la main du joueur
    playerHandElement.innerHTML = "";
    const player = state.players.find(p => p.id === playerId);
    if (player) {
        player.hand.forEach((card, index) => {
            const cardElement = document.createElement("div");
            cardElement.className = "card slide-in";
            cardElement.style.backgroundColor = card.color;
            if (card.number) {
                cardElement.innerHTML = `<div class="card-number">${card.number}</div>`;
            } else {
                cardElement.innerHTML = `<div class="card-type">${card.type}</div>`;
            }
            cardElement.onclick = () => playCard(index);
            playerHandElement.appendChild(cardElement);
        });

        // Gestion du bouton UNO
        hasSaidUno = player.hasSaidUno;
        unoButton.textContent = player.hasSaidUno ? "UNO ! (déjà dit)" : "UNO !";
        unoButton.style.backgroundColor = player.hasSaidUno ? "#95a5a6" : "#e74c3c";
    }

    // Mettre à jour la défausse
    discardPileElement.innerHTML = "";
    if (state.discardPile.length > 0) {
        const topCard = state.discardPile[state.discardPile.length - 1];
        discardPileElement.style.backgroundColor = topCard.color;
        if (topCard.number) {
            discardPileElement.innerHTML = `<div class="card-number">${topCard.number}</div>`;
        } else {
            discardPileElement.innerHTML = `<div class="card-type">${topCard.type}</div>`;
        }
    }

    // Mettre à jour les adversaires
    opponentsElement.innerHTML = "";
    state.players.forEach((p) => {
        if (p.id !== playerId) {
            const opponentElement = document.createElement("div");
            opponentElement.className = "opponent slide-in";
            opponentElement.innerHTML = `
                <div class="name">${p.name}</div>
                <div class="hand">Cartes: ${p.hand.length}</div>
            `;
            opponentsElement.appendChild(opponentElement);
        }
    });

    // Mettre à jour le tour et la direction
    const currentPlayer = state.players.find(p => p.id === state.currentPlayer);
    currentPlayerNameElement.textContent = currentPlayer ? currentPlayer.name : "...";
    gameDirectionElement.textContent = state.gameDirection === 1 ? "Sens : ➡️" : "Sens : ⬅️";

    // Highlight du joueur actuel
    if (state.currentPlayer === playerId) {
        document.querySelector(".player").classList.add("pulse");
    } else {
        document.querySelector(".player").classList.remove("pulse");
    }

    // Gestion de la victoire
    if (state.winner) {
        winSound.play();
        setTimeout(() => {
            alert(`${state.winner} a gagné la partie !`);
        }, 500);
    }
}

// Jouer une carte
function playCard(index) {
    socket.emit("playCard", index);
}
