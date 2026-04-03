const socket = io();

// --- STATE ---
let myGender = 'male';
let lookingFor = 'any';
let currentRoom = null;
let isPremium = false; // <--- NEW: Track if user paid

// --- DOM ELEMENTS ---
const landingScreen = document.getElementById('landing-screen');
const chatScreen = document.getElementById('chat-screen');
const startBtn = document.getElementById('start-btn');
const skipBtn = document.getElementById('skip-btn');
// Add this to your list of consts
const exitBtn = document.getElementById('exit-btn');
const sendBtn = document.getElementById('send-btn');
const input = document.getElementById('chat-input');
const messagesContainer = document.getElementById('messages-container');
const statusLabel = document.getElementById('status-label');
const statusDot = document.getElementById('status-dot');
const btnBuyPremium = document.getElementById('btn-buy-premium'); // <--- NEW

// Filter Buttons
const btnIMale = document.getElementById('btn-i-male');
const btnIFemale = document.getElementById('btn-i-female');
const btnLookAny = document.getElementById('btn-look-any');
const btnLookFemale = document.getElementById('btn-look-female');
const btnLookMale = document.getElementById('btn-look-male');

// --- EVENT LISTENERS ---

// 0. BUY PREMIUM (Simulation)
btnBuyPremium.addEventListener('click', () => {
    isPremium = true;
    btnBuyPremium.style.display = 'none'; // Hide button
    alert("🎉 Premium Activated! You can now filter by gender.");
});
// --- EXIT BUTTON (Back to Home) ---
exitBtn.addEventListener('click', () => {
    // 1. Disconnect from current chat
    if(currentRoom) {
        socket.emit('skip_chat');
    }
    
    // 2. Reset UI
    chatScreen.style.display = 'none';
    landingScreen.style.display = 'block'; // Show Home
    landingScreen.classList.remove('fade-out'); // Reset fade animation
    
    // 3. Clear Chat Data
    currentRoom = null;
    messagesContainer.innerHTML = ''; 
    input.value = '';
    updateStatus('Disconnected', '#ef4444');
});

// 1. Gender Selection Logic
btnIMale.addEventListener('click', () => { myGender = 'male'; updateFilterUI([btnIMale, btnIFemale], btnIMale); });
btnIFemale.addEventListener('click', () => { myGender = 'female'; updateFilterUI([btnIMale, btnIFemale], btnIFemale); });

// 2. Looking For Logic (NOW PROTECTED)
btnLookAny.addEventListener('click', () => { 
    lookingFor = 'any'; 
    updateFilterUI([btnLookAny, btnLookFemale, btnLookMale], btnLookAny); 
});

btnLookFemale.addEventListener('click', () => { 
    if (!isPremium) {
        alert("🔒 Upgrade to Premium to filter by Female!");
        return; // Stop here, don't change selection
    }
    lookingFor = 'female'; 
    updateFilterUI([btnLookAny, btnLookFemale, btnLookMale], btnLookFemale); 
});

btnLookMale.addEventListener('click', () => { 
    if (!isPremium) {
        alert("🔒 Upgrade to Premium to filter by Male!");
        return; // Stop here
    }
    lookingFor = 'male'; 
    updateFilterUI([btnLookAny, btnLookFemale, btnLookMale], btnLookMale); 
});

function updateFilterUI(group, activeBtn) {
    group.forEach(btn => btn.classList.remove('active'));
    activeBtn.classList.add('active');
}

// 3. Start Chat
startBtn.addEventListener('click', () => {
    landingScreen.classList.add('fade-out');
    setTimeout(() => {
        landingScreen.style.display = 'none';
        chatScreen.style.display = 'flex';
        searchForPartner();
    }, 500);
});

// 4. Skip / Escape
skipBtn.addEventListener('click', () => {
    socket.emit('skip_chat');
    addSystemMessage('You skipped the stranger.');
    searchForPartner();
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && chatScreen.style.display === 'flex') {
        skipBtn.click();
    }
});

// 5. Send Message
sendBtn.addEventListener('click', sendMessage);
input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendMessage();
});

// --- SOCKET LOGIC ---

function searchForPartner() {
    currentRoom = null;
    input.disabled = true;
    input.value = '';
    
    // ADD THIS LINE:
    input.placeholder = "Waiting for a stranger..."; // Tell user why it's locked
    
    messagesContainer.innerHTML = ''; 
    addSystemMessage('Searching for a stranger...');
    
    updateStatus(`Searching for ${lookingFor}...`, '#eab308'); 
    
    socket.emit('find_partner', { 
        myGender: myGender, 
        lookingFor: lookingFor 
    });
}

socket.on('chat_start', (roomID) => {
    currentRoom = roomID;
    messagesContainer.innerHTML = ''; 
    updateStatus('Connected', '#4ade80');
    addSystemMessage('You are connected. Say hi!');
    
    input.disabled = false;
    input.focus();
    
    // ADD THIS LINE:
    input.placeholder = "Type a message..."; // Reset to normal
});
socket.on('receive_message', (msg) => { addMessageBubble(msg, 'stranger'); });
socket.on('partner_left', () => { input.disabled = true; updateStatus('Stranger disconnected', '#ef4444'); addSystemMessage('Stranger has disconnected.'); });

// --- HELPER FUNCTIONS ---

function sendMessage() {
    const text = input.value.trim();
    if (!text || !currentRoom) return;
    socket.emit('send_message', { room: currentRoom, message: text });
    addMessageBubble(text, 'user');
    input.value = '';
}

function updateStatus(text, color) {
    statusLabel.innerText = text;
    statusDot.style.backgroundColor = color;
    statusDot.style.boxShadow = `0 0 8px ${color}`;
}

function addMessageBubble(text, type) {
    const bubble = document.createElement('div');
    bubble.classList.add('message', type);
    bubble.textContent = text;
    messagesContainer.appendChild(bubble);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function addSystemMessage(text) {
    const msg = document.createElement('div');
    msg.classList.add('system-message');
    msg.innerText = text;
    messagesContainer.appendChild(msg);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}
// --- TYPING INDICATOR LOGIC ---

const typingIndicator = document.getElementById('typing-indicator');
let typingTimeout = null;

input.addEventListener('input', () => {
    if (!currentRoom) return;

    // 1. Tell server I am typing
    socket.emit('typing', currentRoom);

    // 2. Clear old timer
    clearTimeout(typingTimeout);

    // 3. Set new timer (stop after 1 second)
    typingTimeout = setTimeout(() => {
        socket.emit('stop_typing', currentRoom);
    }, 1000);
});

// Receive "Stranger is typing"
socket.on('partner_typing', () => {
    if(typingIndicator) {
        typingIndicator.style.display = 'block';
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
});

// Receive "Stranger stopped typing"
socket.on('partner_stop_typing', () => {
    if(typingIndicator) {
        typingIndicator.style.display = 'none';
    }
});