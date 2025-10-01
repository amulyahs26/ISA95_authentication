const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);

function getRandom(min, max) {
    return +(Math.random() * (max - min) + min).toFixed(2);
}
async function pushData() {
    try {
        await client.updateDigitalTwin("machine1", [
            { op: "replace", path: "/status", value: Math.random() > 0.5 ? "Running" : "Idle"},
            { op: "replace", path: "/temperature", value: getRandom(20, 80)},
            { op: "replace", path: "/humidity", value: getRandom(30, 70)}
        ]);

        await client.updateDigitalTwin("room1", [
            { op: "replace", path: "/climateControl", value: Math.random() > 0.5}
        ]);

        console.log("Data pushed to twins..");
    }   catch(err) {
        console.error("Error pushing data:", err);
    }
}

setInterval(pushData, 5000);