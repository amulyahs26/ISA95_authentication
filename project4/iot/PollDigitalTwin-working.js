const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname
if (!adtUrl) throw new Error("Please set ADTURL environment variable");

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);

const twinId = "amulya03";

async function pollTwin(){
    try {
        const twin = await client.getDigitalTwin(twinId);
        console.clear();
        console.log("Currrent Twin State:");
        console.log(JSON.stringify(twin, null, 2));
    } catch(err) {
        console.error("Error reading the twin:", err.message);
    }
}

setInterval(pollTwin, 5000);