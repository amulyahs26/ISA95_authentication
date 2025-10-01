const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname
if (!adtUrl) throw new Error("Please set ADTURL environment variable");

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);


async function main() {
    const twinId ="amulya03";
    try{
        const twin = await client.getDigitalTwin(twinId);
        console.log("Digital Twin data:");
        console.log(JSON.stringify(twin, null, 2));
    } catch(err) {
        console.error("Error reading twin:", err.message);
    }
}

main();