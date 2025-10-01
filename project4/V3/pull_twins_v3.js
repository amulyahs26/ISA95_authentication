const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);

async function pullData() {
    try {
        const machine = await client.getDigitalTwin("machine1");
        const room = await client.getDigitalTwin("room1");
        const factory = await client.getDigitalTwin("factory1");

        console.log("Machine data:", machine);
        console.log("Room data:", room);
        console.log("Factory data:", factory);
    }   catch(err) {
        console.error("Error pulling twin data:", err)
    }
}
setInterval(pullData, 5000)