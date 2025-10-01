const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);

async function main(){
    try {
        const factoryModel = [
        {
            "@id": "dtmi:amulya:Factory;3",
            "@type": "Interface",
            "@context": "dtmi:dtdl:context;2",
            displayName: "Factory",
            contents: [
                { "@type": "Property", name: "factoryName", schema: "string"},
                { "@type": "Property", name: "location", schema: "string"},
                { "@type": "Relationship", name: "hasMachine", target: "dtmi:amulya:Machine;3"},
                { "@type": "Relationship", name: "hasRoom", target: "dtmi:amulya:Room;3"}
            ]
        }
    ];

//Machine V3
    const machineModel = [
        {
            "@id": "dtmi:amulya:Machine;3",
            "@type":"Interface",
            "@context": "dtmi:dtdl:context;2",
            displayName: "Machine",
            contents: [
                { "@type": "Property", name: "machineName", schema: "string"},
                { "@type": "Property", name: "status", schema: "string"},
                { "@type": "Property", name: "lastMaintainance", schema: "string"},
                { "@type": "Property", name: "temperature", schema: "double"},
                { "@type": "Property", name: "humidity", schema: "double"}
            ]     
        }
    ];

    const roomModel = [
        {
            "@id": "dtmi:amulya:Room;3",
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

    console.log("Uploading Factory model....");
    await client.createModels(factoryModel);
    console.log("Factory V3 model uploaded");

    console.log("Uploading Machine model...");
    await client.createModels(machineModel);
    console.log("Machine v3 model uploaded");

    console.log("Uploading Room model...");
    await client.createModels(roomModel);
    console.log("Room V3 model uploaded...");
    } catch (err) {
        console.error("Error uploading models", err);
    }
}

main();