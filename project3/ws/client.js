const WebSocket = require('ws');
const Readline = require('readline');

//creqate readline interface for user input
const rl = Readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const ws = new WebSocket('ws://localhost:8000');

ws.on('open', () => {
    console.log('Connected to the WebSocket server');
    promptForMessage();
});
//Listens for messages from the server
ws.on('message', (message) => {
    console.log(`Server: ${message}`);
});

ws.on('error', (error) => {
    console.log('WebSocket error:', error);
});

ws.on('close', () => {
    console.log('Disconnected from the server');
    process.exit(0);
});

//Function to prompt user for messages
function promptForMessage() {
    rl.question('Enter a message (or "exit" to quit): ', (message) =>{
        if(message.toLowerCase() === 'exit') {
            ws.close();
            rl.close();
            return;
        }
        ws.send(message);
        promptForMessage();
    });
}
