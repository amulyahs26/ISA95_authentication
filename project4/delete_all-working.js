const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net";

async function deleteAllRelationships(client, twinId) {
    try {
        for await ( const rel of client.listRelationships(twinId)) {
            await client.deleteAllRelationships(twinId, rel.$relationshipId);
            console.log(` -> Deleted relationship: ${rel.$relationshipId}`);
        }
    }   catch (err) {
        console.warn(` Error deleting relationships for ${twinId}: ${err.message}`);
    }
}


async function deleteAllTwins(client) {   
    try{
        console.log ("Deleting All twins....");
        const twinIterator = client.queryTwins("SELECT * FROM digitaltwins");

        for await (const twin of twinIterator) {
            await deleteAllRelationships(client, twin.$dtId);
            await client.deleteDigitalTwin(twin.$dtId);
            console.log(`Deleted twin: ${twin.$dtId}`);
    }
    }   catch (err) {
        console.error("Error deleting twins:", err);
    }
}

async function deleteAllModels(client){
    try {
        console.log("Deleting all models...");
        const modelsIterator = client.listModels();

        for await (const model of modelsIterator) {
            await client.deleteAllModel(model.id);
            console.log(`Deleted model: ${model.id}`);
        }
    }   catch(err) {
        console.error("Error deleting models: ", err);
    }
}

async function main() {
    const credential = new DefaultAzureCredential();
    const client = new DigitalTwinsClient(adtUrl, credential);

    try{
        await deleteAllTwins(client);
        await deleteAllModels(client);
        console.log(" Deletion complete");

    } catch (err) {
        console.error("Error in deletion process:", err);
    }
}

main();
