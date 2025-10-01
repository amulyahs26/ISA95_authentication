const WebSocket = require('ws');

const wss = new WebSocket.Server({ port: 8000});

console.log('WebSocket server is running on ws://localhost:8000');

// Connection event handler
wss.on('connection', (ws) => {
    console.log('Welcome to the WebSocket server!');

    //Send a welcome message to the client
    ws.send('Welcome to the WebSocket server!');

    //message event handler
    ws.on('message', (message) => {
        console.log(`Received: ${message}`);

        ws.send(`Server received: ${message}`);
    });

    //close event handler
    ws.on('close', () => {
        console.log('Client disconnected');
    });
});