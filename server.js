const express = require("express");
const app = express();
const http = require("http").createServer(app);
const io = require("socket.io")(http);

// Variables du jeu
let players = [];
let currentPlayerIndex = 0;
let drawPile = [];
let discardPile = [];
let gameDirection = 1; // 1 = sens horaire, -1 = sens anti-horaire
let winner = null;

// Initialiser le jeu
function initGame() {
    const colors = ["red", "blue", "green", "yellow"];
    const numbers = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
    const specials = ["+2", "skip", "reverse"];
    drawPile = [];

    // Cartes numérotées
    for (let color of colors) {
        for (let number of numbers) {
            drawPile.push({ color, number });
            if (number !== "0") drawPile.push({ color, number }); // Doublons sauf pour 0
        }
    }
    // Cartes spéciales
    for (let color of colors) {
        for (let special of specials) {
            drawPile.push({ color, type: special });
            drawPile.push({ color, type: special }); // Doublons
        }
    }
    // Cartes +4 et joker
    for (let i = 0; i < 4; i++) {
        drawPile.push({ type: "+4", color: "black" });
        drawPile.push({ type: "wild", color: "black" });
    }

    // Mélanger
    drawPile.sort(() => Math.random() - 0.5);
    discardPile = [drawPile.pop()];
    winner = null;
}

app.use(express.static("public"));

io.on("connection", (socket) => {
    console.log("Nouveau joueur connecté :", socket.id);

    // Nouveau joueur
    const player = {
        id: socket.id,
        name: `User ${players.length + 1}`,
        hand: [],
        hasSaidUno: false
    };
    players.push(player);
    socket.emit("yourId", socket.id);

    // Si c'est le premier joueur, initialiser le jeu
    if (players.length === 1) initGame();

    // Distribuer 7 cartes
    for (let i = 0; i < 7; i++) {
        if (drawPile.length > 0) {
            player.hand.push(drawPile.pop());
        }
    }

    // Envoyer l'état du jeu à tous
    updateGameState();

    // Changement de pseudo
    socket.on("changeName", (name) => {
        player.name = name;
        updateGameState();
    });

    // Jouer une carte
    socket.on("playCard", (index) => {
        if (winner || player.id !== players[currentPlayerIndex].id) return;

        const card = player.hand[index];
        if (isValidMove(card)) {
            player.hand.splice(index, 1);
            discardPile.push(card);

            // Appliquer l'effet de la carte
            applyCardEffect(card);

            // Vérifier si le joueur a gagné
            if (player.hand.length === 0) {
                winner = player.name;
                updateGameState();
                return;
            }

            // Vérifier si le joueur a dit UNO
            if (player.hand.length === 1 && !player.hasSaidUno) {
                // Le joueur oublie de dire UNO : pioche 2 cartes
                for (let i = 0; i < 2; i++) {
                    if (drawPile.length > 0) {
                        player.hand.push(drawPile.pop());
                    }
                }
                io.to(player.id).emit("newMessage", "Tu as oublié de dire UNO ! +2 cartes.");
            }

            // Passer au joueur suivant
            nextPlayer();

            // Envoyer l'état du jeu
            updateGameState();
        }
    });

    // Pioche une carte
    socket.on("drawCard", () => {
        if (winner || player.id !== players[currentPlayerIndex].id) return;
        if (drawPile.length > 0) {
            player.hand.push(drawPile.pop());
            updateGameState();
        } else {
            // Si la pioche est vide, on mélange la défausse
            let topCard = discardPile.pop();
            drawPile = discardPile;
            discardPile = [topCard];
            drawPile.sort(() => Math.random() - 0.5);
            player.hand.push(drawPile.pop());
            updateGameState();
        }
    });

    // Dire UNO
    socket.on("sayUno", () => {
        if (player.hand.length === 1) {
            player.hasSaidUno = true;
            io.emit("newMessage", `${player.name} a dit UNO !`);
        }
    });

    // Envoyer un message
    socket.on("sendMessage", (message) => {
        io.emit("newMessage", `${player.name}: ${message}`);
    });

    socket.on("disconnect", () => {
        players = players.filter(p => p.id !== socket.id);
        if (players.length === 0) {
            initGame();
        } else {
            // Si le joueur qui se déconnecte était le joueur actuel, passer au suivant
            if (player.id === players[currentPlayerIndex]?.id) {
                nextPlayer();
            }
            updateGameState();
        }
    });
});

// Vérifier si le coup est valide
function isValidMove(card) {
    const topCard = discardPile[discardPile.length - 1];
    return card.color === topCard.color ||
           card.number === topCard.number ||
           card.type === topCard.type ||
           card.color === "black";
}

// Appliquer l'effet de la carte
function applyCardEffect(card) {
    const currentPlayer = players[currentPlayerIndex];
    switch (card.type) {
        case "+2":
            const nextPlayerIndex = (currentPlayerIndex + gameDirection) % players.length;
            for (let i = 0; i < 2; i++) {
                if (drawPile.length > 0) {
                    players[nextPlayerIndex].hand.push(drawPile.pop());
                }
            }
            io.emit("newMessage", `${currentPlayer.name} a joué +2 ! ${players[nextPlayerIndex].name} pioche 2 cartes.`);
            break;
        case "+4":
            const nextPlayerIndexWild = (currentPlayerIndex + gameDirection) % players.length;
            for (let i = 0; i < 4; i++) {
                if (drawPile.length > 0) {
                    players[nextPlayerIndexWild].hand.push(drawPile.pop());
                }
            }
            io.emit("newMessage", `${currentPlayer.name} a joué +4 ! ${players[nextPlayerIndexWild].name} pioche 4 cartes.`);
            break;
        case "skip":
            io.emit("newMessage", `${currentPlayer.name} a joué Passe !`);
            break;
        case "reverse":
            gameDirection *= -1;
            io.emit("newMessage", `${currentPlayer.name} a inversé le sens !`);
            break;
        case "wild":
            io.emit("newMessage", `${currentPlayer.name} a joué un Joker !`);
            break;
    }
}

// Passer au joueur suivant
function nextPlayer() {
    // Réinitialiser le statut UNO
    players.forEach(p => p.hasSaidUno = false);

    currentPlayerIndex = (currentPlayerIndex + gameDirection) % players.length;
    if (currentPlayerIndex < 0) currentPlayerIndex += players.length;
}

// Mettre à jour l'état du jeu pour tous les joueurs
function updateGameState() {
    io.emit("gameState", {
        players: players.map(p => ({ id: p.id, name: p.name, hand: p.hand, hasSaidUno: p.hasSaidUno })),
        currentPlayer: players[currentPlayerIndex]?.id,
        discardPile,
        gameDirection,
        winner
    });
}

http.listen(process.env.PORT || 3000, () => {
    console.log("Serveur démarré sur le port", process.env.PORT || 3000);
});
