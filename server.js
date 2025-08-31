const http = require('http');
const fs = require('fs');
const path = require('path');

// Store for pending client connections
const waitingClients = [];

// Message queue
const messageQueue = [];

// Counter for message IDs
let messageCounter = 0;

// Create HTTP server
const server = http.createServer((req, res) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);

    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    // Handle preflight requests
    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    // Serve the HTML client
    if (req.url === '/' || req.url === '/client.html') {
        const filePath = path.join(__dirname, 'client.html');
        fs.readFile(filePath, (err, data) => {
            if (err) {
                res.writeHead(404);
                res.end('Client not found');
                return;
            }
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(data);
        });
        return;
    }

    // Long polling endpoint - clients wait here for messages
    if (req.url === '/poll' && req.method === 'GET') {
        handleLongPoll(req, res);
        return;
    }

    // Endpoint to send a message (triggers response to waiting clients)
    if (req.url === '/send-message' && req.method === 'POST') {
        handleSendMessage(req, res);
        return;
    }

    // 404 for other routes
    res.writeHead(404);
    res.end('Not found');
});

// Handle long polling requests
function handleLongPoll(req, res) {
    const clientId = Math.random().toString(36).substring(7);
    console.log(`[${new Date().toISOString()}] Client ${clientId} started long polling`);

    // Check if there are messages in the queue
    if (messageQueue.length > 0) {
        // Immediately respond with queued messages
        const message = messageQueue.shift();
        console.log(`[${new Date().toISOString()}] Immediately sending queued message to client ${clientId}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            message: message,
            timestamp: new Date().toISOString(),
            servedImmediately: true
        }));
        return;
    }

    // No messages available, hold the connection
    const client = {
        id: clientId,
        response: res,
        startTime: Date.now()
    };

    waitingClients.push(client);
    console.log(`[${new Date().toISOString()}] Client ${clientId} is waiting... (${waitingClients.length} clients waiting)`);

    // Set a timeout of 30 seconds
    const timeout = setTimeout(() => {
        const index = waitingClients.indexOf(client);
        if (index !== -1) {
            waitingClients.splice(index, 1);
            console.log(`[${new Date().toISOString()}] Client ${clientId} timed out after 30 seconds`);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                timeout: true,
                message: 'No new messages',
                timestamp: new Date().toISOString()
            }));
        }
    }, 30000); // 30 second timeout

    // Clean up if client disconnects
    req.on('close', () => {
        clearTimeout(timeout);
        const index = waitingClients.indexOf(client);
        if (index !== -1) {
            waitingClients.splice(index, 1);
            console.log(`[${new Date().toISOString()}] Client ${clientId} disconnected`);
        }
    });
}

// Handle sending a message
function handleSendMessage(req, res) {
    let body = '';
    
    req.on('data', chunk => {
        body += chunk.toString();
    });

    req.on('end', () => {
        try {
            const data = JSON.parse(body);
            const message = data.message || `Message #${++messageCounter}`;
            
            console.log(`[${new Date().toISOString()}] Received message to broadcast: "${message}"`);
            
            // Send to all waiting clients
            if (waitingClients.length > 0) {
                console.log(`[${new Date().toISOString()}] Sending message to ${waitingClients.length} waiting clients`);
                
                while (waitingClients.length > 0) {
                    const client = waitingClients.shift();
                    const waitTime = Date.now() - client.startTime;
                    
                    console.log(`[${new Date().toISOString()}] Sending to client ${client.id} (waited ${waitTime}ms)`);
                    
                    client.response.writeHead(200, { 'Content-Type': 'application/json' });
                    client.response.end(JSON.stringify({
                        message: message,
                        timestamp: new Date().toISOString(),
                        waitTime: waitTime
                    }));
                }
            } else {
                // No clients waiting, queue the message
                messageQueue.push(message);
                console.log(`[${new Date().toISOString()}] No clients waiting, message queued (queue size: ${messageQueue.length})`);
            }

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
                success: true, 
                message: 'Message sent',
                waitingClients: 0,
                queuedMessages: messageQueue.length
            }));
        } catch (error) {
            console.error('Error parsing message:', error);
            res.writeHead(400);
            res.end('Invalid JSON');
        }
    });
}

// Simulate random messages every 10-20 seconds
function simulateRandomMessages() {
    const interval = 10000 + Math.random() * 10000; // 10-20 seconds
    
    setTimeout(() => {
        const message = `Automated message #${++messageCounter} at ${new Date().toISOString()}`;
        
        console.log(`\n[${new Date().toISOString()}] === SIMULATING MESSAGE: "${message}" ===`);
        
        if (waitingClients.length > 0) {
            console.log(`[${new Date().toISOString()}] Sending to ${waitingClients.length} waiting clients`);
            
            while (waitingClients.length > 0) {
                const client = waitingClients.shift();
                const waitTime = Date.now() - client.startTime;
                
                console.log(`[${new Date().toISOString()}] Sending to client ${client.id} (waited ${waitTime}ms)`);
                
                client.response.writeHead(200, { 'Content-Type': 'application/json' });
                client.response.end(JSON.stringify({
                    message: message,
                    timestamp: new Date().toISOString(),
                    waitTime: waitTime,
                    automated: true
                }));
            }
        } else {
            messageQueue.push(message);
            console.log(`[${new Date().toISOString()}] No clients waiting, message queued`);
        }
        
        console.log(`[${new Date().toISOString()}] === END SIMULATION ===\n`);
        
        // Schedule next random message
        simulateRandomMessages();
    }, interval);
}

// Start the server
const PORT = 3000;
server.listen(PORT, () => {
    console.log(`\n========================================`);
    console.log(`Long Polling Server Started`);
    console.log(`========================================`);
    console.log(`Server running at http://localhost:${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser`);
    console.log(`\nThe server will:`);
    console.log(`- Hold client requests for up to 30 seconds`);
    console.log(`- Send automated messages every 10-20 seconds`);
    console.log(`- You can also POST to /send-message to trigger messages`);
    console.log(`\nWatch the logs to see how long polling works!\n`);
    console.log(`========================================\n`);
    
    // Start simulating random messages
    simulateRandomMessages();
});
