const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);

async function main(){
    try {
        const factoryTwin = {
            $metadata: { $model: "dtmi:amulya:Factory;3"},
            factoryName: "Main Factory",
            location: "Building A"
        };

        const machineTwin = {
            $metadata: { $model: "dtmi:amulya:Machine;3"},
            machineName: "CNC Lathe",
            status: "Running",
            lastMaintainance: "2025-09-01",
            temperature: 25.0,
            humidity: 40.0
        };

        const roomTwin = {
            $metadata: { $model: "dtmi:amulya:Room;3"},
            roomName: "Assembly Room",
            capacity: 50,
            floor: 1,
            climateControl: true
        };

        console.log("Creating Factory twin...");
        await client.upsertDigitalTwin("factory1", JSON.stringify(factoryTwin));
        console.log("Factory twin created..");

        console.log("Creating Machine twin..");
        await client.upsertDigitalTwin("machine1", JSON.stringify(machineTwin));
        console.log("Machine twin created..");

        console.log("Created Room twin..");
        await client.upsertDigitalTwin("room1", JSON.stringify(roomTwin));
        console.log("Room twin created..");

    } catch(err) {
        console.error("Error creating twins:", err);
    }
}
main();