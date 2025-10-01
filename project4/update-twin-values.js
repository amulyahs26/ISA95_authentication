const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);

async function main() {
    try {
        const factoryTwinId = "factory1";
        const factoryPatch = [
            { op: "replace", path: "/factoryName", value: "New Factory Name"},
            { op: "replace", path: "/location", value: "New Location"}
        ];
        await client.updateDigitalTwin(factoryTwinId, factoryPatch);
        console.log(`Updated factory twin: ${factoryTwinId}`);

        //update machine
        const machineTwinId = "machine1";
        const machinePatch = [
            { op: "replace", path: "/machineName", value: "CNC Lathe v2"},
            {op: "replace", path: "/status",  value: "Maintainance"},
            { op: "add", path: "/lastMaintainance", value: "2025-09-08"} //new property
        ];
        await client.updateDigitalTwin(machineTwinId, machinePatch);
        console.log(`Updated machine twin: ${machineTwinId}`);

        //update Room
        const roomTwinId = "room1";
        const roomPatch = [
            { op: "replace", path: "/roomName", value: "Main room"},
            { op: "replace", path: "/capacity", value:50},
            { op: "replace", path: "/floor", value: 1},
            { op: "add", path: "/climateControl", value:true}
        ];
        await client.updateDigitalTwin(roomTwinId, roomPatch);
        console.log(`Updates room twin: ${roomTwinId}`);
    }    catch (err) {
        console.error("Error updating twins:", err);
    }
}

main();