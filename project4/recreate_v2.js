const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);

async function uploadModels() {
    const factoryModel = [
    {
        "@id": "dtmi:amulya:Factory;2",
        "@type": "Interface",
        "@context": "dtmi:dtdl:context;2",
        displayName: "Factory",
        contents: [
            { "@type": "Property", name: "factoryName", schema: "string"},
            { "@type": "Property", name: "location", schema: "string"},
            { "@type": "Relationship", name: "hasMachine", target: "dtmi:amulya:Machine;2"},
            { "@type": "Relationship", name: "hasRoom", target: "dtmi:amulya:Room;2"}
        ]
    }
];

const machineModel = [
    {
        "@id": "dtmi:amulya:Machine;2",
        "@type":"Interface",
        "@context": "dtmi:dtdl:context;2",
        displayName: "Machine",
        contents: [
            { "@type": "Property", name: "machineName", schema: "string"},
            { "@type": "Property", name: "status", schema: "string"},
            { "@type": "Property", name: "lastMaintainance", schema: "string"}
        ]     
    }
];

const roomModel = [
    {
        "@id": "dtmi:amulya:Room;2",
        "@type":"Interface",
        "@context": "dtmi:dtdl:context;2",
        displayName: "Room",
        contents: [
            { "@type": "Property", name: "roomName", schema: "string"},
            { "@type": "Property", name: "capacity", schema: "integer"},
            { "@type": "Property", name: "floor", schema: "integer"},
            { "@type": "Property", name: "climateControl", schema: "boolean"}
        ]     
    }
];
console.log("Uploading models...");
await client.createModels(factoryModel);
await client.createModels(machineModel);
await client.createModels(roomModel);
console.log("Models uploaded");
}

async function createTwinsAndRelationships() {
    //create twins
    const factoryTwin = {
        $metadata: { $model: "dtmi:amulya:Factory;2"},
        factoryName: "Main Factory",
        location: "New York"
    };
    const machineTwin = {
        $metadata: { $model: "dtmi:amulya:Machine;2"},
        machineName: "CNS Lathe",
        status: "Running",
        lastMaintainance: "2025-09-01"
    };
    const roomTwin = {
        $metadata: { $model: "dtmi:amulya:Room;2"},
        roomName: "Assembly Room",
        capacity: 50,
        floor: 1,
        climateControl: true
    };
    console.log("Creating twins...");
    await client.upsertDigitalTwin("factory1", JSON.stringify(factoryTwin));
    await client.upsertDigitalTwin("machine1", JSON.stringify(machineTwin));
    await client.upsertDigitalTwin("room1", JSON.stringify(roomTwin));
    console.log("Twin created...");

    console.log("Creating relationships....");
    await client.upsertRelationship("factory1", "factory1-hasMachine1", {
        $relationshipId: "factory1-hasMachine1",
        $sourceId: "factory1",
        $relationshipName: "hasMachine",
        $targetId: "machine1"
    });
    await client.upsertRelationship("factory1", "factory1-hasRoom1", {
        $relationshipId: "factory1-hasRoom1",
        $sourceId: "factory1",
        $relationshipName: "hasRoom",
        $targetId:"room1"
    });
    console.log(" Relationships created");
}

async function main() {
    try {
        console.log(" Uploading models...");
        await uploadModels();

        console.log("Creating twins and relationships....");
        await createTwinsAndRelationships();

        console.log("Recreation completed");
    } catch(err) {
        console.error("Error:", err);
    }
}
main();
