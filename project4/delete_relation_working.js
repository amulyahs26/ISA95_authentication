const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net";

if (!adtUrl) {
    console.error("Please set the ADT_URL environment variable to your ADT hostname.");
    process.exit(1);
}

async function deleteAllRelationships(client, twinId) {
    try {
        for await ( const rel of client.listRelationships(twinId)) {
            await client.deleteAllRelationships(twinId, rel.$relationshipId);
            console.log(` -> Deleted outgoing relationship: ${rel.$relationshipId}`);
        }

        for await (const rel of client.listIncomingRelationships(twinId)) {
            await client.deleteAllRelationships(rel.sourceId, rel.$relationshipId);
            console.log(` -> Deleted incoming relaitonship: ${rel.relationshipId}`);
        }
    }   catch (err) {
        console.warn(` Error deleting relationships for ${twinId}: ${err.message}`);
    }
}

async function main() {
    const credential = new DefaultAzureCredential();
    const client = new DigitalTwinsClient(adtUrl, credential);

    console.log(`Connected to ADT: ${adtUrl}`);
    console.log("Deleting all relationships...");

    try{
        const twins = client.queryTwins("SELECT * FROM digitaltwins");

        for await (const twin of twins) {
            console.log(`\nTwin: ${twin.$dtId}`);
            await deleteAllRelationships(client, twin.$dtId);
        }
        
        console.log("\n All the relationships deleted successfully!!");
    }   catch(err) {
        console.error(" Error deleting relationships:", err.message);
    }
}

main();