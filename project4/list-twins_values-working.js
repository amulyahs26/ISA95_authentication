const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);

async function main() {
    try {
        const twinIds = ["factory1", "machine1", "room1"];

        for (const twinId of twinIds) {
            const twin = await client.getDigitalTwin(twinId);
            console.log(`\n Twin ID: ${twinId}`);
            console.log("Properties:", JSON.stringify(twin, null, 2))
        }
    }   catch(err) {
        console.error("Error fetching twins:", err);
    }
    
}

main();