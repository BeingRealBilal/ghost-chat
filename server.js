const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve files from the 'public' folder
app.use(express.static(path.join(__dirname, 'public')));

let waitingQueue = [];

io.on('connection', (socket) => {
    
    socket.on('find_partner', (data) => {
        const { myGender, lookingFor } = data;
        
        waitingQueue = waitingQueue.filter(u => u.socket.id !== socket.id);

        const partnerIndex = waitingQueue.findIndex(user => {
            const genderMatch = (lookingFor === 'any') || (user.myGender === lookingFor);
            const interestMatch = (user.lookingFor === 'any') || (user.lookingFor === myGender);
            return genderMatch && interestMatch;
        });

        if (partnerIndex !== -1) {
            const partner = waitingQueue[partnerIndex];
            waitingQueue.splice(partnerIndex, 1);
            const roomID = `${socket.id}#${partner.socket.id}`;
            
            socket.join(roomID);
            partner.socket.join(roomID);

            io.to(roomID).emit('chat_start', roomID);
        } else {
            waitingQueue.push({ socket, myGender, lookingFor });
        }
    });

    socket.on('send_message', (data) => {
        socket.to(data.room).emit('receive_message', data.message);
    });

    // --- NEW: Handle Typing Logic (Server Side) ---
    socket.on('typing', (room) => {
        socket.to(room).emit('partner_typing');
    });

    socket.on('stop_typing', (room) => {
        socket.to(room).emit('partner_stop_typing');
    });
    // ----------------------------------------------

    socket.on('skip_chat', () => handleDisconnect(socket));
    socket.on('disconnect', () => handleDisconnect(socket));
});

function handleDisconnect(socket) {
    waitingQueue = waitingQueue.filter(u => u.socket.id !== socket.id);
    const rooms = Array.from(socket.rooms);
    const chatRoom = rooms.find(r => r !== socket.id);
    if (chatRoom) {
        socket.to(chatRoom).emit('partner_left');
        socket.leave(chatRoom);
    }
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Ghost Chat running on http://localhost:${PORT}`);
});