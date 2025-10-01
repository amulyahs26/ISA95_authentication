const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

const credential = new DefaultAzureCredential();
const client = new DigitalTwinsClient(adtUrl, credential);

async function main() {
    try{
        console.log("Creating Factory -> Machine relationship...");
        await client.upsertRelationship(
            "factory1",
            "factory1-hasMachine1",
            {
                $relationshipName: "hasMachine",
                $targetId: "machine1"
            }
        );
        console.log("Factory -> Machine relationship created...");

        console.log("Creating Factory -> Room realtionship...");
        await client.upsertRelationship(
            "factory1",
            "factory-hasRoom1",
            {
                $relationshipName: "hasRoom",
                $targetId: "room1"
            }
        );
        console.log("Factory -> Room relationship created..")
    } catch(err) {
        console.error("Error creating the relationship", err);
    }
}

main();